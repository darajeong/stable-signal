"""구글 연결 (12/22 다라): 본인 Gmail로 본인에게 메일 보내기, 본인 캘린더에 일정 넣기.

- 기본 권한은 두 가지다: 메일 보내기(gmail.send), 캘린더 일정(calendar.events).
- 메일 읽기(gmail.readonly)는 로그인한 사람이 따로 켤 때만 받는다(GOOGLE_MAIL_READ=1). 무엇을 읽는지는 app/alert_mails.py.
- 메일은 연결한 본인 주소로만 보낸다. 다른 사람에게 보내는 길은 없다.
- 홈 캘린더에 보여 줄 일정은 제목과 시각만 읽어 화면으로 넘긴다. 저장하거나 AI에 보내지 않고, 장소·참석자·설명은 넘기지 않는다.
- 계속 쓰는 토큰(refresh token)은 암호화해서 저장한다. 연결을 끊으면 구글 쪽 권한도 취소하고 지운다.
- GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET이 없으면 꺼져 있다(나머지 기능은 그대로).
"""
import base64
import hashlib
import json
from datetime import date, datetime, time, timedelta, timezone
from email.message import EmailMessage
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Column, String, Table, Text, delete, insert, select, update

from . import store as st
from .config import Settings

GMAIL = "https://www.googleapis.com/auth/gmail.send"
CALENDAR = "https://www.googleapis.com/auth/calendar.events"
READ = "https://www.googleapis.com/auth/gmail.readonly"
MAIL_URL = "https://gmail.googleapis.com/gmail/v1/users/me"
TOKEN_URL = "https://oauth2.googleapis.com/token"
EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
KST = timezone(timedelta(hours=9))

links = Table(
    "google_links", st.meta,
    Column("owner", String(40), primary_key=True),  # 로그인 계정 id, 게스트면 세션 id
    Column("email", String(320), nullable=False),
    Column("token", Text, nullable=False),  # 암호화한 refresh token
    Column("scopes", Text, nullable=False),
    Column("created_at", String(40), nullable=False),
)


class HomeEvent(BaseModel):
    """홈 캘린더에서 등록하거나 고친 일정. 시각이 없으면 하루 종일 일정이다."""
    title: str = Field(min_length=1, max_length=200)
    day: date
    at: time | None = None
    minutes: int | None = Field(default=None, ge=1, le=1440)
    memo: str = Field(default="", max_length=2000)

    @field_validator("title")
    @classmethod
    def _one_line(cls, value: str) -> str:
        if not (value := " ".join(value.split())):
            raise ValueError("제목이 비어 있음")
        return value

    def body(self) -> dict:
        if self.at is None:
            edge = lambda day: {"date": day.isoformat(), "dateTime": None}  # noqa: E731
            start, end = edge(self.day), edge(self.day + timedelta(days=1))  # 구글의 끝 날짜는 그날을 넣지 않는다
        else:
            begin = datetime.combine(self.day, self.at.replace(tzinfo=None, second=0, microsecond=0), KST)
            edge = lambda moment: {"dateTime": moment.isoformat(), "timeZone": "Asia/Seoul", "date": None}  # noqa: E731
            start, end = edge(begin), edge(begin + timedelta(minutes=self.minutes or 60))
        return {"summary": self.title, "description": self.memo, "start": start, "end": end}


class OutMail(BaseModel):
    """인사팀에 보내는 메일. 화면에서 사용자가 쓰고 확인한 것만 온다."""
    to: str = Field(max_length=200, pattern=r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$")
    subject: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=10_000)


class GoogleError(Exception):
    """화면에 그대로 보여 줘도 되는 이유. 구글이 돌려준 글이나 토큰은 넣지 않는다."""


class Google:
    def __init__(self, settings: Settings, engine, http: httpx.Client | None = None):
        self.settings, self.engine = settings, engine
        self.http = http or httpx.Client(timeout=15)

    @property
    def ready(self) -> bool:
        return bool(self.settings.google_client_id and self.settings.google_client_secret)

    @property
    def mail_ready(self) -> bool:
        return self.ready and self.settings.google_mail_read

    def _box(self) -> Fernet:
        return Fernet(base64.urlsafe_b64encode(hashlib.sha256(f"google-link:{self.settings.google_client_secret}".encode()).digest()))

    def url(self, redirect_uri: str, state: str, mail: bool = False) -> str:
        return "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode({
            "client_id": self.settings.google_client_id, "redirect_uri": redirect_uri, "response_type": "code",
            "scope": " ".join(["openid", "email", GMAIL, CALENDAR, *([READ] if mail else [])]), "access_type": "offline", "prompt": "consent", "state": state,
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

    def connect(self, owner: str, code: str, redirect_uri: str, mail: bool = False) -> dict:
        """mail: 메일 읽기를 켤 수 있는 사람(로그인 계정)인지. 아니면 그 권한이 와도 적지 않고 쓰지 않는다."""
        made = self._post_token(code=code, redirect_uri=redirect_uri, grant_type="authorization_code")
        scopes = set(made.get("scope", "").split()) - (set() if mail and self.mail_ready else {READ})
        if not made.get("refresh_token") or not made.get("id_token"):
            raise GoogleError("구글이 계속 쓸 수 있는 권한을 주지 않았어요. 다시 연결해 주세요.")
        if not scopes & {GMAIL, CALENDAR, READ}:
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
        return {"ready": self.ready, "email": row["email"] if row else None, "gmail": GMAIL in scopes, "calendar": CALENDAR in scopes,
                "mail_ready": self.mail_ready, "mail": self.mail_ready and READ in scopes}

    def owners(self, scope: str) -> list[str]:
        with self.engine.connect() as db:
            return [row.owner for row in db.execute(select(links.c.owner, links.c.scopes)) if scope in row.scopes.split()]

    def stop_mail(self, owner: str) -> None:
        """메일 읽기만 끈다. 구글에 남은 읽기 권한은 연결을 끊어야 없어지지만, 우리 쪽에서는 더 쓰지 않는다."""
        if row := self._row(owner):
            scopes = " ".join(scope for scope in row["scopes"].split() if scope != READ)
            with self.engine.begin() as db:
                db.execute(update(links).where(links.c.owner == owner).values(scopes=scopes))

    def disconnect(self, owner: str) -> None:
        row = self._row(owner)
        with self.engine.begin() as db:
            db.execute(delete(links).where(links.c.owner == owner))
        if row and self.ready:
            try:
                self.http.post("https://oauth2.googleapis.com/revoke", data={"token": self._box().decrypt(row["token"].encode()).decode()})
            except (httpx.HTTPError, InvalidToken):
                pass  # 우리 쪽 토큰은 이미 지웠다

    def _access(self, owner: str, scope: str) -> str:
        row = self._row(owner)
        if not self.ready or not row or scope not in row["scopes"].split():
            raise GoogleError("구글이 연결되어 있지 않아요.")
        try:
            refresh = self._box().decrypt(row["token"].encode()).decode()
        except InvalidToken:
            raise GoogleError("구글 연결이 만료됐어요. 다시 연결해 주세요.") from None
        return self._post_token(refresh_token=refresh, grant_type="refresh_token")["access_token"]

    def _call(self, owner: str, scope: str, method: str, url: str, body: dict | None = None) -> dict:
        return self._request(self._access(owner, scope), method, url, body)

    def _request(self, access: str, method: str, url: str, body: dict | None = None) -> dict:
        try:
            res = self.http.request(method, url, json=body, headers={"Authorization": f"Bearer {access}"})
        except httpx.HTTPError as error:
            raise GoogleError("구글에 연결하지 못했어요.") from error
        if res.status_code >= 400:
            raise GoogleError(f"구글이 거절했어요(HTTP {res.status_code}).")
        return res.json() if res.content else {}

    def mailbox(self, owner: str):
        """본인 메일함을 읽는 함수 get(길, 조건). 메일을 여러 통 읽어도 열쇠는 한 번만 받는다."""
        access = self._access(owner, READ)
        return lambda path, query: self._request(access, "GET", f"{MAIL_URL}/{path}?" + urlencode(query, doseq=True))

    def mail_me(self, owner: str, subject: str, text: str) -> None:
        """연결한 본인 주소로만 보낸다."""
        row = self._row(owner)
        if not row:
            raise GoogleError("구글이 연결되어 있지 않아요.")
        self.send_mail(owner, row["email"], subject, text)

    def send_mail(self, owner: str, to: str, subject: str, text: str) -> None:
        """본인 Gmail에서 한 사람에게 보낸다. 본인이 아닌 주소로는 화면에서 보내기를 누른 때(main.py /google/send)만 부른다."""
        message = EmailMessage()
        message["To"] = to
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

    # 홈 캘린더 (12/23 다라)
    def events(self, owner: str, start: date, end: date) -> list[dict]:
        """start부터 end까지(end 포함) 내 기본 캘린더 일정의 제목과 시각만."""
        edge = lambda day: datetime.combine(day, time.min, KST).isoformat()  # noqa: E731
        got = self._call(owner, CALENDAR, "GET", f"{EVENTS_URL}?" + urlencode({
            "timeMin": edge(start), "timeMax": edge(end + timedelta(days=1)), "timeZone": "Asia/Seoul",
            "singleEvents": "true", "orderBy": "startTime", "maxResults": 250,
            "fields": "items(id,status,summary,eventType,htmlLink,start,end)",
        }))
        return [shown for item in got.get("items", []) if (shown := self._shown(item))]

    @staticmethod
    def _shown(item: dict) -> dict | None:
        begin, finish = item.get("start", {}), item.get("end", {})
        if item.get("status") == "cancelled" or item.get("eventType") == "workingLocation":
            return None
        row = {"id": item["id"], "title": item.get("summary") or "(제목 없음)", "link": item.get("htmlLink", "")}
        if day := begin.get("date"):
            last = date.fromisoformat(finish.get("date", day)) - timedelta(days=1)
            return row | {"day": day, "until": max(day, last.isoformat()), "at": None, "minutes": None}
        if not begin.get("dateTime"):
            return None
        first = datetime.fromisoformat(begin["dateTime"]).astimezone(KST)
        last = datetime.fromisoformat(finish.get("dateTime", begin["dateTime"])).astimezone(KST)
        day = first.date().isoformat()
        return row | {"day": day, "until": day, "at": f"{first:%H:%M}", "minutes": int((last - first).total_seconds() // 60) or None}

    def save_event(self, owner: str, event: HomeEvent, event_id: str | None = None) -> str:
        """새로 넣거나(event_id 없음) 고친다. 일정 id를 돌려준다."""
        body = event.body()
        if event_id:  # 빈 값(None)은 구글에서 그 칸을 지우라는 뜻이라, 하루 종일 ↔ 시각 있는 일정으로 바꿀 때 필요하다
            return self._call(owner, CALENDAR, "PATCH", f"{EVENTS_URL}/{event_id}", body)["id"]
        for edge in (body["start"], body["end"]):
            edge.pop("date" if edge.get("date") is None else "dateTime")
        return self._call(owner, CALENDAR, "POST", EVENTS_URL, body)["id"]

    def remove_event(self, owner: str, event_id: str) -> None:
        self._call(owner, CALENDAR, "DELETE", f"{EVENTS_URL}/{event_id}")
