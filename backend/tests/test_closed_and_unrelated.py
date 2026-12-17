"""규칙 8(희망 직무와 무관한 공고)과 규칙 9(접수가 끝난 공고). 둘 다 SILENT로 끝내고 이유를 남긴다."""
import pytest
from fastapi.testclient import TestClient

from app.contracts import UNREGISTERED
from app.main import create_app
from app.steps.compare import relevant
from app.steps.extract import closed_reason, read_facts
from tests.conftest import play

POSTING = """# 데이터 분석가 채용

- 접수 마감: {deadline}
{status}
## 필수 요건

- SQL 실무 경험
"""


def closed(deadline: str, received_at: str, status: str = "") -> str | None:
    text = POSTING.format(deadline=deadline, status=status)
    return closed_reason(text, read_facts(text), received_at)


@pytest.mark.parametrize(("deadline", "received_at", "status", "is_closed"), [
    ("2026-12-28", "2026-12-29T09:00:00+09:00", "", True),  # 마감 다음 날 도착
    ("2026-12-28", "2026-12-28T23:00:00+09:00", "", False),  # 마감 당일은 아직 접수 중
    ("2026-12-28 18:00", "2026-12-30T09:00:00+09:00", "", True),  # 시각이 붙어 있어도 날짜로 비교
    ("2026-12-28", "2026-12-20T09:00:00+09:00", "- 모집 상태: 조기 마감", True),  # 날짜 전이라도 마감 표시
    ("2026-12-28", "2026-12-20T09:00:00+09:00", "- 모집 상태: 접수 중", False),
    ("상시 채용", "2027-06-01T09:00:00+09:00", "", False),  # 상시 채용은 날짜로 끝나지 않는다
    ("", "2027-06-01T09:00:00+09:00", "", False),  # 마감 안내가 없으면 규칙 5(HOLD)가 맡는다
])
def test_closed_reason(deadline, received_at, status, is_closed):
    assert (closed(deadline, received_at, status) is not None) == is_closed


def test_relevant_ignores_spacing():
    assert relevant("CRM 데이터분석가 채용", ["데이터 분석"])
    assert not relevant("백엔드 개발자 채용", ["데이터 분석", "그로스 분석"])
    assert not relevant("데이터 분석가 채용", [])


def test_unrelated_unregistered_posting_is_silent(service):
    session = service.store.create_session()
    run = play(service, session, "U1", "JOB-009-v1")
    assert run["application_status"] == UNREGISTERED
    assert run["status"] == "완료"
    decision = run["result"]["decision"]
    assert (decision["action"], decision["rule"], decision["reason_code"]) == ("SILENT", 8, "NOT_RELEVANT")
    assert "백엔드 개발자" in decision["reason"]
    assert run["result"]["draft"] is None


def test_related_unregistered_posting_goes_on(service):
    """희망 직무와 관련 있으면 등록하지 않은 공고도 다음 단계로 간다. JOB-002는 마감 안내가 없어 HOLD."""
    session = service.store.create_session()
    run = play(service, session, "U2", "JOB-002-v1")
    assert run["application_status"] == UNREGISTERED
    assert (run["result"]["decision"]["rule"], run["result"]["decision"]["reason_code"]) == (5, "MISSING_REQUIRED_INFO")


def test_registered_posting_skips_preference(service):
    """관심 공고로 등록한 공고는 사용자가 이미 골랐으므로 희망 직무와 견주지 않는다(U1의 JOB-005 광고 매니저)."""
    session = service.store.create_session()
    run = play(service, session, "U1", "JOB-005-v1")
    assert run["result"]["decision"]["reason_code"] != "NOT_RELEVANT"


def test_unregistered_approval_is_not_blocked_by_status(service):
    """등록하지 않은 공고의 승인 요청이 '지원 상태가 바뀌었습니다'로 막히지 않는다."""
    session = service.store.create_session()
    run = service.store.create_run(
        session_id=session, user_id="U2", job_id="JOB-002", version=1, event_id="JOB-002-v1",
        application_status=UNREGISTERED,
    )
    assert service.store.invalid_reason(run["id"]) is None


def test_closed_posting_invalidates_pending_and_blocks_sending(settings):
    with TestClient(create_app(settings)) as client:
        me = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        v2 = client.post("/events", json={"user_id": "U1", "event_id": "JOB-001-v2"}, headers=me).json()["id"]
        assert client.get(f"/runs/{v2}", headers=me).json()["status"] == "승인 대기"

        v5 = client.post("/events", json={"user_id": "U1", "event_id": "JOB-001-v5"}, headers=me).json()["id"]
        decision = client.get(f"/runs/{v5}", headers=me).json()["result"]["decision"]
        assert (decision["action"], decision["rule"], decision["reason_code"]) == ("SILENT", 9, "POSTING_CLOSED")

        old = client.get(f"/runs/{v2}", headers=me).json()
        assert old["status"] == "무효"
        assert "접수가 끝났" in old["result"]["outcome_reason"]
        client.post(f"/runs/{v2}/decision", json={"approved": True}, headers=me)
        assert client.get("/outbox", params={"user_id": "U1"}, headers=me).json() == []


def test_state_lists_unregistered_postings(settings):
    with TestClient(create_app(settings)) as client:
        me = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        events = {row["event_id"] for row in client.get("/state", params={"user_id": "U1"}, headers=me).json()["events"]}
        assert {"JOB-009-v1", "JOB-001-v5", "U1-JOB-001-resume"} <= events
        others = {row["event_id"] for row in client.get("/state", params={"user_id": "U2"}, headers=me).json()["events"]}
        assert "JOB-009-v1" in others
        assert not any(event.endswith("-resume") for event in others)  # 다른 사람의 지원서 저장 사건은 보이지 않는다
