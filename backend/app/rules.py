"""ACTION 확정 전 서버 규칙. AI(Deep Agents)가 어떤 답을 내도 이 검사를 건너뛸 수 없다."""
from __future__ import annotations

from app.models import Draft


def check_draft(draft: Draft | None, retrieved_ids: set[str]) -> tuple[str, str | None, list[str]]:
    """(decision, reason_code, 문제 ID 목록). 통과하면 ("ACTION", None, [])."""
    if draft is None or not draft.changes:
        return "HOLD", "NO_CHANGES", []
    bad = sorted({eid for c in draft.changes for eid in c.evidence_ids if eid not in retrieved_ids})
    if bad:                                                    # 지어낸 출처, 또는 이번 실행에서 검색되지 않은 근거
        return "HOLD", "CITATION_INVALID", bad
    if any(not c.evidence_ids for c in draft.changes):         # 근거 없는 문장이 하나라도 있으면 보류
        return "HOLD", "CITATION_INVALID", [c.sentence_id for c in draft.changes if not c.evidence_ids]
    return "ACTION", None, []
