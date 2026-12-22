"""사건 8 면접 전날 (노션 12/18 ②).

면접 하루 전 11시에
- 면접이 잡혀 있고 브리핑이 없으면 ACTION: 1페이지 브리핑(기업 요약 + 예상 질문 5개와 내 경력 근거 + 오늘의 면접 운세) → 승인 대기
- 이미 브리핑이 있으면 SILENT
- 면접 시간이나 장소가 비어 있으면 HOLD
"""
import re

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.steps.eve import eve, fortune, missing_time_place
from tests.conftest import play


def passed(service, session: str, job_id: str) -> None:
    service.set_status(session, "U1", job_id, "서류 합격")


def test_briefing_waits_for_approval_and_sends_once(service):
    session = service.store.create_session()
    passed(service, session, "JOB-001")
    run = play(service, session, "U1", "U1-JOB-001-eve")
    assert run["status"] == "승인 대기"
    result = run["result"]
    assert result["event_type"] == "INTERVIEW_EVE"
    assert result["decision"]["action"] == "ACTION"
    assert result["decision"]["reason_code"] == "INTERVIEW_EVE_BRIEFING"
    draft = result["draft"]
    assert draft["kind"] == "interview_briefing" and draft["made_by"] == "template"
    assert draft["recipient"] == "u1@example.com"  # 브리핑은 본인에게
    body = draft["body"]
    assert "2026-12-23 14:00" in body and "화상 면접" in body and "## 기업 요약" in body and "무신사" in body
    questions = body.split("## 예상 질문 5개와 내 경력 근거", 1)[1].split("## 오늘의 면접 운세", 1)[0]
    assert len(re.findall(r"^\d+\. ", questions, flags=re.M)) == 5
    assert questions.count("내 경력 근거:") == 5
    assert "[U1/P-03#2]" in questions  # SQL 필수 요건의 경력 근거
    assert "신미(辛未)일" in body and "합격 여부를 점치는 내용이 아니에요" in body
    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    [sent] = service.store.outbox(session, "U1")
    assert sent["subject"].startswith("[면접 전날]") and "브리핑" in sent["subject"]


def test_second_time_is_silent(service):
    session = service.store.create_session()
    passed(service, session, "JOB-001")
    play(service, session, "U1", "U1-JOB-001-eve")
    again = play(service, session, "U1", "U1-JOB-001-eve")
    assert again["result"]["decision"]["reason_code"] == "INTERVIEW_BRIEFING_READY"
    assert again["status"] == "완료" and not again["result"].get("draft")


def test_rejected_briefing_can_be_made_again(service):
    """거절한 브리핑은 '이미 있음'으로 치지 않는다."""
    session = service.store.create_session()
    passed(service, session, "JOB-001")
    first = play(service, session, "U1", "U1-JOB-001-eve")
    service.decide(session, first["id"], False)
    again = play(service, session, "U1", "U1-JOB-001-eve")
    assert again["result"]["decision"]["reason_code"] == "INTERVIEW_EVE_BRIEFING"


def test_package_does_not_count_as_briefing(service):
    """사건 5의 면접 패키지가 있어도 전날 브리핑은 따로 만든다."""
    session = service.store.create_session()
    passed(service, session, "JOB-001")
    package = play(service, session, "U1", "U1-JOB-001-docpass")
    service.decide(session, package["id"], True)
    run = play(service, session, "U1", "U1-JOB-001-eve")
    assert run["result"]["decision"]["reason_code"] == "INTERVIEW_EVE_BRIEFING"


def test_missing_time_place_holds(service):
    session = service.store.create_session()
    passed(service, session, "JOB-003")
    run = play(service, session, "U1", "U1-JOB-003-eve")
    assert run["result"]["decision"]["action"] == "HOLD"
    assert run["result"]["decision"]["reason_code"] == "INTERVIEW_TIME_PLACE_MISSING"
    assert run["result"]["missing"] == ["면접 시간", "면접 장소"]
    assert service.store.outbox(session, "U1") == []


def test_not_passed_yet_is_silent(service):
    session = service.store.create_session()
    run = play(service, session, "U1", "U1-JOB-001-eve")  # 아직 '작성 중'이라 잡힌 면접이 없다
    assert run["result"]["decision"]["reason_code"] == "NO_ACTION_NEEDED"


@pytest.mark.parametrize("interview, missing", [
    ({"date": "2026-12-23 14:00", "place": "화상"}, []),
    ({"date": "2026-12-23", "place": "화상"}, ["면접 시간"]),  # 날짜만 있고 시각이 없음
    ({"date": "2026-12-23 14:00", "place": " "}, ["면접 장소"]),
    (None, ["면접 시간", "면접 장소"]),
])
def test_missing_fields(interview, missing):
    assert missing_time_place(interview) == missing


def test_eve_step_order():
    """이미 브리핑이 있으면 시간·장소가 비어 있어도 SILENT가 먼저다."""
    state = {"application_status": "서류 합격", "briefed": True, "interview": None, "posting": ""}
    assert eve(state)["decision"]["reason_code"] == "INTERVIEW_BRIEFING_READY"


def test_fortune_is_fixed_by_date():
    """운세는 면접 날 일진만 쓴다(개인정보 없음). 같은 날이면 늘 같다."""
    assert fortune("2026-12-23") == fortune("2026-12-23")
    assert fortune("2026-12-23")["ganzhi"] == "신미(辛未)" and fortune("2026-12-23")["element"] == "쇠"
    assert fortune("2026-12-24")["element"] == "물"


def test_api_lists_eve_events(settings):
    with TestClient(create_app(settings)) as client:
        headers = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        events = client.get("/state", params={"user_id": "U1"}, headers=headers).json()["events"]
        others = client.get("/state", params={"user_id": "U2"}, headers=headers).json()["events"]
    assert {e["event_id"] for e in events if e["event_type"] == "INTERVIEW_EVE"} == {"U1-JOB-001-eve", "U1-JOB-003-eve", "U1-JOB-010-eve"}
    assert not [e for e in others if e["event_type"] == "INTERVIEW_EVE"]  # 다른 사용자에게는 보이지 않는다
