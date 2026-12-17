"""사건 3 숨은 강점 (노션 12/18 ② '3. 숨은 강점 (완전)').

최근 공고 5건(MARKET-001의 window) 중 3건이 필수 요건으로 'A/B 테스트'를 찾는다.
- U1: 그 경험(P-04 장바구니 화면 개선 검증)이 경력기술서 '주요 업무'에 없음 → ACTION, 맨 앞으로 올리는 수정안
- U2: 비슷한 경험(P-03 요금 안내 문구 실험 지원)은 있지만 성과 수치가 없음 → HOLD
- U3·U4: 그런 경험이 없음 → SILENT
- U1이 승인한 뒤 다시 보내면 이미 앞쪽 → SILENT
"""
import pytest
from fastapi.testclient import TestClient

from app import data
from app.main import create_app
from app.steps.market import analyze, move_first, same_project, trends, window_postings, work_items
from tests.conftest import play

WINDOW = data.events()["MARKET-001"]["window"]


def test_buried_strength_waits_for_approval_and_sends_once(service):
    session = service.store.create_session()
    run = play(service, session, "U1", "MARKET-001")
    assert run["status"] == "승인 대기"
    result = run["result"]
    assert result["event_type"] == "MARKET_TREND"
    assert result["decision"]["action"] == "ACTION"
    assert result["decision"]["reason_code"] == "MARKET_BURIED"
    market = result["market"]
    assert (market["skill"], market["hits"], market["total"]) == ("A/B 테스트", 3, 5)
    assert market["project"]["id"] == "P-04" and market["from"] is None
    assert market["after"][0] == "장바구니 화면 개선 검증" and market["after"][1:] == market["before"]
    body = result["draft"]["body"]
    assert "5건 중 3건" in body
    for ref in ("JOB-003/v1#10", "JOB-007/v1#9", "JOB-008/v1#9", "U1/P-04#3"):  # 공고 출처와 경력 근거
        assert f"[{ref}]" in body
    assert result["draft"]["recipient"] == "u1@example.com"

    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    [sent] = service.store.outbox(session, "U1")
    assert sent["subject"].startswith("[숨은 강점]")


def test_after_approval_it_is_already_in_front(service):
    """승인한 수정안은 반영된 것으로 보고, 다시 보내면 이미 앞쪽이라 SILENT."""
    session = service.store.create_session()
    first = play(service, session, "U1", "MARKET-001")
    service.decide(session, first["id"], True)
    again = play(service, session, "U1", "MARKET-001")
    assert again["status"] == "완료" and not again["result"].get("draft")
    assert again["result"]["decision"]["reason_code"] == "MARKET_ALREADY_FRONT"
    assert again["result"]["market"]["before"][0] == "장바구니 화면 개선 검증"


def test_pending_proposal_is_not_made_twice(service):
    session = service.store.create_session()
    play(service, session, "U1", "MARKET-001")
    again = play(service, session, "U1", "MARKET-001")
    assert again["result"]["decision"]["reason_code"] == "SIGNAL_DUPLICATE"
    assert [r["status"] for r in service.store.runs(session, "U1")].count("승인 대기") == 1


def test_rejected_proposal_can_be_made_again(service):
    session = service.store.create_session()
    first = play(service, session, "U1", "MARKET-001")
    service.decide(session, first["id"], False)
    again = play(service, session, "U1", "MARKET-001")
    assert again["result"]["decision"]["reason_code"] == "MARKET_BURIED"
    assert service.store.outbox(session, "U1") == []


def test_project_without_numbers_holds(service):
    session = service.store.create_session()
    run = play(service, session, "U2", "MARKET-001")
    assert run["result"]["decision"]["action"] == "HOLD"
    assert run["result"]["decision"]["reason_code"] == "MARKET_PROOF_MISSING"
    assert run["result"]["missing"] == ["요금 안내 문구 실험 지원: 성과 수치"]
    assert service.store.outbox(session, "U2") == []


@pytest.mark.parametrize("user_id", ["U3", "U4"])
def test_no_such_experience_is_silent(service, user_id):
    session = service.store.create_session()
    run = play(service, session, user_id, "MARKET-001")
    assert run["result"]["decision"]["reason_code"] == "MARKET_NOT_IN_CAREER"
    assert run["status"] == "완료"


def test_market_proposal_survives_posting_changes(service):
    """숨은 강점 수정안은 공고 수정안이 아니라서 JOB-001 새 버전이나 지원 상태 변경으로 무효가 되지 않는다."""
    session = service.store.create_session()
    run = play(service, session, "U1", "MARKET-001")
    play(service, session, "U1", "JOB-001-v2")
    service.set_status(session, "U1", "JOB-001", "지원 완료")
    assert service.store.run(run["id"])["status"] == "승인 대기"
    assert service.decide(session, run["id"], True)["status"] == "발송됨"


def test_trend_counts_only_required_items():
    found = trends(window_postings(WINDOW))
    assert [(t["skill"], t["hits"]) for t in found] == [("A/B 테스트", 3)]  # SQL 2건, Python 1건은 기준(3건) 미만
    assert {q["company"] for q in found[0]["quotes"]} == {"데이원컴퍼니", "토스", "배달의민족"}


def test_no_trend_is_silent():
    postings = window_postings(["JOB-001-v4", "JOB-004-v1"])
    assert analyze(postings, data.resume("U1"), data.projects("U1"))["code"] == "MARKET_NO_TREND"


def test_front_project_is_already_front():
    """P-04가 이미 2번째에 있으면 앞쪽이다."""
    resume = data.resume("U1").replace("- 고객 이탈 분석 리포트 작성", "- 장바구니 화면 개선 검증")
    assert analyze(window_postings(WINDOW), resume, data.projects("U1"))["code"] == "MARKET_ALREADY_FRONT"


def test_third_place_counts_as_buried():
    resume = data.resume("U1").replace("- 매출 현황 화면 제작", "- 장바구니 화면 개선 검증")
    found = analyze(window_postings(WINDOW), resume, data.projects("U1"))
    assert found["code"] == "MARKET_BURIED" and found["from"] == 3


@pytest.mark.parametrize(("item", "title", "same"), [
    ("고객 이탈 분석 리포트 작성", "고객 이탈 분석", True),
    ("상품 후기 분류 기준 정리", "상품 후기 주제 분류", True),
    ("운영 지표 화면 관리", "운영 지표 화면 개편", True),
    ("운영 지표 화면 관리", "지표 기준 문서 정리", False),
    ("월간 매출 보고 자동화", "매출 현황 화면 제작", False),
])
def test_same_project(item, title, same):
    assert same_project(item, title) is same


def test_move_first_keeps_other_items():
    items = work_items(data.resume("U1"))
    assert move_first(items, "매출 현황 화면 제작") == [items[2], items[0], items[1], items[3]]
    assert move_first(items, "새 프로젝트") == ["새 프로젝트", *items]


def test_api_lists_market_event_for_every_user():
    with TestClient(create_app()) as client:
        session = client.post("/sessions").json()["session_id"]
        auth = {"Authorization": f"Bearer {session}"}
        for user_id in ("U1", "U2", "U3", "U4"):
            events = client.get("/state", params={"user_id": user_id}, headers=auth).json()["events"]
            [market] = [e for e in events if e["event_id"] == "MARKET-001"]
            assert market["event_type"] == "MARKET_TREND"
