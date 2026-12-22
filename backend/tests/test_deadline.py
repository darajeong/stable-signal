"""사건 7 마감 D-3 (노션 12/18 ② '7. 마감 D-3').

'오늘'은 사건이 도착한 시각(received_at)의 한국 날짜다.
D-0~D-3이고 작성 중이면 ACTION(남은 할 일 체크리스트), D-4 이상·마감 지남·이미 냄·지원 포기는 SILENT,
상시 채용은 HOLD다. 체크리스트는 승인 직전에 지원 상태와 마감을 다시 본다(형준 12/18 리뷰).
"""
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import update

from app import data
from app.steps.deadline import checklist_body, deadline, today, required_documents
from app.store import runs
from tests.conftest import prepare, play


def state(received_at: str, status: str = "작성 중", job: str = "JOB-001", version: int = 4, **extra) -> dict:
    return {"user_id": "U1", "job_id": job, "application_status": status, "posting": data.posting(job, version),
            "received_at": received_at, "documents": ["경력기술서"], "pending_drafts": []} | extra


def code(result: dict) -> tuple[str, str]:
    return result["decision"]["action"], result["decision"]["reason_code"]


# JOB-001 v4의 접수 마감은 2026-12-28
@pytest.mark.parametrize(("received_at", "expected"), [
    ("2026-12-28T09:00:00+09:00", ("ACTION", "DEADLINE_SOON")),  # D-0
    ("2026-12-25T09:00:00+09:00", ("ACTION", "DEADLINE_SOON")),  # D-3
    ("2026-12-24T23:59:00+09:00", ("SILENT", "DEADLINE_NOT_YET")),  # D-4
    ("2026-12-29T00:01:00+09:00", ("SILENT", "DEADLINE_PASSED")),  # 하루 지남
])
def test_d3_boundary(received_at, expected):
    assert code(deadline(state(received_at))) == expected


def test_optional_document_is_not_required():
    how = "## 지원 방법\n\n이력서, 경력기술서, 포트폴리오(선택)를 보내 주세요."
    assert required_documents(how) == ["경력기술서", "이력서"]
    assert required_documents(how.replace("(선택)", "")) == ["경력기술서", "이력서", "포트폴리오"]


def test_today_is_korean_date():
    assert str(today("2026-12-24T15:30:00Z")) == "2026-12-25"  # UTC 15:30 = 한국 다음 날 00:30 → D-3
    assert code(deadline(state("2026-12-24T15:30:00Z"))) == ("ACTION", "DEADLINE_SOON")
    assert code(deadline(state("2026-12-24T14:59:00Z"))) == ("SILENT", "DEADLINE_NOT_YET")
    assert str(today("2026-12-25T09:00:00")) == "2026-12-25"  # 시간대가 없으면 한국 시각


@pytest.mark.parametrize(("status", "expected"), [
    ("지원 완료", ("SILENT", "DEADLINE_SUBMITTED")),
    ("서류 합격", ("SILENT", "DEADLINE_SUBMITTED")),
    ("지원 포기", ("SILENT", "NO_ACTION_NEEDED")),
    ("미등록", ("SILENT", "NO_ACTION_NEEDED")),
])
def test_not_drafting_is_silent(status, expected):
    result = deadline(state("2026-12-25T09:00:00+09:00", status))
    assert code(result) == expected and result["decision"]["rule"] == 3


def test_rolling_deadline_holds():
    result = deadline(state("2026-12-25T09:00:00+09:00", job="JOB-003", version=1))
    assert code(result) == ("HOLD", "DEADLINE_UNCLEAR") and result["missing"] == ["접수 마감일"]


def test_reminded_is_duplicate():
    assert code(deadline(state("2026-12-25T09:00:00+09:00", reminded=True))) == ("SILENT", "SIGNAL_DUPLICATE")


def test_checklist_body():
    result = deadline(state("2026-12-26T09:00:00+09:00", documents=[], pending_drafts=["[수정안] 무신사 데이터 분석가"]))
    check = result["deadline_check"]
    assert check["days_left"] == 2 and check["deadline"] == "2026-12-28" and check["company"] == "무신사"
    body = checklist_body(check)
    assert body.startswith("# 마감 D-2: 무신사 데이터 분석가 채용")
    assert "- [ ] 경력기술서 (아직 없음)" in body
    assert "- [ ] [수정안] 무신사 데이터 분석가 (승인하거나 거절해 주세요)" in body
    assert "recruit@commerce.example.com" in body
    assert result["draft"]["kind"] == "deadline_checklist" and result["draft"]["subject"].startswith("[마감 D-2] 무신사")


def test_end_to_end_approve_then_duplicate(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [])
    run = play(service, session, "U1", "U1-JOB-001-deadline")
    assert run["status"] == "승인 대기"
    assert code(run["result"]) == ("ACTION", "DEADLINE_SOON")
    assert "- [x] 경력기술서" in run["result"]["draft"]["body"]
    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    [sent] = service.store.outbox(session, "U1")
    assert sent["subject"].startswith("[마감 D-3]")
    again = play(service, session, "U1", "U1-JOB-001-deadline")
    assert code(again["result"]) == ("SILENT", "SIGNAL_DUPLICATE")  # 같은 마감 사건은 다시 만들지 않는다


def test_other_events_end_without_approval(service):
    for user, event, expected in [("U2", "U2-JOB-001-deadline", "DEADLINE_SUBMITTED"),
                                  ("U3", "U3-JOB-001-deadline", "NO_ACTION_NEEDED"),
                                  ("U1", "U1-JOB-003-deadline", "DEADLINE_UNCLEAR"),
                                  ("U4", "U4-JOB-004-deadline", "DEADLINE_NOT_YET")]:
        job = data.events()[event]["job_id"]
        status = next(row["status"] for row in data.applications() if (row["user_id"], row["job_id"]) == (user, job))
        run = play(service, prepare(service, user, job, status, []), user, event)
        assert (run["status"], run["result"]["decision"]["reason_code"]) == ("완료", expected)


def test_submitted_before_approval_is_not_sent(service):
    """체크리스트를 승인하기 전에 지원서를 내면 보내지 않는다(store.invalid_reason)."""
    session = prepare(service, "U1", "JOB-001", "작성 중", [])
    run = play(service, session, "U1", "U1-JOB-001-deadline")
    service.store.set_application_status(session, "U1", "JOB-001", "지원 완료")  # 화면을 거치지 않고 바뀐 경우
    assert service.decide(session, run["id"], True)["status"] == "무효"
    assert service.store.outbox(session, "U1") == []


def waited(service, run: dict, **time) -> None:
    """승인 요청이 그만큼 전에 만들어진 것으로 바꾼다."""
    created = datetime.now(UTC) - timedelta(**time)
    with service.store.engine.begin() as db:
        db.execute(update(runs).where(runs.c.id == run["id"]).values(created_at=created.isoformat()))


# JOB-001의 접수 마감은 2026-12-28. v2는 12/15 10시, 사건 7은 12/25 9시(한국)에 도착한 것으로 재생한다
@pytest.mark.parametrize(("event", "over"), [("JOB-001-v2", {"days": 14}), ("U1-JOB-001-deadline", {"days": 4})])
def test_deadline_is_checked_again_before_sending(service, event, over):
    fresh = prepare(service, "U1", "JOB-001", "작성 중", [])
    run = play(service, fresh, "U1", event)
    assert service.decide(fresh, run["id"], True)["status"] == "발송됨"  # 예제는 언제 재생해도 바로 승인할 수 있다
    assert len(service.store.outbox(fresh, "U1")) == 1

    late = prepare(service, "U1", "JOB-001", "작성 중", [])
    run = play(service, late, "U1", event)
    waited(service, run, **over)
    done = service.decide(late, run["id"], True)
    assert (done["status"], done["result"]["outcome_reason"]) == ("무효", "접수 마감(2026-12-28)이 지났습니다.")
    assert service.store.outbox(late, "U1") == []


def test_deadline_day_is_still_open(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [])
    run = play(service, session, "U1", "U1-JOB-001-deadline")
    waited(service, run, days=3, hours=14)  # 12/28 23시
    assert service.store.invalid_reason(run["id"]) is None
    waited(service, run, days=3, hours=16)  # 12/29 1시
    assert service.store.invalid_reason(run["id"]) == "접수 마감(2026-12-28)이 지났습니다."


def test_interview_material_is_not_blocked_by_deadline(service):
    """이미 지원한 사람의 면접 준비 자료는 마감이 지나도 막지 않는다. 72시간 만료는 그대로다."""
    session = prepare(service, "U1", "JOB-001", "지원 완료", [])
    run = play(service, session, "U1", "JOB-001-v2")
    service.store.ttl = timedelta(days=30)
    waited(service, run, days=14)
    assert service.store.invalid_reason(run["id"]) is None
