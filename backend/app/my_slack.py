"""각자 자기 슬랙으로 알림 받기 (12/27 다라).

팀 시연 채널(app/notify.py)과 다르다. 로그인한 사람이 자기 슬랙에서 만든 웹훅 주소를 붙여넣으면, 그 사람의 알림은 그 주소로만 보낸다.
- 주소를 아는 사람은 누구나 그 채널에 글을 보낼 수 있어서 비밀번호처럼 다룬다: 잠가서 저장하고, 화면·로그·실행 기록에 남기지 않는다.
- 우리 서버가 아무 주소나 부르지 않도록 슬랙 웹훅 모양과 똑같은 주소만 받는다.
- 연결할 때 확인 메시지를 하나 보내 보고, 슬랙이 받아 준 주소만 저장한다.
"""
import base64
import hashlib
import logging
import re

import httpx
from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import Column, String, Table, Text, delete, insert, select, update

from . import notify  # noqa: F401 - httpx가 요청 주소를 로그에 적지 않게 막는 설정이 여기 있다
from . import store as st
from .config import Settings

log = logging.getLogger(__name__)
HOOK = re.compile(r"https://hooks\.slack\.com/services/T[A-Z0-9]{2,20}/B[A-Z0-9]{2,20}/[A-Za-z0-9]{8,80}")
HELLO = "연결됐어요! 앞으로 시그가 보내는 알림은 여기로 와요."
DEAD = {403, 404, 410}  # 슬랙에서 앱이나 채널을 지웠을 때. 다시 보내도 안 된다

links = Table(
    "slack_links", st.meta,
    Column("owner", String(40), primary_key=True),  # 로그인 계정 id
    Column("box", Text, nullable=False),  # 잠근 웹훅 주소
    Column("created_at", String(40), nullable=False),
    Column("error", String(200)),  # 슬랙이 더 받지 않는 주소면 이유. 화면에서 다시 연결하게 한다
)


class SlackError(Exception):
    """화면에 그대로 보여 줄 이유."""


def box(settings: Settings, name: str) -> Fernet:
    """서버만 아는 값으로 만든 자물쇠. google_link.Google._box와 같은 방법이고, 쓰는 곳마다 이름을 달리해 서로 열지 못한다."""
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(f"{name}:{settings.google_client_secret}".encode()).digest()))


def safe(text: str) -> str:
    """메일에서 온 글이 <!channel>처럼 모두를 부르거나 링크·굵은 글씨가 되지 않게 한다."""
    text = re.sub(r"[*`]", "", text).replace("~", "∼")
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def mark(owner: str) -> str:
    """alert_watches와 alerts(app/daily.py)에서 이 계정의 줄 앞에 붙는 표시. 브라우저가 보내는 id에는 ':'를 쓸 수 없어서 남의 것을 흉내 낼 수 없다."""
    return f"me:{owner}"


def card(head: str, parts: list[str], buttons: list[tuple[str, str]]) -> dict:
    """알림 하나의 모양: 제목, 본문 몇 덩이(safe를 거친 글), 누르면 사이트나 공고가 열리는 단추."""
    blocks = [{"type": "header", "text": {"type": "plain_text", "text": head[:150], "emoji": True}}]
    blocks += [{"type": "section", "text": {"type": "mrkdwn", "text": part[:2900]}} for part in parts if part]
    blocks.append({"type": "actions", "elements": [
        {"type": "button", "text": {"type": "plain_text", "text": text}, "url": url, "action_id": f"open{n}"} | ({} if n else {"style": "primary"})
        for n, (text, url) in enumerate(buttons)]})
    return {"text": "\n".join([safe(head), *parts[:1]]), "blocks": blocks, "unfurl_links": False}


class MySlack:
    def __init__(self, settings: Settings, engine, http: httpx.Client | None = None):
        self.settings, self.engine = settings, engine
        self.http = http or httpx.Client(timeout=10, follow_redirects=False)

    @property
    def ready(self) -> bool:
        return bool(self.settings.google_client_secret)

    def _row(self, owner: str) -> dict | None:
        if not self.ready:
            return None
        with self.engine.connect() as db:
            row = db.execute(select(links).where(links.c.owner == owner)).mappings().first()
        return dict(row) if row else None

    def status(self, owner: str) -> dict:
        """on: 연결했는지. error: 연결했는데 슬랙이 더 받지 않는 이유. since: 연결한 때."""
        row = self._row(owner)
        return {"ready": self.ready, "on": bool(row), "error": row["error"] if row else None, "since": row["created_at"] if row else None}

    def _post(self, url: str, message: dict) -> tuple[str | None, bool]:
        """(못 보낸 이유, 이 주소를 더 쓸 수 없는지). 이유에는 주소를 넣지 않는다."""
        try:
            response = self.http.post(url, json=message)
        except httpx.TimeoutException:
            return "TIMEOUT", False
        except Exception as error:  # noqa: BLE001 - 오류 글에 주소가 섞일 수 있어 종류만 남긴다
            return type(error).__name__, False
        if response.status_code == 200:
            return None, False
        return f"HTTP_{response.status_code}", response.status_code in DEAD

    def connect(self, owner: str, url: str) -> dict:
        if not self.ready:
            raise SlackError("슬랙 연결은 아직 준비 중이에요.")
        url = url.strip()
        if not HOOK.fullmatch(url):
            raise SlackError("슬랙 웹훅 주소가 아니에요. https://hooks.slack.com/services/로 시작하는 주소를 통째로 붙여넣어 주세요.")
        error, dead = self._post(url, {"text": HELLO})
        if error:
            raise SlackError("슬랙이 이 주소를 받아 주지 않았어요. 주소를 다시 복사해 주세요." if dead else "슬랙에 확인 메시지를 보내지 못했어요. 잠시 뒤 다시 해 주세요.")
        with self.engine.begin() as db:
            db.execute(delete(links).where(links.c.owner == owner))
            db.execute(insert(links).values(owner=owner, box=box(self.settings, "slack-link").encrypt(url.encode()).decode(), created_at=st.now(), error=None))
        return self.status(owner)

    def send(self, owner: str, message: dict) -> str | None:
        """보냈으면 None, 못 보냈으면 이유."""
        row = self._row(owner)
        if not row:
            return "슬랙이 연결되어 있지 않음"
        try:
            url = box(self.settings, "slack-link").decrypt(row["box"].encode()).decode()
        except InvalidToken:
            error, dead = "주소를 열 수 없음", True
        else:
            error, dead = self._post(url, message)
        told = "슬랙이 이 주소를 더 받지 않아요. 새 주소로 다시 연결해 주세요." if dead else None
        if told != row["error"] and (dead or not error):
            with self.engine.begin() as db:
                db.execute(update(links).where(links.c.owner == owner, links.c.box == row["box"]).values(error=told))
        if error:
            log.warning("내 슬랙 알림 실패: %s", error)
        return error

    def disconnect(self, owner: str) -> None:
        with self.engine.begin() as db:
            db.execute(delete(links).where(links.c.owner == owner))

    def close(self) -> None:
        self.http.close()
