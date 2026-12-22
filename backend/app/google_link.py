"""구글 연결 (12/22 다라): 본인 Gmail로 본인에게 메일 보내기, 본인 캘린더에 일정 넣기.

- 권한은 두 가지만 받는다: 메일 보내기(gmail.send), 캘린더 일정(calendar.events). 메일을 읽는 권한은 받지 않는다.
- 메일은 연결한 본인 주소로만 보낸다. 다른 사람에게 보내는 길은 없다.
- 계속 쓰는 토큰(refresh token)은 암호화해서 저장한다. 연결을 끊으면 구글 쪽 권한도 취소하고 지운다.
- GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET이 없으면 꺼져 있다(나머지 기능은 그대로).
"""
import base64
import hashlib
import json
from datetime import datetime, timedelta
from email.message import EmailMessage
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import Column, String, Table, Text, delete, insert, select

from . import store as st
from .config import Settings

GMAIL = "https://www.googleapis.com/auth/gmail.send"
CALENDAR = "https://www.googleapis.com/auth/calendar.events"
TOKEN_URL = "https://oauth2.googleapis.com/token"
EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"

links = Table(
    "google_links", st.meta,
    Column("owner", String(40), primary_key=True),  # 로그인 계정 id, 게스트면 세션 id
    Column("email", String(320), nullable=False),
    Column("token", Text, nullable=False),  # 암호화한 refresh token
    Column("scopes", Text, nullable=False),
    Column("created_at", String(40), nullable=False),
)


class GoogleError(Exception):
    """화면에 그대로 보여 줘도 되는 이유. 구글이 돌려준 글이나 토큰은 넣지 않는다."""


class Google:
    def __init__(self, settings: Settings, engine, http: httpx.Client | None = None):
        self.settings, self.engine = settings, engine
        self.http = http or httpx.Client(timeout=15)

    @property
    def ready(self) -> bool:
        return bool(self.settings.google_client_id and self.settings.google_client_secret)

    def _box(self) -> Fernet:
        return Fernet(base64.urlsafe_b64encode(hashlib.sha256(f"google-link:{self.settings.google_client_secret}".encode()).digest()))

    def url(self, redirect_uri: str, state: str) -> str:
        return "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode({
            "client_id": self.settings.google_client_id, "redirect_uri": redirect_uri, "response_type": "code",
            "scope": f"openid email {GMAIL} {CALENDAR}", "access_type": "offline", "prompt": "consent", "state": state,
        })

    def _post_token(self, **body) -> dict:
        body |= {"client_id": self.settings.google_client_id, "client_secret": self.settings.google_client_secret}
        try:
            res = self.http.post(TOKEN_URL, data=body)
        except httpx.HTTPError as error:
            raise GoogleError("구글에 연결하지 못했어요.") from error
        if res.status_code != 200:
            raise GoogleError("구글이 연결을 받아 주지 않았어요. 다시 연결해 주세요.")
        return res.json()

    def connect(self, owner: str, code: str, redirect_uri: str) -> dict:
        made = self._post_token(code=code, redirect_uri=redirect_uri, grant_type="authorization_code")
        scopes = set(made.get("scope", "").split())
        if not made.get("refresh_token") or not made.get("id_token"):
            raise GoogleError("구글이 계속 쓸 수 있는 권한을 주지 않았어요. 다시 연결해 주세요.")
        if not scopes & {GMAIL, CALENDAR}:
            raise GoogleError("메일 보내기나 캘린더 권한에 체크하고 다시 연결해 주세요.")
        # id_token은 구글에서 직접 받은 것이라 내용만 읽는다
        part = made["id_token"].split(".")[1]
        email = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))).get("email", "")
        if not email:
            raise GoogleError("구글 계정의 이메일을 확인하지 못했어요.")
        token = self._box().encrypt(made["refresh_token"].encode()).decode()
        with self.engine.begin() as db:
            db.execute(delete(links).where(links.c.owner == owner))
            db.execute(insert(links).values(owner=owner, email=email, token=token, scopes=" ".join(sorted(scopes)), created_at=st.now()))
        return self.status(owner)

    def _row(self, owner: str) -> dict | None:
        with self.engine.connect() as db:
            row = db.execute(select(links).where(links.c.owner == owner)).mappings().first()
        return dict(row) if row else None

    def status(self, owner: str) -> dict:
        row = self._row(owner) if self.ready else None
        scopes = row["scopes"].split() if row else []
        return {"ready": self.ready, "email": row["email"] if row else None, "gmail": GMAIL in scopes, "calendar": CALENDAR in scopes}

    def disconnect(self, owner: str) -> None:
        row = self._row(owner)
        with self.engine.begin() as db:
            db.execute(delete(links).where(links.c.owner == owner))
        if row and self.ready:
            try:
                self.http.post("https://oauth2.googleapis.com/revoke", data={"token": self._box().decrypt(row["token"].encode()).decode()})
            except (httpx.HTTPError, InvalidToken):
                pass  # 우리 쪽 토큰은 이미 지웠다

    def _call(self, owner: str, scope: str, method: str, url: str, body: dict | None = None) -> dict:
        row = self._row(owner)
        if not self.ready or not row or scope not in row["scopes"].split():
            raise GoogleError("구글이 연결되어 있지 않아요.")
        try:
            refresh = self._box().decrypt(row["token"].encode()).decode()
        except InvalidToken:
            raise GoogleError("구글 연결이 만료됐어요. 다시 연결해 주세요.") from None
        access = self._post_token(refresh_token=refresh, grant_type="refresh_token")["access_token"]
        try:
            res = self.http.request(method, url, json=body, headers={"Authorization": f"Bearer {access}"})
        except httpx.HTTPError as error:
            raise GoogleError("구글에 연결하지 못했어요.") from error
        if res.status_code >= 400:
            raise GoogleError(f"구글이 거절했어요(HTTP {res.status_code}).")
        return res.json() if res.content else {}

    def mail_me(self, owner: str, subject: str, text: str) -> None:
        """연결한 본인 주소로만 보낸다."""
        row = self._row(owner)
        if not row:
            raise GoogleError("구글이 연결되어 있지 않아요.")
        message = EmailMessage()
        message["To"] = row["email"]
        message["Subject"] = " ".join(subject.split())
        message.set_content(text)
        raw = base64.urlsafe_b64encode(message.as_bytes()).decode()
        self._call(owner, GMAIL, "POST", "https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {"raw": raw})

    def add_event(self, owner: str, title: str, at: datetime) -> str:
        """그 시각에 휴대폰으로 알림이 울리는 30분짜리 일정. 일정 id를 돌려준다."""
        when = lambda moment: {"dateTime": moment.isoformat(), "timeZone": "Asia/Seoul"}  # noqa: E731
        made = self._call(owner, CALENDAR, "POST", EVENTS_URL, {
            "summary": title, "description": "Stable Signal의 시그가 예약한 알림이에요.",
            "start": when(at), "end": when(at + timedelta(minutes=30)),
            "reminders": {"useDefault": False, "overrides": [{"method": "popup", "minutes": 0}]},
        })
        return made["id"]

    def remove_event(self, owner: str, event_id: str) -> None:
        self._call(owner, CALENDAR, "DELETE", f"{EVENTS_URL}/{event_id}")
