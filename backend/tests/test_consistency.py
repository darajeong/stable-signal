"""사건 6 일관성 경보 (평가 시트 C01).

U1이 같은 프로젝트(P-04 장바구니 화면 개선 검증)를 JOB-001 지원서에는 원본대로 19.6%,
JOB-003 지원서에는 21.4%로 적었다. 어느 지원서를 저장하든 원본 P-04 3번 문단 기준으로
JOB-003 지원서를 고치는 수정안이 나와야 한다.
"""
import pytest

from app import data
from app.steps import consistency as step
from tests.conftest import play

CART = "장바구니 화면 개선 검증 (2025-05 ~ 2025-06): "


def test_numbers_ignore_dates():
    assert step.numbers(CART + "결제 비율을 18.2%에서 21.4%로, 3명이 2주 동안") == ["18.2%", "21.4%", "3명", "2주"]


@pytest.mark.parametrize("saved", ["JOB-003", "JOB-001"])
def test_c01_fixes_job003_from_source(saved):
    found = step.compare(saved, data.submissions("U1"), data.career("U1"))
    assert found["checked"] == 1
    [item] = found["items"]
    assert item["project"] == "장바구니 화면 개선 검증"
    assert item["fix_doc"] == "JOB-003"
    assert item["wrong"] == ["21.4%"] and item["right"] == ["19.6%"]
    assert "19.6%" in item["after"] and "21.4%" not in item["after"]
    assert [row["ref"] for row in item["source"]] == ["U1/P-04#3"]


def test_same_numbers_are_ok():
    docs = {"A": CART + "18.2%에서 19.6%로 높였다.", "B": CART + "결제 비율 18.2% → 19.6%"}
    assert step.compare("A", docs, data.career("U1")) == {"items": [], "checked": 1}


def test_source_missing_has_no_fix():
    docs = {"A": CART + "결제 비율을 23.0%로", "B": CART + "결제 비율을 24.1%로"}
    [item] = step.compare("A", docs, data.career("U1"))["items"]
    assert "fix_doc" not in item


def test_unrelated_paragraphs_are_skipped():
    docs = {"A": "자기소개: 숫자 10%를 좋아한다.", "B": "자기소개: 숫자 20%를 좋아한다."}
    assert step.compare("A", docs, data.career("U1")) == {"items": [], "checked": 0}


def test_silent_and_hold_decisions(monkeypatch):
    state = {"user_id": "U1", "job_id": "A"}
    monkeypatch.setattr(data, "submissions", lambda _: {"A": CART + "18.2%에서 19.6%", "B": CART + "18.2%에서 19.6%"})
    assert step.consistency(state)["decision"]["reason_code"] == "CONSISTENCY_OK"
    monkeypatch.setattr(data, "submissions", lambda _: {"A": CART + "23.0%", "B": CART + "24.1%"})
    held = step.consistency(state)
    assert held["decision"]["action"] == "HOLD"
    assert held["decision"]["reason_code"] == "CONSISTENCY_SOURCE_MISSING"
    assert held["missing"] and "draft" not in held


def test_event_waits_for_approval_and_sends_once(service):
    session = service.store.create_session()
    run = play(service, session, "U1", "U1-JOB-003-resume")
    assert run["status"] == "승인 대기"
    result = run["result"]
    assert result["event_type"] == "RESUME_SAVED"
    assert result["decision"]["action"] == "ACTION"
    assert result["decision"]["reason_code"] == "CONSISTENCY_CONFLICT"
    body = result["draft"]["body"]
    assert "21.4%" in body and "결제 비율을 18.2%에서 19.6%로" in body and "[U1/P-04#3]" in body
    assert result["evidence"]["장바구니 화면 개선 검증"][0]["ref"] == "U1/P-04#3"

    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    [sent] = service.store.outbox(session, "U1")
    assert sent["subject"].startswith("[일관성 경보] JOB-003")


def test_reject_sends_nothing(service):
    session = service.store.create_session()
    run = play(service, session, "U1", "U1-JOB-001-resume")
    assert service.decide(session, run["id"], False)["status"] == "거절"
    assert service.store.outbox(session, "U1") == []


def test_new_posting_does_not_cancel_fix(service):
    """공고 새 버전이 와도 지원서 수정안은 무효가 되지 않고, 공고 버전 기록도 건드리지 않는다."""
    session = service.store.create_session()
    run = play(service, session, "U1", "U1-JOB-001-resume")
    assert service.store.history(session, "U1", "JOB-001") == []
    play(service, session, "U1", "JOB-001-v1")
    play(service, session, "U1", "JOB-001-v2")
    assert service.store.run(run["id"])["status"] == "승인 대기"
    assert service.decide(session, run["id"], True)["status"] == "발송됨"


def test_resume_event_belongs_to_its_user(service):
    session = service.store.create_session()
    with pytest.raises(KeyError):
        service.start(session, "U2", "U1-JOB-003-resume")
