"""네이버 메일함에서 채용 사이트 메일 찾기 (12/28 다라).

네이버에는 구글처럼 '메일 읽기'만 허락하는 창이 없다. 본인이 네이버에서 만든 애플리케이션 비밀번호를 붙여넣으면, 그것으로 네이버 메일 서버(IMAP)에 접속한다.
무엇을 고르는지는 alert_mails.py가 정하고, 여기서는 메일함을 열어 메일을 건네주기만 한다.

- 이 비밀번호로는 메일함 전체를 열 수 있어서 비밀번호처럼 다룬다: 잠가서 저장하고(my_slack.box), 화면·로그·실행 기록에 남기지 않는다.
- 메일함은 읽기 전용으로 연다(EXAMINE, BODY.PEEK). 읽음 표시를 바꾸거나, 옮기거나, 지우거나, 보내지 않는다.
- 최근 메일의 보낸 주소만 먼저 본다. 채용 사이트가 보낸 메일이 아니면 제목도 본문도 읽지 않는다(find).
  지원 결과·면접 메일 읽기(apply_mails.py)를 따로 켠 사람만 다른 메일의 제목까지 본다. 채용 과정의 메일이 아니면 본문은 읽지 않는다(titled).
- 정해 둔 네이버 서버로만 접속한다.
- 네이버가 비밀번호를 거절하면 하루 동안은 스스로 다시 해 보지 않는다. 틀린 비밀번호를 되풀이해 계정이 잠기지 않게 한다.
"""
import base64
import hashlib
import imaplib
import logging
import re
import ssl
import threading
from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta
from email import message_from_bytes
from email.errors import HeaderParseError
from email.header import decode_header, make_header
from email.utils import parseaddr
from typing import NamedTuple

from cryptography.fernet import InvalidToken
from sqlalchemy import Column, String, Table, Text, delete, insert, select, update

from . import store as st
from .config import Settings
from .my_slack import box

log = logging.getLogger(__name__)
HOST, PORT, SECONDS = "imap.naver.com", 993, 15
HOME = "https://mail.naver.com/"  # 메일 한 통을 바로 여는 주소는 메일 서버가 알려 주지 않는다
MARK = "naver:"  # 네이버에서 읽은 메일의 번호 앞에 붙는다. Gmail 메일과 섞이지 않는다
ID = re.compile(r"[a-z0-9][a-z0-9_-]{2,39}")
PASSWORD = re.compile(r"[A-Za-z0-9]{8,40}")  # 네이버가 만들어 주는 비밀번호는 글자와 숫자뿐이다. 길이는 안내마다 달라서 넉넉히 받는다
MAX_FOLDERS, MAX_LOOKED, MAX_BYTES = 25, 1000, 5_000_000  # 볼 메일함, 메일함마다 보낸 주소를 볼 메일, 열어 볼 메일의 크기
AT_ONCE = 200
WAIT = timedelta(days=1)
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
# 받은 메일이 아닌 곳. 서버가 알려 주는 표시(\Sent 등)를 먼저 보고, 표시가 없으면 이름으로 거른다
SKIP_FLAGS = {"\\noselect", "\\nonexistent", "\\sent", "\\drafts", "\\trash", "\\junk", "\\all"}
SKIP_NAMES = {"sent", "sent messages", "drafts", "deleted messages", "trash", "junk", "spam", "보낸메일함", "임시보관함", "휴지통", "스팸메일함", "내게쓴메일함", "예약메일함"}
LATER = {"UNAVAILABLE", "INUSE", "LIMIT", "SERVERBUG"}  # 비밀번호가 틀린 것이 아니라 네이버 사정

links = Table(
    "naver_links", st.meta,
    Column("owner", String(40), primary_key=True),  # 로그인 계정 id
    Column("name", String(40), nullable=False),  # 네이버 아이디
    Column("box", Text, nullable=False),  # 잠근 애플리케이션 비밀번호
    Column("created_at", String(40), nullable=False),
    Column("read_until", String(40)),  # 여기까지는 빠짐없이 읽었다
    Column("refused_at", String(40)),  # 네이버가 비밀번호를 거절한 때. 다시 연결하면 지워진다
)


class NaverError(Exception):
    """화면에 그대로 보여 줘도 되는 이유. 네이버가 돌려준 글이나 비밀번호는 넣지 않는다."""


class Refused(NaverError):
    """네이버가 로그인을 받아 주지 않았다."""


class Closed(NaverError):
    """접속은 됐는데 이 메일함은 열어 주지 않았다."""


REFUSED = "네이버가 연결을 받아 주지 않아요. 네이버에서 앱 비밀번호를 새로 만들어 다시 연결해 주세요."


class Mail(NamedTuple):
    id: str
    sender: str  # 보낸 주소
    subject: str
    received_at: datetime
    folder: str
    uid: str
    name: str = ""  # 보낸 사람 이름. titled에서만 채운다


def folder_name(raw: str) -> str:
    """메일 서버의 폴더 이름 → 사람이 읽는 이름. 한글은 '&' 와 '-' 사이에 다른 모양으로 들어 있다."""
    def letters(found: re.Match) -> str:
        if not found[1]:
            return "&"
        coded = found[1].replace(",", "/")
        return base64.b64decode(coded + "=" * (-len(coded) % 4)).decode("utf-16-be", "replace")
    try:
        return re.sub(r"&([^-]*)-", letters, raw.strip('"'))
    except ValueError:
        return raw


def rows(data: list) -> Iterator[tuple[str, bytes]]:
    """메일 서버의 답을 메일마다 (번호와 날짜가 적힌 글, 내용)으로 나눈다. 번호가 내용 뒤에 오는 서버도 있다."""
    info, body = "", None
    for part in data:
        if isinstance(part, tuple):
            if body is not None:
                yield info, body
            info, body = part[0].decode("ascii", "replace"), part[1]
        elif part and body is not None:
            info += " " + part.decode("ascii", "replace")
    if body is not None:
        yield info, body


def header(raw: bytes, name: str) -> str:
    """메일 머리글 한 줄을 사람이 읽는 글로."""
    value = " ".join(str(message_from_bytes(raw).get(name) or "").split())
    try:
        return str(make_header(decode_header(value)))
    except (HeaderParseError, LookupError, UnicodeError, ValueError):
        return value


class Mailbox:
    """열어 둔 메일함 하나. 접속 하나를 나눠 쓰므로 한 번에 하나씩만 묻는다."""

    def __init__(self, imap: imaplib.IMAP4):
        self.imap, self.lock, self.folder = imap, threading.Lock(), None

    def __enter__(self):
        return self

    def __exit__(self, *_):
        try:
            self.imap.logout()
        except (OSError, imaplib.IMAP4.error):
            pass  # 이미 끊겼다

    def _ask(self, work: Callable, *args) -> list:
        try:
            kind, data = work(*args)
        except (OSError, imaplib.IMAP4.error) as error:
            log.warning("네이버 메일 서버 오류: %s", type(error).__name__)
            raise NaverError("네이버 메일을 읽다가 연결이 끊겼어요. 잠시 뒤 다시 확인해 주세요.") from None
        if kind != "OK":
            raise Closed("네이버 메일함을 열지 못했어요. 잠시 뒤 다시 확인해 주세요.")
        return data or []

    def _open(self, folder: str) -> None:
        if self.folder != folder:
            self.folder = None
            self._ask(self.imap.select, folder, True)  # True: 읽기 전용
            self.folder = folder

    def folders(self) -> list[str]:
        """받은 메일이 들어 있을 수 있는 메일함. 네이버는 메일을 여러 메일함으로 나눠 넣기도 한다."""
        found = []
        for line in self._ask(self.imap.list):
            text = (b" ".join(line) if isinstance(line, tuple) else line or b"").decode("ascii", "replace")
            if not (row := re.match(r"\(([^)]*)\)\s+(?:\"(?:[^\"\\]|\\.)*\"|NIL)\s+(.+?)\s*$", text)):
                continue
            flags, raw = set(row[1].lower().split()), row[2]
            if not flags & SKIP_FLAGS and folder_name(raw).lower() not in SKIP_NAMES:
                found.append(raw)
        found.sort(key=lambda raw: raw.strip('"').upper() != "INBOX")  # 받은메일함부터
        return found[:MAX_FOLDERS] or ["INBOX"]

    def find(self, since: datetime, wanted: Callable[[str], object]) -> list[Mail]:
        """since 뒤에 온 메일 가운데 보낸 주소가 wanted인 것. 다른 메일은 보낸 주소만 보고 지나간다."""
        return self._each(lambda folder: self._look(folder, since, wanted))

    def titled(self, since: datetime, wanted: Callable[[str], bool]) -> list[Mail]:
        """since 뒤에 온 메일 가운데 제목이 wanted인 것. 다른 메일은 보낸 곳과 제목만 보고 지나간다."""
        return self._each(lambda folder: self._titles(folder, since, wanted))

    def _each(self, look: Callable[[str], Iterator[Mail]]) -> list[Mail]:
        """받은 메일이 있는 메일함마다 한 번씩."""
        found: dict[str, Mail] = {}
        with self.lock:
            for n, folder in enumerate(self.folders()):
                try:
                    self._open(folder)
                except Closed:
                    if n == 0:  # 받은메일함
                        raise
                    log.warning("네이버 메일함 하나를 열지 못함")
                    continue
                for mail in look(folder):
                    found.setdefault(mail.id, mail)
        return list(found.values())

    def _since(self, since: datetime) -> list[str]:
        """열어 둔 메일함에서 그날 뒤에 온 메일의 번호."""
        day = (since - timedelta(days=1)).astimezone(UTC)  # 서버는 날짜로만 찾고 시간대도 달라서, 하루 넉넉히 찾고 아래에서 시각을 다시 본다
        listed = self._ask(self.imap.uid, "SEARCH", None, "SINCE", f"{day.day:02d}-{MONTHS[day.month - 1]}-{day.year}")
        return b" ".join(part for part in listed if part).decode("ascii", "replace").split()[-MAX_LOOKED:]

    @staticmethod
    def _id(body: bytes, folder: str, uid: str, received: datetime) -> str:
        name = header(body, "message-id") or f"{folder} {uid} {received.isoformat()}"
        return MARK + hashlib.sha256(name.encode()).hexdigest()[:40]

    def _titles(self, folder: str, since: datetime, wanted: Callable[[str], bool]) -> Iterator[Mail]:
        uids = self._since(since)
        for at in range(0, len(uids), AT_ONCE):
            for info, body in rows(self._ask(self.imap.uid, "FETCH", ",".join(uids[at:at + AT_ONCE]), "(UID INTERNALDATE RFC822.SIZE BODY.PEEK[HEADER.FIELDS (FROM SUBJECT MESSAGE-ID)])")):
                uid, came, size = re.search(r"\bUID (\d+)", info), re.search(r'INTERNALDATE "([^"]+)"', info), re.search(r"RFC822\.SIZE (\d+)", info)
                if not uid or not came or (size and int(size[1]) > MAX_BYTES) or not wanted(subject := header(body, "subject")):
                    continue
                received = datetime.strptime(came[1].strip(), "%d-%b-%Y %H:%M:%S %z").astimezone(UTC)
                if received >= since:
                    name, sender = parseaddr(header(body, "from"))
                    yield Mail(self._id(body, folder, uid[1], received), sender.lower(), subject, received, folder, uid[1], name)

    def _look(self, folder: str, since: datetime, wanted: Callable[[str], object]) -> Iterator[Mail]:
        uids = self._since(since)
        ours: dict[str, tuple[str, datetime]] = {}
        for at in range(0, len(uids), AT_ONCE):
            for info, body in rows(self._ask(self.imap.uid, "FETCH", ",".join(uids[at:at + AT_ONCE]), "(UID INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM)])")):
                uid, came = re.search(r"\bUID (\d+)", info), re.search(r'INTERNALDATE "([^"]+)"', info)
                sender = parseaddr(" ".join(str(message_from_bytes(body).get("from") or "").split()))[1].lower()
                if not uid or not came or not wanted(sender):
                    continue
                received = datetime.strptime(came[1].strip(), "%d-%b-%Y %H:%M:%S %z").astimezone(UTC)
                if received >= since:
                    ours[uid[1]] = (sender, received)
        if not ours:
            return
        for info, body in rows(self._ask(self.imap.uid, "FETCH", ",".join(ours), "(UID RFC822.SIZE BODY.PEEK[HEADER.FIELDS (SUBJECT MESSAGE-ID)])")):
            uid, size = re.search(r"\bUID (\d+)", info), re.search(r"RFC822\.SIZE (\d+)", info)
            if not uid or uid[1] not in ours or (size and int(size[1]) > MAX_BYTES):
                continue
            sender, received = ours[uid[1]]
            yield Mail(self._id(body, folder, uid[1], received), sender, header(body, "subject"), received, folder, uid[1])

    def read(self, mail: Mail) -> bytes:
        """메일 한 통 전체. 읽음 표시는 바뀌지 않는다."""
        with self.lock:
            self._open(mail.folder)
            found = next(rows(self._ask(self.imap.uid, "FETCH", mail.uid, "(UID BODY.PEEK[])")), None)
        if not found:
            raise NaverError("네이버 메일 한 통을 열지 못했어요. 다음에 확인할 때 다시 읽어요.")
        return found[1]


def dial() -> imaplib.IMAP4:
    return imaplib.IMAP4_SSL(HOST, PORT, ssl_context=ssl.create_default_context(), timeout=SECONDS)


class NaverMail:
    def __init__(self, settings: Settings, engine, dial: Callable[[], imaplib.IMAP4] = dial):
        self.settings, self.engine, self.dial = settings, engine, dial

    @property
    def ready(self) -> bool:
        return bool(self.settings.google_client_secret)  # 비밀번호를 잠글 열쇠(my_slack.box)

    def _row(self, owner: str) -> dict | None:
        if not self.ready:
            return None
        with self.engine.connect() as db:
            row = db.execute(select(links).where(links.c.owner == owner)).mappings().first()
        return dict(row) if row else None

    def status(self, owner: str) -> dict:
        """on: 연결했는지. error: 연결했는데 네이버가 더 받아 주지 않는 이유."""
        row = self._row(owner)
        return {"ready": self.ready, "on": bool(row), "email": f"{row['name']}@naver.com" if row else None, "error": REFUSED if row and row["refused_at"] else None}

    def owners(self) -> list[str]:
        if not self.ready:
            return []
        with self.engine.connect() as db:
            return list(db.execute(select(links.c.owner)).scalars())

    def read_until(self, owner: str) -> str | None:
        row = self._row(owner)
        return row["read_until"] if row else None

    def mark(self, owner: str, **values) -> None:
        with self.engine.begin() as db:
            db.execute(update(links).where(links.c.owner == owner).values(**values))

    def _login(self, name: str, password: str) -> Mailbox:
        broken = NaverError("네이버 메일 서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.")
        try:
            imap = self.dial()
        except (OSError, imaplib.IMAP4.error) as error:
            log.warning("네이버 메일 서버에 연결하지 못함: %s", type(error).__name__)
            raise broken from None
        try:
            imap.login(name, password)
            return Mailbox(imap)
        except (OSError, imaplib.IMAP4.abort) as error:
            log.warning("네이버 로그인 중 연결이 끊김: %s", type(error).__name__)
            problem = broken
        except imaplib.IMAP4.error as error:
            found = re.search(r"\[([A-Z-]{3,40})\]", str(error))  # 서버가 붙이는 이유 이름만 남긴다. 아이디나 비밀번호는 없다
            log.warning("네이버가 로그인을 거절함: %s", found[1] if found else "이유 없음")
            problem = broken if found and found[1] in LATER else Refused(REFUSED)
        Mailbox(imap).__exit__()
        raise problem

    def connect(self, owner: str, name: str, password: str) -> dict:
        """네이버가 받아 준 비밀번호만 저장한다."""
        if not self.ready:
            raise NaverError("네이버 메일 연결은 아직 준비 중이에요.")
        name, _, host = name.strip().lower().partition("@")
        if host not in ("", "naver.com") or not ID.fullmatch(name):
            raise NaverError("네이버 아이디를 확인해 주세요. @naver.com 앞부분만 넣으면 돼요.")
        password = re.sub(r"[\s-]", "", password)
        if not PASSWORD.fullmatch(password):
            raise NaverError("앱 비밀번호가 아닌 것 같아요. 평소 쓰는 비밀번호 말고, 네이버가 만들어 준 앱 비밀번호를 넣어 주세요.")
        try:
            with self._login(name, password) as mailbox:
                mailbox.folders()
        except Refused:
            raise NaverError("네이버가 받아 주지 않았어요. 1번의 IMAP 설정을 저장했는지, 아이디와 앱 비밀번호가 맞는지 확인해 주세요.") from None
        with self.engine.begin() as db:
            db.execute(delete(links).where(links.c.owner == owner))
            db.execute(insert(links).values(owner=owner, name=name, box=box(self.settings, "naver-mail").encrypt(password.encode()).decode(), created_at=st.now()))
        return self.status(owner)

    def mailbox(self, owner: str, by_hand: bool = False, now: datetime | None = None) -> Mailbox:
        """메일함을 연다. 네이버가 거절했으면 하루 뒤에, 또는 본인이 '지금 확인'을 눌렀을 때(by_hand)만 다시 해 본다."""
        row, now = self._row(owner), now or datetime.now(UTC)
        if not row:
            raise NaverError("네이버 메일이 연결되어 있지 않아요.")
        if row["refused_at"] and not by_hand and now - datetime.fromisoformat(row["refused_at"]) < WAIT:
            raise Refused(REFUSED)
        try:
            opened = self._login(row["name"], box(self.settings, "naver-mail").decrypt(row["box"].encode()).decode())
        except (InvalidToken, Refused):  # 서버의 열쇠가 바뀌었거나 네이버가 거절했다
            self.mark(owner, refused_at=now.isoformat())
            raise Refused(REFUSED) from None
        if row["refused_at"]:
            self.mark(owner, refused_at=None)
        return opened

    def disconnect(self, owner: str) -> None:
        with self.engine.begin() as db:
            db.execute(delete(links).where(links.c.owner == owner))
