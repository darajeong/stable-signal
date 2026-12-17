"""사건 5 서류 합격 (노션 12/18 ①).

지원 상태가 '서류 합격'으로 바뀌면
- 면접 일정·형식이 있으면 ACTION: 면접 패키지(기업 요약 + 예상 질문 10개 + 역질문 3개) → 승인 대기
- 이미 면접 패키지가 있으면 SILENT
- 면접 일정·형식이 비어 있으면 HOLD
"""
import re

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.steps.stage import missing_interview_info, stage
from tests.conftest import play


def passed(service, session: str, job_id: str) -> None:
    service.set_status(session, "U1", job_id, "서류 합격")


def test_package_waits_for_approval_and_sends_once(service):
    session = service.store.create_session()
    passed(service, session, "JOB-001")
    run = play(service, session, "U1", "U1-JOB-001-docpass")
    assert run["status"] == "승인 대기"
    result = run["result"]
    assert result["event_type"] == "STAGE_CHANGED"
    assert result["decision"]["action"] == "ACTION"
    assert result["decision"]["reason_code"] == "STAGE_DOC_PASSED"
    draft = result["draft"]
    assert draft["kind"] == "interview_package"
    assert draft["recipient"] == "u1@example.com"  # 면접 준비 자료는 본인에게
    body = draft["body"]
    assert "2026-12-23 14:00" in body and "기업·직무 요약" in body
    questions = body.split("## 예상 질문 10개", 1)[1].split("## 역질문 3개", 1)[0]
    assert len(re.findall(r"^\d+\. ", questions, flags=re.M)) == 10
    assert len(re.findall(r"^\d+\. ", body.split("## 역질문 3개", 1)[1], flags=re.M)) == 3
    assert "[U1/P-03#2]" in body  # SQL 필수 요건의 경력 근거

    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    [sent] = service.store.outbox(session, "U1")
    assert sent["subject"].startswith("[면접 준비]") and "면접 패키지" in sent["subject"]


def test_second_time_is_silent(service):
    session = service.store.create_session()
    passed(service, session, "JOB-001")
    play(service, session, "U1", "U1-JOB-001-docpass")
    again = play(service, session, "U1", "U1-JOB-001-docpass")
    assert again["result"]["decision"]["reason_code"] == "INTERVIEW_PACKAGE_READY"
    assert again["status"] == "완료" and not again["result"].get("draft")


def test_rejected_package_can_be_made_again(service):
    """거절한 패키지는 '이미 있음'으로 치지 않는다."""
    session = service.store.create_session()
    passed(service, session, "JOB-001")
    first = play(service, session, "U1", "U1-JOB-001-docpass")
    service.decide(session, first["id"], False)
    again = play(service, session, "U1", "U1-JOB-001-docpass")
    assert again["result"]["decision"]["reason_code"] == "STAGE_DOC_PASSED"


def test_missing_interview_info_holds(service):
    session = service.store.create_session()
    passed(service, session, "JOB-003")
    run = play(service, session, "U1", "U1-JOB-003-docpass")
    assert run["result"]["decision"]["action"] == "HOLD"
    assert run["result"]["decision"]["reason_code"] == "INTERVIEW_INFO_MISSING"
    assert run["result"]["missing"] == ["면접 일정", "면접 형식"]
    assert service.store.outbox(session, "U1") == []


def test_not_passed_yet_is_silent(service):
    session = service.store.create_session()
    run = play(service, session, "U1", "U1-JOB-001-docpass")  # 아직 '작성 중'
    assert run["result"]["decision"]["reason_code"] == "NO_ACTION_NEEDED"


def test_doc_passed_cancels_pending_resume_fix(service):
    """서류 합격으로 바뀌면 작성 중에 만든 경력기술서 수정안 승인 요청은 무효가 된다(이미 냈으므로)."""
    session = service.store.create_session()
    posting = play(service, session, "U1", "JOB-001-v2")
    assert posting["status"] == "승인 대기"
    passed(service, session, "JOB-001")
    assert service.store.run(posting["id"])["status"] == "무효"


@pytest.mark.parametrize("interview, missing", [
    ({"date": "2026-12-23 14:00", "format": "화상"}, []),
    ({"date": "", "format": "화상"}, ["면접 일정"]),
    (None, ["면접 일정", "면접 형식"]),
])
def test_missing_fields(interview, missing):
    assert missing_interview_info(interview) == missing


def test_stage_step_order():
    """이미 패키지가 있으면 면접 정보가 비어 있어도 SILENT가 먼저다."""
    state = {"application_status": "서류 합격", "prepared": True, "interview": None, "posting": ""}
    assert stage(state)["decision"]["reason_code"] == "INTERVIEW_PACKAGE_READY"


def test_api_accepts_doc_passed_status(settings):
    with TestClient(create_app(settings)) as client:
        headers = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        body = {"user_id": "U1", "job_id": "JOB-001", "status": "서류 합격"}
        assert client.post("/applications", json=body, headers=headers).status_code == 200
        events = client.get("/state", params={"user_id": "U1"}, headers=headers).json()["events"]
    [event] = [e for e in events if e["event_id"] == "U1-JOB-001-docpass"]
    assert event["event_type"] == "STAGE_CHANGED" and event["to"] == "서류 합격"
