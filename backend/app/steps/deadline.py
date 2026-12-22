"""다라. 사건 7 마감 D-3: 지원 건의 접수 마감이 3일 안이면 남은 할 일 체크리스트를 준비한다 (노션 12/18 ② '7. 마감 D-3').

판단 규칙
- 지원 포기·미등록 → SILENT (챙길 지원 건이 아님)
- 이미 냈음(지원 완료, 서류 합격) → SILENT DEADLINE_SUBMITTED
- 이 마감 알림을 이미 만들었음 → SILENT SIGNAL_DUPLICATE
- 공고에 마감일이 없거나 상시 채용 → HOLD DEADLINE_UNCLEAR (알림 날짜를 정할 수 없음)
- 마감이 지났음 → SILENT DEADLINE_PASSED, 아직 4일 넘게 남음 → SILENT DEADLINE_NOT_YET
- 마감 3일 안 + 작성 중 → ACTION DEADLINE_SOON: 남은 할 일 체크리스트(승인 대기)
  체크리스트 = 공고 '지원 방법'의 제출 서류 중 아직 없는 것 + 승인하지 않은 수정안 + 제출 방법

'오늘'은 실제 날짜가 아니라 사건이 도착한 날(received_at)을 한국 날짜로 센 것이다(D-0~D-3 알림, D-4부터 조용히). 그래서 /demo의 '마감 3일 전으로 시간 이동'처럼
사건을 마감 3일 전 날짜로 보내면 언제 재생해도 같은 결과가 나온다(사건 8 면접 전날과 같은 방식).
체크리스트는 모델 없이 규칙으로 쓴다(비용 0, 모델 없는 배포 서버에서도 같다).
"""
import re
from datetime import UTC, date, datetime, timedelta, timezone

from ..contracts import DOC_PASSED, SUBMITTED, UNREGISTERED, WITHDRAWN, Draft, State, decide
from .extract import read_facts

SOON_DAYS = 3
DOCUMENTS = ("경력기술서", "이력서", "자기소개서", "포트폴리오")
DONE = (SUBMITTED, DOC_PASSED)
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
KST = timezone(timedelta(hours=9))


def today(received_at: str, waited: timedelta = timedelta()) -> date:
    """사건이 도착한 시각의 한국 날짜. 시간대가 없으면 한국 시각으로 본다(UTC 15시 이후는 한국에선 다음 날)."""
    at = datetime.fromisoformat(received_at)
    return ((at.replace(tzinfo=KST) if at.tzinfo is None else at.astimezone(KST)) + waited).date()


def passed_reason(posting: str, received_at: str, created_at: str) -> str | None:
    """승인을 기다리는 동안 접수 마감이 지났으면 그 이유. 날짜가 없는 공고는 막지 않는다.

    오늘 = 사건이 도착한 시각 + 승인 요청이 생긴 뒤 실제로 기다린 시간(형준 12/22).
    그래서 예제는 언제 재생해도 바로 승인할 수 있고, 진짜로 오래 기다려 마감을 넘기면 막힌다.
    """
    due = deadline_date(posting)
    waited = datetime.now(UTC) - datetime.fromisoformat(created_at)
    return f"접수 마감({due})이 지났습니다." if due is not None and today(received_at, waited) > due else None


def deadline_date(posting: str) -> date | None:
    """공고의 '- 접수 마감:' 줄에서 날짜. 상시 채용이거나 날짜가 없으면 None."""
    facts = read_facts(posting)["deadline"]
    return date.fromisoformat(DATE.search(facts["value"]).group(0)) if facts["kind"] == "date" else None


def section(posting: str, name: str) -> str:
    found = re.search(rf"^## {name}\s*\n(.*?)(?=^## |\Z)", posting, flags=re.S | re.M)
    return found.group(1).strip() if found else ""


def required_documents(posting: str) -> list[str]:
    """'지원 방법'에 적힌 제출 서류. '포트폴리오(선택)'처럼 안 내도 되는 서류는 뺀다. 아무것도 없으면 경력기술서 하나로 본다."""
    how = section(posting, "지원 방법")
    return [doc for doc in DOCUMENTS if re.search(rf"{doc}(?!\s*\(선택)", how)] or ["경력기술서"]


def apply_to(posting: str) -> str:
    """제출 방법 한 줄 (지원 방법 절의 첫 문장)."""
    how = section(posting, "지원 방법")
    return how.splitlines()[0].strip() if how else "공고의 지원 방법을 확인"


def title(posting: str) -> str:
    found = re.search(r"^# (.+?)\s*$", posting, flags=re.M)
    return found.group(1) if found else ""


def company(posting: str) -> str:
    found = re.search(r"^- 회사:\s*([^(\n]+)", posting, flags=re.M)
    return found.group(1).strip() if found else ""


def deadline(state: State) -> dict:
    status, posting = state["application_status"], state["posting"]
    if status in (WITHDRAWN, UNREGISTERED):
        return decide("SILENT", 3, f"지원 상태가 '{status}'라 마감을 챙길 지원 건이 아닙니다.", "NO_ACTION_NEEDED")
    if status in DONE:
        return decide("SILENT", 3, f"이미 지원서를 냈습니다(지원 상태: {status}). 마감 알림이 필요 없습니다.", "DEADLINE_SUBMITTED")
    if state.get("reminded"):
        return decide("SILENT", 1, "이 지원 건의 마감 알림을 이미 만들었습니다.", "SIGNAL_DUPLICATE")
    due = deadline_date(posting)
    if due is None:
        value = read_facts(posting)["deadline"]["value"] or "적혀 있지 않음"
        reason = f"공고의 접수 마감이 '{value}'라 언제 알릴지 정할 수 없습니다. 채용 담당자에게 마감일을 확인해 주세요."
        return {**decide("HOLD", 5, reason, "DEADLINE_UNCLEAR"), "missing": ["접수 마감일"]}
    left = (due - today(state["received_at"])).days
    if left < 0:
        return decide("SILENT", 3, f"접수 마감({due})이 이미 지났습니다.", "DEADLINE_PASSED")
    if left > SOON_DAYS:
        return decide("SILENT", 3, f"접수 마감({due})까지 {left}일 남아 아직 알릴 때가 아닙니다(D-{SOON_DAYS}부터 알림).", "DEADLINE_NOT_YET")
    checklist = make_checklist(state, due, left)
    reason = f"접수 마감({due})까지 {left}일 남았고 아직 내지 않아 남은 할 일 체크리스트를 준비합니다."
    return {**decide("ACTION", 7, reason, "DEADLINE_SOON"), "deadline_check": checklist, "draft": checklist_draft(state, checklist)}


def make_checklist(state: State, due: date, left: int) -> dict:
    posting = state["posting"]
    have = set(state.get("documents") or [])
    documents = [{"name": doc, "ready": doc in have} for doc in required_documents(posting)]
    pending = state.get("pending_drafts") or []
    return {"company": company(posting), "title": title(posting), "deadline": due.isoformat(), "days_left": left,
            "documents": documents, "pending_drafts": pending, "apply_to": apply_to(posting)}


def checklist_body(checklist: dict) -> str:
    """남은 할 일 체크리스트 본문. 준비된 것은 [x], 남은 것은 [ ]."""
    lines = [f"# 마감 D-{checklist['days_left']}: {checklist['company']} {checklist['title']}".rstrip(), "",
             f"- 접수 마감: {checklist['deadline']} (D-{checklist['days_left']})", "", "## 제출 서류"]
    for doc in checklist["documents"]:
        lines.append(f"- [{'x' if doc['ready'] else ' '}] {doc['name']}" + ("" if doc["ready"] else " (아직 없음)"))
    lines += ["", "## 승인하지 않은 수정안"]
    if checklist["pending_drafts"]:
        lines += [f"- [ ] {item} (승인하거나 거절해 주세요)" for item in checklist["pending_drafts"]]
    else:
        lines.append("- [x] 없음")
    lines += ["", "## 제출 방법", f"- [ ] {checklist['apply_to']}"]
    return "\n".join(lines)


def checklist_draft(state: State, checklist: dict) -> Draft:
    return {
        "kind": "deadline_checklist", "made_by": "template", "recipient": f"{state['user_id'].lower()}@example.com",
        "subject": f"[마감 D-{checklist['days_left']}] {checklist['company']} {checklist['title']} 남은 할 일".replace("  ", " "),
        "body": checklist_body(checklist), "files": {},
    }
