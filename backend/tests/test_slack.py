"""슬랙 시연 알림(노션 9. 알림 정책): 팀 시연 키로 승인해 모의 발송함에 새로 기록될 때만 1건 보낸다."""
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
    """게스트 세션 하나로 승인 대기를 만들고, 슬랙으로 보낸 글을 모은다."""

    def __init__(self, client: TestClient, error: str | None = None):
        self.client, self.sent = client, []
        self.headers = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        client.app.state.service.notifier = lambda settings, text: self.sent.append(text) or error

    def pending(self) -> str:
        run_id = self.client.post("/events", json={"user_id": "U1", "event_id": "JOB-003-v1"}, headers=self.headers).json()["id"]
        assert self.client.get(f"/runs/{run_id}", headers=self.headers).json()["status"] == "승인 대기"
        return run_id

    def decide(self, run_id: str, approved: bool = True, key: str | None = KEY) -> dict:
        headers = self.headers | ({"X-Demo-Key": key} if key is not None else {})
        return self.client.post(f"/runs/{run_id}/decision", json={"approved": approved}, headers=headers).json()

    def outbox(self) -> list[dict]:
        return self.client.get("/outbox", params={"user_id": "U1"}, headers=self.headers).json()


def test_demo_key_approval_sends_once(tmp_path):
    with TestClient(create_app(make_settings(tmp_path))) as client:
        demo = Demo(client)
        run_id = demo.pending()
        run = demo.decide(run_id)
        assert run["status"] == "발송됨"
        assert run["result"]["slack"] == "보냄"
        assert demo.decide(run_id)["status"] == "발송됨"  # 두 번 눌러도
        assert len(demo.sent) == 1 and len(demo.outbox()) == 1

        message = demo.sent[0]
        assert "JOB-003" in message and run_id in message
        mail = demo.outbox()[0]
        for private in (mail["recipient"], mail["subject"], mail["body"]):
            assert private not in message  # 받는 사람, 메일 제목·본문은 넣지 않는다
        assert HOOK not in str(client.get(f"/runs/{run_id}", headers=demo.headers).json())


@pytest.mark.parametrize("key", [None, "", "wrong-key"])
def test_guest_without_team_key_gets_outbox_only(tmp_path, key):
    with TestClient(create_app(make_settings(tmp_path))) as client:
        demo = Demo(client)
        run = demo.decide(demo.pending(), key=key)
        assert run["status"] == "발송됨" and len(demo.outbox()) == 1
        assert demo.sent == [] and "slack" not in run["result"]


def test_reject_sends_nothing(tmp_path):
    with TestClient(create_app(make_settings(tmp_path))) as client:
        demo = Demo(client)
        assert demo.decide(demo.pending(), approved=False)["status"] == "거절"
        assert demo.sent == [] and demo.outbox() == []


def test_slack_failure_keeps_approval(tmp_path):
    with TestClient(create_app(make_settings(tmp_path))) as client:
        demo = Demo(client, error="TIMEOUT")
        run = demo.decide(demo.pending())
        assert run["status"] == "발송됨" and len(demo.outbox()) == 1
        assert run["result"]["slack"] == "보내지 못함(TIMEOUT)"
        assert len(demo.sent) == 1  # 다시 보내지 않는다


@pytest.mark.parametrize("changes", [
    {"slack_enabled": False},
    {"slack_webhook_url": ""},
    {"slack_webhook_url": "https://example.com/hook"},
    {"demo_key": ""},  # 서버에 시연 키가 없으면 누구에게도 보내지 않는다
])
def test_off_or_not_ready_sends_nothing(tmp_path, changes):
    with TestClient(create_app(make_settings(tmp_path, **changes))) as client:
        demo = Demo(client)
        assert demo.decide(demo.pending())["status"] == "발송됨"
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
    """12/17: 대시보드에 웹훅 주소를 붙여넣으며 끝에 줄바꿈이 딸려 와 승인이 멈췄다. 앞뒤 공백은 지운다."""
    settings = make_settings(tmp_path, slack_webhook_url=f" {HOOK}\n", demo_key=f"{KEY}\r\n")
    assert settings.slack_webhook_url == HOOK and settings.demo_key == KEY
    with TestClient(create_app(settings)) as client:
        demo = Demo(client)
        run = demo.decide(demo.pending())
        assert run["status"] == "발송됨" and run["result"]["slack"] == "보냄"


def test_notifier_crash_never_freezes_approval(tmp_path):
    """알림 쪽에서 예외가 나도 '승인 처리 중'에 멈추지 않고 발송됨 + 실패 이유로 끝난다."""
    with TestClient(create_app(make_settings(tmp_path))) as client:
        demo = Demo(client)

        def crash(settings, text):
            raise httpx.InvalidURL("Invalid non-printable ASCII character in URL")

        client.app.state.service.notifier = crash
        run_id = demo.pending()
        run = demo.decide(run_id)
        assert run["status"] == "발송됨" and run["result"]["slack"] == "보내지 못함(InvalidURL)"
        assert client.get(f"/runs/{run_id}", headers=demo.headers).json()["status"] == "발송됨"
        assert len(demo.outbox()) == 1


def test_send_slack_turns_broken_address_into_reason(monkeypatch, tmp_path):
    def broken(url, json, timeout):
        raise httpx.InvalidURL(f"bad url: {url}")

    monkeypatch.setattr(httpx, "post", broken)
    reason = notify.send_slack(make_settings(tmp_path), "안녕")
    assert reason == "InvalidURL" and HOOK not in reason


def test_message_names_the_result_kind_only():
    run = {"id": "r1", "job_id": "JOB-001", "version": 1, "result": {"draft": {"kind": "interview_briefing", "subject": "[면접 전날] 브리핑", "body": "예상 질문"}}}
    message = notify.build_message(run)
    assert "면접 전날 브리핑을 승인했어요" in message and "r1" in message
    assert "[면접 전날] 브리핑" not in message and "예상 질문" not in message  # 제목·본문은 넣지 않는다
    assert "승인 요청을 승인했어요" in notify.build_message({**run, "result": {}})  # 결과물을 모르면 예전 문구
