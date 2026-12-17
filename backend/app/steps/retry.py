"""다라. 사건 2 재도전: 지난번 불합격·지원 철회한 회사에 새 공고가 오면 재도전 전략을 준비할지 정한다.

노션 12/17 ③ 판단 규칙
- 같은 회사의 지난 불합격·철회 기록이 없음 → 이 단계는 건너뛰고 보통 공고처럼 처리한다
- 지난 직무와 새 직무가 같은 유형(role_key) → SILENT
- 탈락·철회 사유가 비어 있음 → HOLD (사유를 적어 달라고 한다)
- 그 외 → 재도전 경로: 요건을 뽑아 근거를 찾고(extract → search), 팀장이 재도전 전략서를 쓴다(write)
모델 없이 규칙으로만 판단한다(같은 입력이면 늘 같은 결과).
"""
import re

from ..contracts import State, decide

ENDED = ("불합격", "지원 철회")  # 재도전으로 보는 지난 결과


def company(posting: str) -> str:
    """공고의 '- 회사: 쿠팡 (…)' 줄에서 회사 이름만 뽑는다."""
    found = re.search(r"^- 회사:\s*([^(\n]+)", posting, flags=re.M)
    return found.group(1).strip() if found else ""


def last_ended(state: State) -> dict | None:
    """같은 회사에서 불합격·철회로 끝난 지난 지원 중 가장 최근 것. 지금 공고에 낸 기록은 빼고 본다."""
    name = company(state["posting"])
    rows = [
        row for row in state.get("past_applications") or []
        if name and row.get("company") == name and row.get("result") in ENDED and row.get("job_id") != state["job_id"]
    ]
    return max(rows, key=lambda row: row.get("result_at") or row.get("applied_at") or "", default=None)


def retry(state: State) -> dict:
    past = last_ended(state)
    if past is None:
        return {}
    where = f"{past['company']} '{past['role']}' ({past['result']}, {past.get('stage') or '단계 기록 없음'})"
    if state.get("role_key") and past.get("role_key") == state["role_key"]:
        return decide("SILENT", 4, f"지난번 {where}과 같은 유형의 직무라 새로 준비할 것이 없습니다.", "RETRY_SAME_ROLE")
    if not str(past.get("reason") or "").strip():
        label = "탈락" if past["result"] == "불합격" else "철회"
        reason = f"지난번 {where}의 {label} 사유 기록이 없어 이번 직무와 비교할 수 없습니다. 사유를 적어 주세요."
        return {**decide("HOLD", 5, reason, "RETRY_REASON_MISSING"), "missing": [f"지난 지원 {label} 사유"]}
    return {"retry": past}
