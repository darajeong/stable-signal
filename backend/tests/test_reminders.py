"""말로 예약하는 알림(app/reminders.py), 구글 연결(app/google_link.py), 모델 고르기(app/models.py)."""
import base64
import json
from datetime import UTC, datetime, timedelta
from email import message_from_bytes
from unittest.mock import MagicMock

import httpx
import pytest
from fastapi.testclient import TestClient

from app import google_link, models, reminders
from app.main import create_app
from tests.test_slack import KEY, make_settings

NOW = datetime(2026, 12, 22, 7, 0, tzinfo=UTC)  # 한국 12/22(화) 16:00
BACK = "http://localhost:3000/settings/google"


class FakeGoogle:
    def __init__(self):
        self.items = []
        self.calls, self.fail, self.scope = [], None, f"openid {google_link.GMAIL} {google_link.CALENDAR}"

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.calls.append((request.method, request.url.path, request.content.decode()))
        if self.fail and self.fail in request.url.path:
            return httpx.Response(400, json={"error": "secret-detail"})
        if request.url.path == "/token":
            part = base64.urlsafe_b64encode(json.dumps({"email": "me@example.com"}).encode()).decode().rstrip("=")
            return httpx.Response(200, json={"access_token": "access", "refresh_token": "refresh-secret", "id_token": f"a.{part}.c", "scope": self.scope})
        if request.method == "GET":
            self.query = dict(request.url.params)
            return httpx.Response(200, json={"items": self.items})
        return httpx.Response(204) if request.method == "DELETE" else httpx.Response(200, json={"id": "event1"})

    def paths(self, word):
        return [call for call in self.calls if word in call[1]]


class Case:
    def __init__(self, client):
        self.client, self.sent, self.error = client, [], None
        self.book = client.app.state.reminders
        self.google = FakeGoogle()
        self.book.google.http = httpx.Client(transport=httpx.MockTransport(self.google))
        client.app.state.service.notifier = lambda settings, text: self.error or self.sent.append(text)
        self.head = self.login()

    def login(self):
        return {"Authorization": f"Bearer {self.client.post('/sessions').json()['session_id']}"}

    def connect(self):
        return self.client.post("/google/connect", json={"code": "code", "redirect_uri": BACK}, headers=self.head)

    def book_it(self, *channels, at=None, title="LG전자 자기소개서 제출", key=KEY):
        at = at or datetime.now(UTC) + timedelta(hours=3)
        head = self.head | ({"X-Demo-Key": key} if key else {})
        return self.client.post("/reminders", json={"title": title, "at": at.isoformat(), "channels": channels}, headers=head)

    def later(self, hours=3.01):
        return self.book.run(datetime.now(UTC) + timedelta(hours=hours))

    def row(self):
        return self.client.get("/reminders", headers=self.head).json()[0]


@pytest.fixture
def case(tmp_path, monkeypatch):
    monkeypatch.delenv("RENDER_EXTERNAL_URL", raising=False)
    with TestClient(create_app(make_settings(tmp_path, google_client_id="id", google_client_secret="secret"))) as client:
        yield Case(client)


def asked(**changes):
    return reminders.Asked(**({"action": "new", "targets": [], "title": "LG전자 자기소개서 제출", "day": "2026-12-23", "time": "13:00", "prepare": False, "channels": []} | changes))


def read(answer, text="내일 LG전자 자소서 제출해야해. 오후 1시에 알림 오도록 설정해줘.", booked=()):
    model = MagicMock()
    model.with_structured_output.return_value.invoke.return_value = answer
    return reminders.parse(reminders.ParseBody(text=text, booked=list(booked)), model, 0, NOW), model


def test_parse_with_model():
    got, model = read(asked())
    assert got == {"wants": True, "action": "new", "targets": [], "title": "LG전자 자기소개서 제출", "at": "2026-12-23T13:00:00+09:00", "early": False, "channels": [], "ask": None}
    human = model.with_structured_output.return_value.invoke.call_args[0][0][1][1]
    assert "지금: 2026-12-22 (화) 16:00" in human
    assert read(asked(time=""))[0]["at"] is None and "언제" in read(asked(time=""))[0]["ask"]
    assert "지난" in read(asked(day="2026-12-22", time="13:00"))[0]["ask"]
    assert read(asked(action="none"))[0]["wants"] is False


@pytest.mark.parametrize(("text", "at"), [
    ("내일 LG전자 자소서 제출해야해. 오후 1시에 알림 오도록 설정해줘.", "2026-12-23T13:00:00+09:00"),
    ("12월 24일 오전 9시 반에 발표 준비 알려줘", "2026-12-24T09:30:00+09:00"),
    ("3시에 알림 해줘", "2026-12-23T15:00:00+09:00"),
    ("1월 3일 저녁 8시 10분에 알람", "2027-01-03T20:10:00+09:00"),
])
def test_parse_without_model(text, at):
    assert reminders.parse(reminders.ParseBody(text=text), None, 0, NOW)["at"] == at


def test_prepare_is_two_hours_before_the_start():
    got, model = read(asked(title="면접 준비", time="15:00", prepare=True), "내일 면접 3시니까 준비하라고 알려줘")
    assert (got["at"], got["early"], got["ask"]) == ("2026-12-23T13:00:00+09:00", True, None)
    assert "prepare를 true" in model.with_structured_output.return_value.invoke.call_args[0][0][0][1]
    assert read(asked(time="01:00", prepare=True))[0]["at"] == "2026-12-22T23:00:00+09:00"  # 자정을 넘으면 전날
    soon = read(asked(day="2026-12-22", time="17:30", prepare=True))[0]  # 지금은 16:00
    assert (soon["at"], soon["early"]) == (None, False) and "두 시간" in soon["ask"]
    assert "지난" in read(asked(day="2026-12-22", time="13:00", prepare=True))[0]["ask"]
    moved = read(asked(action="change", targets=[2], time="15:00", prepare=True), "카카오 3시로 바꿔줘", BOOKED)[0]
    assert (moved["at"], moved["early"]) == ("2026-12-23T15:00:00+09:00", False)  # 바꿀 때는 말한 시각 그대로


@pytest.mark.parametrize(("text", "at", "title"), [
    ("내일 면접 3시니까 준비하라고 알려줘", "2026-12-23T13:00:00+09:00", "면접 준비"),
    ("내일 오후 3시에 면접이 있으니까 준비하라고 알려줘", "2026-12-23T13:00:00+09:00", "면접 준비"),
    ("모레 오전 10시 반 카카오 면접이니까 준비하게 알려줘", "2026-12-24T08:30:00+09:00", "카카오 면접 준비"),
])
def test_prepare_without_model(text, at, title):
    got = reminders.parse(reminders.ParseBody(text=text), None, 0, NOW)
    assert (got["at"], got["early"], got["title"]) == (at, True, title)


@pytest.mark.parametrize(("text", "at"), [
    ("내일 3시에 면접 준비하라고 알려줘", "2026-12-23T15:00:00+09:00"),
    ("모레 오전 10시 반에 카카오 면접 준비 캘린더에 넣어줘", "2026-12-24T10:30:00+09:00"),
])
def test_said_time_is_kept_without_model(text, at):
    got = reminders.parse(reminders.ParseBody(text=text), None, 0, NOW)
    assert (got["at"], got["early"]) == (at, False)


def test_parse_without_model_title_and_other_talk():
    got = reminders.parse(reminders.ParseBody(text="내일 LG전자 자소서 제출해야해. 오후 1시에 알림 오도록 설정해줘."), None, 0, NOW)
    assert got["title"] == "LG전자 자소서 제출"
    assert not reminders.parse(reminders.ParseBody(text="내 강점이 뭐야?"), None, 0, NOW)["wants"]
    assert reminders.parse(reminders.ParseBody(text="알림 설정해 줘"), None, 0, NOW)["ask"]


BOOKED = [{"title": "LG전자 자소서 제출", "at": "2026-12-23T13:00:00+09:00", "channels": ["slack"]}, {"title": "카카오 면접 준비", "at": "2026-12-24T10:30:00+09:00"}]


def test_change_and_cancel_with_model():
    got, model = read(asked(action="change", targets=[1], title="", time="15:00"), "그거 3시로 바꿔줘", BOOKED)
    assert (got["targets"], got["title"], got["at"], got["channels"]) == ([0], "LG전자 자소서 제출", "2026-12-23T15:00:00+09:00", ["slack"])
    assert "1. LG전자 자소서 제출 | 2026-12-23 (수) 13:00 | 알릴 곳: 슬랙" in model.with_structured_output.return_value.invoke.call_args[0][0][1][1]
    assert read(asked(action="cancel", targets=[2, 9]), "카카오 취소", BOOKED)[0]["targets"] == [1]
    assert "어떤 알림" in read(asked(action="cancel"), "취소해줘", BOOKED)[0]["ask"]
    assert "없어요" in read(asked(action="cancel", targets=[1]), "취소해줘")[0]["ask"]
    assert read(asked(targets=[1]), booked=BOOKED)[0]["targets"] == []  # 새 예약은 있던 것을 건드리지 않는다


@pytest.mark.parametrize(("text", "action", "at", "channels"), [
    ("그거 3시로 바꿔줘", "change", "2026-12-23T15:00:00+09:00", ["slack"]),
    ("모레로 미뤄줘", "change", "2026-12-24T13:00:00+09:00", ["slack"]),
    ("메일로 보내줘", "change", "2026-12-23T13:00:00+09:00", ["gmail"]),
    ("그 알림 취소해줘", "cancel", None, []),
    ("모레 오전 10시 반에 카카오 면접 준비 캘린더에 넣어줘", "new", "2026-12-24T10:30:00+09:00", ["calendar"]),
])
def test_follow_ups_without_model(text, action, at, channels):
    got = reminders.parse(reminders.ParseBody(text=text, booked=BOOKED), None, 0, NOW)
    assert (got["action"], got["at"], got["channels"]) == (action, at, channels)
    assert got["targets"] == ([] if action == "new" else [0])


def test_tone_is_added_only_to_the_answer():
    from app.career_rag import Answer, Checked
    model = MagicMock()
    toned = models.Toned(model, "direct")
    toned.with_structured_output(Answer).invoke([("system", "규칙"), ("human", "질문")])
    sent = model.with_structured_output.return_value.invoke.call_args[0][0]
    assert "코치" in sent[0][1] and sent[1] == ("human", "질문")
    assert toned.with_structured_output(Checked) is model.with_structured_output.return_value


def test_document_style_is_added_only_to_writing():
    from app.career_rag import Checked
    from app.site_ai import Cover, ResumeReview
    model = MagicMock()
    styled = models.Styled(model, "short")
    for schema in (Cover, ResumeReview):
        styled.with_structured_output(schema).invoke([("system", "규칙"), ("human", "공고")])
        sent = model.with_structured_output.return_value.invoke.call_args[0][0]
        assert "간결형" in sent[0][1] and sent[1] == ("human", "공고")
    assert styled.with_structured_output(Checked) is model.with_structured_output.return_value


def test_slack_is_sent_once_at_the_time(case):
    assert case.book_it("slack").json()["status"] == "예약됨"
    assert case.later(2.9) == {"sent": 0, "failed": 0} and not case.sent
    assert case.later() == {"sent": 1, "failed": 0}
    assert case.later() == {"sent": 0, "failed": 0}
    assert len(case.sent) == 1 and case.sent[0].startswith("LG전자 자기소개서 제출, 지금 챙길 시간이에요\n부탁하신 ")
    assert case.row()["status"] == "보냄"


def test_slack_needs_key_and_cannot_call_everyone(case):
    assert case.book_it("slack", key=None).status_code == 403
    assert case.book_it("slack", key="wrong").status_code == 403
    case.book_it("slack", title="<!channel> 안녕")
    case.later()
    assert "<" not in case.sent[0]


def test_failure_is_recorded_and_too_late_is_not_sent(case):
    case.error = "TIMEOUT"
    case.book_it("slack")
    assert case.later()["failed"] == 1
    assert case.row()["status"] == "보내지 못함" and "TIMEOUT" in case.row()["results"]["slack"]
    case.error = None
    case.book_it("slack", at=datetime.now(UTC) + timedelta(hours=4))
    case.later(20)
    assert not case.sent


def test_google_mail_goes_only_to_me_and_calendar_is_made_at_once(case):
    assert case.book_it("gmail").status_code == 409
    assert case.connect().json() == {"ready": True, "email": "me@example.com", "gmail": True, "calendar": True, "mail_ready": False, "mail": False}
    assert case.book_it("gmail", "calendar").json()["results"] == {"calendar": "넣음"}
    event = json.loads(case.google.paths("/events")[0][2])
    assert event["summary"] == "LG전자 자기소개서 제출" and event["reminders"]["overrides"] == [{"method": "popup", "minutes": 0}]
    assert not case.google.paths("/messages/send")
    assert case.later()["sent"] == 1
    mail = message_from_bytes(base64.urlsafe_b64decode(json.loads(case.google.paths("/messages/send")[0][2])["raw"]))
    assert mail["To"] == "me@example.com"
    assert "챙길 시간" in mail.get_payload(decode=True).decode()
    assert len(case.google.paths("/events")) == 1


def test_token_is_encrypted_and_removed(case):
    case.connect()
    with case.book.engine.connect() as db:
        row = db.execute(google_link.select(google_link.links)).mappings().one()
    assert "refresh-secret" not in str(dict(row))
    assert case.client.delete("/google", headers=case.head).json() == {"ok": True, "on": False}
    assert "refresh-secret" in case.google.paths("/revoke")[0][2]
    assert case.client.get("/connections", headers=case.head).json()["google"]["email"] is None


def test_google_failures_do_not_book_or_leak(case):
    case.connect()
    case.google.fail = "/events"
    made = case.book_it("calendar")
    assert made.status_code == 502 and "secret-detail" not in made.text
    assert case.client.get("/reminders", headers=case.head).json() == []
    case.google.fail, case.google.scope = None, "openid email"
    assert case.connect().status_code == 400


def test_cancel_and_other_people(case):
    case.connect()
    made = case.book_it("calendar", "slack").json()
    other = case.login()
    assert case.client.get("/reminders", headers=other).json() == []
    assert case.client.delete(f"/reminders/{made['id']}", headers=other).status_code == 404
    assert case.client.get("/connections", headers=other).json() == {"google": {"ready": True, "email": None, "gmail": False, "calendar": False, "mail_ready": False, "mail": False},
                                                                              "slack": False, "my_slack": {"ready": True, "on": False, "error": None, "since": None, "alerts": False}}
    assert case.client.delete(f"/reminders/{made['id']}", headers=case.head).json() == {"ok": True, "note": None}
    assert case.google.paths("/events/event1")[0][0] == "DELETE"
    case.later()
    assert not case.sent
    assert case.client.delete(f"/reminders/{made['id']}", headers=case.head).status_code == 404


def test_only_future_and_limited(case):
    assert case.book_it("slack", at=datetime.now(UTC) - timedelta(minutes=1)).status_code == 422
    assert case.book_it("slack", at=datetime.now(UTC) + timedelta(days=500)).status_code == 422
    assert case.book_it("slack", title="   ").status_code == 422
    for _ in range(reminders.MAX_WAITING):
        assert case.book_it("slack").status_code == 200
    assert case.book_it("slack").status_code == 422


def test_stays_awake_for_what_this_server_sends(case):
    now = datetime.now(UTC)
    case.connect()
    case.book_it("calendar", at=now + timedelta(hours=2))
    case.book_it("slack", at=now + timedelta(hours=30))
    assert not case.book.must_wake(now)  # 캘린더는 구글이 알리고, 슬랙은 아직 멀다
    assert case.book.must_wake(now + timedelta(hours=5))


def test_google_start(case):
    url = case.client.post("/google/start", json={"redirect_uri": BACK, "state": "s" * 20}, headers=case.head).json()["url"]
    assert url.startswith("https://accounts.google.com/") and "gmail.send" in url and "gmail.readonly" not in url and "secret" not in url
    assert case.client.post("/google/start", json={"redirect_uri": "https://evil.example/x", "state": "s" * 20}, headers=case.head).status_code == 422


def test_clock_sends_by_itself(case):
    case.book_it("slack", at=datetime.now(UTC) + timedelta(seconds=1))
    for _ in range(50):
        if case.sent:
            break
        case.book.stopped or reminders.time.sleep(0.1)
    assert len(case.sent) == 1


def test_models_only_from_the_list(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    from langchain_openai import ChatOpenAI
    service = MagicMock()
    service.settings.model, service.settings.model_light, service.settings.model_choices = "openai:big", "openai:small", "anthropic:claude, openai:extra"
    service.model, service.model_light = ChatOpenAI(model="big"), ChatOpenAI(model="small")
    book = models.Models(service)
    listed = book.listed()
    assert [m["name"] for m in listed["models"]] == ["small", "big", "extra"] and listed["models"][0]["effort"]
    assert [p["ready"] for p in listed["providers"]] == [True, False, False]
    assert book.pick(None, None) is service.model_light and book.pick("openai:unknown", "huge") is service.model_light
    assert book.pick("openai:big", "low").reasoning_effort == "low" and service.model.reasoning_effort is None
    assert book.pick("openai:extra", None).model_name == "extra"


# 홈 캘린더 (12/23 다라)
def test_home_calendar_needs_google(case):
    for call in (lambda: case.client.get("/calendar?start=2026-12-01&end=2026-12-31", headers=case.head),
                 lambda: case.client.post("/calendar", json={"title": "면접", "day": "2026-12-26"}, headers=case.head)):
        assert call().status_code == 409
    assert not case.google.calls


def test_home_calendar_shows_only_title_and_time(case):
    case.connect()
    case.google.items = [
        {"id": "timed", "summary": "치과", "description": "비밀 메모", "location": "강남", "attendees": [{"email": "a@example.com"}],
         "htmlLink": "https://www.google.com/calendar/event?eid=1", "start": {"dateTime": "2026-12-26T01:30:00Z"}, "end": {"dateTime": "2026-12-26T02:15:00Z"}},
        {"id": "trip", "summary": "여행", "start": {"date": "2026-12-28"}, "end": {"date": "2026-12-31"}},
        {"id": "none", "start": {"date": "2026-12-30"}, "end": {"date": "2026-12-31"}},
        {"id": "gone", "status": "cancelled"},
        {"id": "office", "eventType": "workingLocation", "summary": "재택", "start": {"date": "2026-12-26"}, "end": {"date": "2026-12-27"}},
    ]
    res = case.client.get("/calendar?start=2026-11-29&end=2027-01-02", headers=case.head)
    assert res.json() == [
        {"id": "timed", "title": "치과", "link": "https://www.google.com/calendar/event?eid=1", "day": "2026-12-26", "until": "2026-12-26", "at": "10:30", "minutes": 45},
        {"id": "trip", "title": "여행", "link": "", "day": "2026-12-28", "until": "2026-12-30", "at": None, "minutes": None},
        {"id": "none", "title": "(제목 없음)", "link": "", "day": "2026-12-30", "until": "2026-12-30", "at": None, "minutes": None},
    ]
    assert case.google.query["timeMin"] == "2026-11-29T00:00:00+09:00" and case.google.query["timeMax"] == "2027-01-03T00:00:00+09:00"
    assert case.client.get("/calendar?start=2026-01-01&end=2026-12-31", headers=case.head).status_code == 422
    assert case.client.get("/calendar?start=2026-12-01&end=2026-12-31", headers=case.login()).status_code == 409  # 다른 사람


def test_home_calendar_add_change_remove(case):
    case.connect()
    sent = lambda: json.loads(case.google.paths("/events")[-1][2])  # noqa: E731
    body = {"title": " CJ ENM  2차 면접 ", "day": "2026-12-26", "at": "10:30", "minutes": 45, "memo": "명함"}
    assert case.client.post("/calendar", json=body, headers=case.head).json() == {"id": "event1"}
    assert sent() == {"summary": "CJ ENM 2차 면접", "description": "명함",
                      "start": {"dateTime": "2026-12-26T10:30:00+09:00", "timeZone": "Asia/Seoul"}, "end": {"dateTime": "2026-12-26T11:15:00+09:00", "timeZone": "Asia/Seoul"}}
    assert case.client.put("/calendar/event1", json={"title": "제출", "day": "2026-12-31"}, headers=case.head).status_code == 200
    assert case.google.paths("/events")[-1][0] == "PATCH"
    assert sent()["start"] == {"date": "2026-12-31", "dateTime": None} and sent()["end"] == {"date": "2027-01-01", "dateTime": None}
    assert case.client.delete("/calendar/event1", headers=case.head).json() == {"ok": True}
    assert case.google.paths("/events")[-1][:2] == ("DELETE", "/calendar/v3/calendars/primary/events/event1")
    assert case.client.delete("/calendar/a.b", headers=case.head).status_code == 422
    case.google.fail = "/events"
    failed = case.client.post("/calendar", json=body, headers=case.head)
    assert failed.status_code == 502 and "secret" not in failed.text
