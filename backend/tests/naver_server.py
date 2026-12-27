"""가짜 네이버 메일 서버. 진짜 imaplib이 진짜처럼 묻고 답을 읽게, 메일 서버의 말(IMAP)을 그대로 흉내 낸다. 메일은 모두 지어낸 것이다."""
import imaplib
import re
import socketserver
import threading
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage

ID, PASSWORD = "sample_user", "ABCD1234EFGH"
KOREAN = '"&vPSwuA- 1"'  # '보낸 1'. 사람이 만든 메일함


class NaverServer:
    def __init__(self):
        self.folders = {'"INBOX"': ("\\HasNoChildren", []), '"Sent Messages"': ("\\HasNoChildren \\Sent", []), '"Drafts"': ("\\Drafts", []),
                        '"Deleted Messages"': ("\\Trash", []), '"Junk"': ("\\Junk", []), KOREAN: ("\\HasNoChildren", [])}
        self.said, self.refuse, self.uid_last, self.cut, self.locked, self.next = [], None, False, None, set(), 100
        outer = self

        class Talk(socketserver.StreamRequestHandler):
            def handle(self):
                outer.talk(self.rfile, self.wfile)
        self.server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), Talk)
        self.server.daemon_threads = True
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()

    def dial(self):
        return imaplib.IMAP4("127.0.0.1", self.server.server_address[1], timeout=5)

    def close(self):
        self.server.shutdown()
        self.server.server_close()

    def put(self, sender="사람인 <noreply@saramin.co.kr>", subject="[사람인] 스크랩한 공고가 변경되었습니다", html="<p>공고</p>", at=None, folder='"INBOX"', name=None, charset="utf-8", plain=None):
        mail = EmailMessage()
        mail["From"], mail["Subject"], mail["To"] = sender, subject, f"{ID}@naver.com"
        self.next += 1
        mail["Message-ID"] = name or f"<mail-{self.next}@sample.example>"
        mail.set_content(plain or "글", charset=charset)
        if not plain:
            mail.add_alternative(html, subtype="html", charset=charset)
        self.folders[folder][1].append((self.next, at or datetime.now(UTC), mail.as_bytes().replace(b"\n", b"\r\n")))
        return self.next

    def heard(self, word: str) -> list[str]:
        return [line for line in self.said if word in line]

    def talk(self, hear, say):
        def tell(line: bytes):
            say.write(line + b"\r\n")
        tell(b"* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN] Naver Imap Server ready.")
        here = None
        while line := hear.readline().decode().rstrip("\r\n"):
            tag, words = line.split(" ", 1)
            self.said.append(words)
            if self.cut and self.cut in words:
                return
            verb, _, rest = words.partition(" ")
            if verb == "LOGIN":
                good = rest == f'{ID} "{PASSWORD}"' and not self.refuse
                tell(f"{tag} {'OK LOGIN completed' if good else f'NO {self.refuse or '[AUTHENTICATIONFAILED]'} LOGIN failed'}".encode())
                continue
            if verb == "LIST":
                for name, (flags, _) in self.folders.items():
                    tell(f'* LIST ({flags}) "/" {name}'.encode())
            elif verb in ("EXAMINE", "SELECT"):
                if rest in self.locked:
                    tell(f"{tag} NO cannot open".encode())
                    continue
                here = self.folders[rest][1]
                tell(f"* {len(here)} EXISTS".encode())
            elif words.startswith("UID SEARCH"):
                since = datetime.strptime(words.rsplit(" ", 1)[1], "%d-%b-%Y").replace(tzinfo=UTC)
                tell(b"* SEARCH" + b"".join(b" %d" % uid for uid, at, _ in here if at >= since))
            elif words.startswith("UID FETCH"):
                self.fetch(words, here, tell)
            elif verb == "LOGOUT":
                tell(b"* BYE")
                tell(f"{tag} OK done".encode())
                return
            tell(f"{tag} OK {verb} completed".encode())

    def fetch(self, words, here, tell):
        wanted = set(re.match(r"UID FETCH ([\d,]+)", words)[1].split(","))
        for n, (uid, at, raw) in enumerate(here, 1):
            if str(uid) not in wanted:
                continue
            body, what = raw, "BODY[]"
            if fields := re.search(r"HEADER\.FIELDS \(([^)]*)\)", words):
                head = re.sub(rb"\r\n[ \t]+", b" ", raw.split(b"\r\n\r\n")[0]).split(b"\r\n")
                names = tuple(name.lower().encode() + b":" for name in fields[1].split())
                body, what = b"\r\n".join([line for line in head if line.lower().startswith(names)]) + b"\r\n\r\n", f"BODY[HEADER.FIELDS ({fields[1]})]"
            facts = [f"UID {uid}"] if not self.uid_last else []
            if "INTERNALDATE" in words:
                facts.append(f'INTERNALDATE "{at.astimezone(UTC).strftime("%d-%b-%Y %H:%M:%S")} +0000"')
            if "RFC822.SIZE" in words:
                facts.append(f"RFC822.SIZE {len(raw)}")
            tell(f"* {n} FETCH ({' '.join([*facts, what])} {{{len(body)}}}".encode())
            tell(body + (f" UID {uid})" if self.uid_last else ")").encode())


def ago(**when) -> datetime:
    return datetime.now(UTC) - timedelta(**when)
