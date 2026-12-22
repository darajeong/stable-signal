"""슬랙 소식 알림(12/22): 팀 시연 키로 보낸 사건의 준비가 끝나면 도움 되는 소식 4가지만 1건씩 보낸다."""
import httpx
import pytest
from fastapi.testclient import TestClient

from app import notify
from app.config import Settings
from app.main import create_app

HOOK = "https://hooks.slack.com/services/T000/B000/test-only"
KEY = "team-demo-key"


def make_settings(tmp_path, **changes) -> Settings:
    values = {
        "database_url": f"sqlite:///{(tmp_path / 'test.db').as_posix()}", "model": "",
        "slack_enabled": True, "slack_webhook_url": HOOK, "demo_key": KEY,
    }
    return Settings(**(values | changes))


class Demo:
    """게스트 세션 하나로 사건을 보내고, 슬랙으로 보낸 글을 모은다."""

    def __init__(self, client: TestClient, error: str | None = None):
        self.client, self.sent = client, []
        self.headers = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        client.app.state.service.notifier = lambda settings, text: self.sent.append(text) or error

    def event(self, event_id: str = "JOB-003-v1", user_id: str = "U1", key: str | None = KEY) -> dict:
        headers = self.headers | ({"X-Demo-Key": key} if key is not None else {})
        run_id = self.client.post("/events", json={"user_id": user_id, "event_id": event_id}, headers=headers).json()["id"]
        return self.client.get(f"/runs/{run_id}", headers=self.headers).json()

    def status(self, job_id: str, status: str) -> None:
        body = {"user_id": "U1", "job_id": job_id, "status": status}
        assert self.client.post("/applications", json=body, headers=self.headers).status_code == 200

    def decide(self, run_id: str, approved: bool = True) -> dict:
        headers = self.headers | {"X-Demo-Key": KEY}
        return self.client.post(f"/runs/{run_id}/decision", json={"approved": approved}, headers=headers).json()

    def outbox(self) -> list[dict]:
        return self.client.get("/outbox", params={"user_id": "U1"}, headers=self.headers).json()


NEW_JOB = "이런 곳을 찾고 계셨죠? 데이원컴퍼니에서 새 공고가 나왔어요"


@pytest.fixture
def demo(tmp_path):
    with TestClient(create_app(make_settings(tmp_path))) as client:
        yield Demo(client)


def test_new_posting_is_told_once_when_ready(demo):
    run = demo.event()
    assert run["status"] == "승인 대기" and run["result"]["slack"] == "보냄"
    assert demo.sent == [NEW_JOB]
    demo.event()  # 같은 사건을 다시 보내도
    assert demo.sent == [NEW_JOB]


@pytest.mark.parametrize("approved,status", [(True, "발송됨"), (False, "거절")])
def test_decision_is_never_told(demo, approved, status):
    """12/22 팀 결정: '승인했어요' 알림은 보내지 않는다."""
    run = demo.event()
    assert demo.decide(run["id"], approved)["status"] == status
    assert demo.sent == [NEW_JOB] and len(demo.outbox()) == approved


@pytest.mark.parametrize("event_id,message", [
    ("U1-JOB-001-docpass", "서류 합격 축하해요! 면접 준비 자료를 만들었어요"),
    ("U1-JOB-001-eve", "내일 면접이에요! 예상 질문도 정리해 뒀어요"),
])
def test_interview_news(demo, event_id, message):
    demo.status("JOB-001", "서류 합격")
    run = demo.event(event_id)
    assert run["status"] == "승인 대기" and demo.sent == [message]
    demo.event(event_id)
    assert demo.sent == [message]


def test_deadline_news(demo):
    run = demo.event("U1-JOB-001-deadline")
    left = run["result"]["deadline_check"]["days_left"]
    assert demo.sent == [f"마감이 {left}일 남았어요. 빠진 서류를 확인해 보세요"]


def test_other_events_are_not_told(demo):
    """이미 본 공고의 새 버전, 숨은 강점, 공시, 지원서 저장은 승인 대기가 되어도 알리지 않는다."""
    demo.event("JOB-001-v1")
    before = list(demo.sent)
    for event_id in ("JOB-001-v4", "MARKET-001", "DIS-D-001", "U1-JOB-003-resume"):
        assert "slack" not in demo.event(event_id)["result"]
    assert demo.sent == before


@pytest.mark.parametrize("key", [None, "", "wrong-key"])
def test_guest_without_team_key_is_not_told(demo, key):
    run = demo.event(key=key)
    assert run["status"] == "승인 대기" and demo.sent == [] and "slack" not in run["result"]


def test_slack_failure_keeps_result(tmp_path):
    with TestClient(create_app(make_settings(tmp_path))) as client:
        demo = Demo(client, error="TIMEOUT")
        run = demo.event()
        assert run["status"] == "승인 대기" and run["result"]["slack"] == "보내지 못함(TIMEOUT)"
        assert len(demo.sent) == 1  # 다시 보내지 않는다
        assert demo.decide(run["id"])["status"] == "발송됨" and len(demo.outbox()) == 1


@pytest.mark.parametrize("changes", [
    {"slack_enabled": False},
    {"slack_webhook_url": ""},
    {"slack_webhook_url": "https://example.com/hook"},
    {"demo_key": ""},  # 서버에 시연 키가 없으면 누구에게도 보내지 않는다
])
def test_off_or_not_ready_sends_nothing(tmp_path, changes):
    with TestClient(create_app(make_settings(tmp_path, **changes))) as client:
        demo = Demo(client)
        assert demo.event()["status"] == "승인 대기"
        assert demo.sent == []


def test_send_slack_reason_hides_address(monkeypatch, tmp_path):
    settings = make_settings(tmp_path)
    calls = []

    def ok(url, json, timeout):
        calls.append((url, json, timeout))
        return httpx.Response(200)

    monkeypatch.setattr(httpx, "post", ok)
    assert notify.send_slack(settings, "안녕") is None
    assert calls == [(HOOK, {"text": "안녕"}, 3.0)]

    monkeypatch.setattr(httpx, "post", lambda url, json, timeout: httpx.Response(404))
    assert notify.send_slack(settings, "안녕") == "HTTP_404"

    def timeout(url, json, timeout):
        raise httpx.ReadTimeout(f"timed out: {url}")

    monkeypatch.setattr(httpx, "post", timeout)
    assert notify.send_slack(settings, "안녕") == "TIMEOUT"

    def refused(url, json, timeout):
        raise httpx.ConnectError(f"refused: {url}")

    monkeypatch.setattr(httpx, "post", refused)
    reason = notify.send_slack(settings, "안녕")
    assert reason == "ConnectError" and HOOK not in reason


def test_pasted_line_break_is_trimmed(tmp_path):
    """12/17: 대시보드에 웹훅 주소를 붙여넣으며 끝에 줄바꿈이 딸려 왔다. 앞뒤 공백은 지운다."""
    settings = make_settings(tmp_path, slack_webhook_url=f" {HOOK}\n", demo_key=f"{KEY}\r\n")
    assert settings.slack_webhook_url == HOOK and settings.demo_key == KEY
    with TestClient(create_app(settings)) as client:
        assert Demo(client).event()["result"]["slack"] == "보냄"


def test_notifier_crash_never_freezes_run(demo):
    """알림 쪽에서 예외가 나도 '처리 중'에 멈추지 않고 승인 대기 + 실패 이유로 끝난다."""
    def crash(settings, text):
        raise httpx.InvalidURL("Invalid non-printable ASCII character in URL")

    demo.client.app.state.service.notifier = crash
    run = demo.event()
    assert run["status"] == "승인 대기" and run["result"]["slack"] == "보내지 못함(InvalidURL)"
    assert HOOK not in str(run)


def test_send_slack_turns_broken_address_into_reason(monkeypatch, tmp_path):
    def broken(url, json, timeout):
        raise httpx.InvalidURL(f"bad url: {url}")

    monkeypatch.setattr(httpx, "post", broken)
    reason = notify.send_slack(make_settings(tmp_path), "안녕")
    assert reason == "InvalidURL" and HOOK not in reason


def test_message_never_has_private_text():
    result = {"draft": {"kind": "deadline_checklist", "recipient": "u1@example.com", "subject": "[마감] 제목", "body": "경력 내용"},
              "deadline_check": {"days_left": 0}}
    assert notify.build_message("DEADLINE_CHECK", result, "무신사", False) == "오늘이 마감이에요. 빠진 서류를 확인해 보세요"
    applied = {"draft": {"kind": "interview_questions"}}  # 이미 지원한 공고는 '찾고 계셨죠'가 아니다
    assert notify.build_message("NEW_POSTING", applied, "무신사", True) is None


@pytest.mark.parametrize("changes,key,expected", [
    ({}, KEY, {"key": True, "slack": "ready"}),
    ({}, "wrong-key", {"key": False, "slack": None}),
    ({}, None, {"key": False, "slack": None}),
    ({"demo_key": ""}, KEY, {"key": False, "slack": None}),
    ({"slack_enabled": False}, KEY, {"key": True, "slack": "off"}),
    ({"slack_webhook_url": "https://example.com/hook"}, KEY, {"key": True, "slack": "address"}),
])
def test_check_tells_why_without_sending(tmp_path, changes, key, expected):
    with TestClient(create_app(make_settings(tmp_path, **changes))) as client:
        demo = Demo(client)
        headers = demo.headers | ({"X-Demo-Key": key} if key else {})
        response = client.get("/slack/check", headers=headers)
        assert response.json() == expected and demo.sent == []
        assert client.get("/slack/check", headers={"X-Demo-Key": KEY}).status_code == 401
