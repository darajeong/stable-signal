"""슬랙 소식 알림(12/22): 팀 시연 키로 보낸 사건의 준비가 끝나면 도움 되는 소식만 두 줄로 1건씩 보낸다."""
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


NEW_JOB = "다라 님, 이런 곳을 찾고 계셨죠?\n데이원컴퍼니에서 그로스 분석가를 모집해요. 맞춤 수정안도 준비했으니 확인해 보세요!"
READY = "데이원컴퍼니 지원서가 완성됐어요\n승인한 내용으로 제출하면 돼요. 응원할게요!"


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


def test_approving_the_resume_tells_ready_once(demo):
    run = demo.event()
    done = demo.decide(run["id"])
    assert done["status"] == "발송됨" and done["result"]["slack_approved"] == "보냄"
    demo.decide(run["id"])  # 두 번 눌러도
    assert demo.sent == [NEW_JOB, READY] and len(demo.outbox()) == 1


def test_reject_is_not_told(demo):
    run = demo.event()
    assert demo.decide(run["id"], approved=False)["status"] == "거절"
    assert demo.sent == [NEW_JOB] and demo.outbox() == []


def test_approval_without_key_is_not_told(demo):
    run = demo.event()
    demo.client.post(f"/runs/{run['id']}/decision", json={"approved": True}, headers=demo.headers)
    assert demo.sent == [NEW_JOB]


def test_demo_order_sends_all_six(demo):
    """발표 순서: 신규 예제 → 승인 → 사건 7 → 사건 5 → 사건 8 → 사건 2"""
    demo.decide(demo.event("JOB-001-v1")["id"])
    demo.decide(demo.event("U1-JOB-001-deadline")["id"])  # 다른 결과물의 승인은 알리지 않는다
    demo.status("JOB-001", "서류 합격")
    for event_id in ("U1-JOB-001-docpass", "U1-JOB-001-eve", "JOB-005-v1"):
        assert demo.event(event_id)["result"]["slack"] == "보냄"
    assert demo.sent == [
        "다라 님, 이런 곳을 찾고 계셨죠?\n무신사에서 데이터 분석가를 모집해요. 맞춤 수정안도 준비했으니 확인해 보세요!",
        "무신사 지원서가 완성됐어요\n승인한 내용으로 제출하면 돼요. 응원할게요!",
        "무신사 지원 마감이 3일 남았어요\n빠진 서류가 없는지 함께 확인해 볼까요?",
        "무신사 서류 합격을 축하해요!\n면접 준비 자료도 미리 만들어 뒀어요.",
        "내일은 무신사 면접이 있어요!\n예상 질문도 정리해 뒀어요. 응원할게요!",
        "쿠팡에서 새로운 채용 공고가 나왔어요\n지난 경험을 살린 재도전 전략을 준비했어요.",
    ]


def test_changed_posting_tells_what_changed(demo):
    """조건이 바뀌면 달라진 점을, 승인하면 새 조건에 맞게 고쳤다고 알린다. 문장만 바뀐 버전은 조용하다."""
    demo.event("JOB-010-v1")
    demo.sent.clear()
    run = demo.event("JOB-010-v2")
    assert run["result"]["slack"] == "보냄"
    demo.event("JOB-010-v2")  # 다시 보내도 한 번만
    demo.decide(run["id"])
    assert demo.event("JOB-010-v3")["status"] == "완료"
    assert demo.sent == [
        "LG전자 공고 조건이 바뀌었어요\nSQL 실무 경험이 필수가 되고, 마감이 12월 28일로 바뀌었어요. 수정안도 새로 준비했으니 확인해 보세요!",
        "LG전자 지원서를 새 조건에 맞게 고쳤어요\n승인한 내용으로 제출하면 돼요. 응원할게요!",
    ]


def test_changed_posting_alone_still_tells_the_change(demo):
    """새 공고를 건너뛰고 조건 변경만 보내도, 이미 지원서를 쓰던 공고라 앞 버전 원문과 비교해 조건 변경으로 알린다."""
    demo.decide(demo.event("JOB-010-v2")["id"])
    assert demo.sent == [
        "LG전자 공고 조건이 바뀌었어요\nSQL 실무 경험이 필수가 되고, 마감이 12월 28일로 바뀌었어요. 수정안도 새로 준비했으니 확인해 보세요!",
        "LG전자 지원서를 새 조건에 맞게 고쳤어요\n승인한 내용으로 제출하면 돼요. 응원할게요!",
    ]


def test_new_version_of_an_unregistered_posting_is_new(demo):
    """관심 공고로 등록하지 않았으면 처음 보는 공고라 비교하지 않는다."""
    run = {"version": 2, "application_status": "미등록", "job_id": "JOB-010"}
    assert demo.client.app.state.service._changes(run, {"facts": {}, "history": [], "version": 2}, []) == []


@pytest.mark.parametrize("changes, expected", [
    ([("우대 → 필수", "SQL 실무 경험")], "SQL 실무 경험이 필수가 됐어요."),
    ([("필수 추가", "Python")], "Python 항목이 필수가 됐어요."),
    ([("필수 추가", "영어 회화"), ("필수 추가", "SQL")], "필수 요건이 달라졌어요."),
    ([("필수 삭제", None), ("마감 바뀜", "2027-01-05")], "필수 요건이 달라지고, 마감이 1월 5일로 바뀌었어요."),
    ([("마감 바뀜", "채용 시 마감")], "마감 안내가 바뀌었어요."),
    ([("우대 추가", "대시보드 구축 경험")], "우대 요건이 달라졌어요."),
])
def test_changed_sentence(changes, expected):
    assert notify.changed([{"kind": kind, "after": after} for kind, after in changes]) == expected


def test_other_events_are_not_told(demo):
    """숨은 강점, 공시, 지원서 저장은 승인 대기가 되어도 알리지 않는다."""
    demo.event("JOB-001-v1")
    before = list(demo.sent)
    for event_id in ("MARKET-001", "DIS-D-001", "U1-JOB-003-resume"):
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
    draft = {"kind": "deadline_checklist", "recipient": "u1@example.com", "subject": "[마감] 제목", "body": "경력 내용"}
    message = notify.ready_message("DEADLINE_CHECK", {"draft": draft, "deadline_check": {"days_left": 0}}, "U1", "무신사", "데이터 분석가 채용", False)
    assert message == "오늘은 무신사 지원 마감일이에요\n빠진 서류가 없는지 함께 확인해 볼까요?"
    applied = {"draft": {"kind": "interview_questions"}}  # 이미 지원한 공고는 '찾고 계셨죠'가 아니다
    assert notify.ready_message("NEW_POSTING", applied, "U1", "무신사", "데이터 분석가 채용", True) is None
    new = {"draft": {"kind": "resume_revision"}}  # 로그인한 사람은 이름 없이
    assert notify.ready_message("NEW_POSTING", new, "account-id", "토스", "프로덕트 데이터 분석가 채용", True).startswith("이런 곳을 찾고")


@pytest.mark.parametrize("title,line", [
    ("데이터 분석가 채용", "데이터 분석가를 모집해요."),
    ("쿠팡이츠 광고 브랜드/어카운트 매니저 채용 (경력)", "쿠팡이츠 광고 브랜드/어카운트 매니저를 모집해요."),
    ("영업팀장 채용", "영업팀장을 모집해요."),
    ("광고주 컨설팅 AM (광고사업부) 채용", "광고주 컨설팅 AM (광고사업부) 채용 공고가 나왔어요."),
])
def test_hiring_line_reads_naturally(title, line):
    assert notify.hiring(title) == line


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
