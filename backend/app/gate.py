"""사전 판단(LLM 호출 0). 프런트엔드 engine.ts의 dedupe → stale_version → relevance → already_applied 순서를 그대로 옮겼다.

여기서 끝나는 사건은 AI를 부르지 않으므로 비용이 0이고, 결과가 매번 같다.
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field

from app.models import JobEvent, JobVersion, Persona

REASONS = {
    "MATERIAL_CHANGE": ("ACTION", "공고 요건이 바뀌어 경력기술서 수정안을 준비했어요."),
    "NEW_RELEVANT_POSTING": ("ACTION", "관심 직무의 새 공고라 경력기술서 수정안을 준비했어요."),
    "DUPLICATE_EVENT": ("SILENT", "이미 처리한 공고 버전이라 추가 작업이 없어요."),
    "STALE_VERSION": ("SILENT", "이미 더 최신 버전을 처리해서 이 옛 버전은 반영하지 않았어요."),
    "NOT_RELEVANT": ("SILENT", "희망 직무와 관련이 없어 조용히 종료했어요."),
    "ALREADY_APPLIED": ("SILENT", "이미 이 버전 이상의 공고에 지원을 마쳐 추가 작업이 없어요."),
    "MISSING_REQUIRED_INFO": ("HOLD", "공고에 핵심 정보(마감일·필수요건·제출 서류)가 빠져 있어 추측하지 않고 원문 확인을 요청해요."),
    "INSUFFICIENT_EVIDENCE": ("HOLD", "필수요건과 연결되는 경력 근거가 부족해 판단을 보류했어요."),
    "CITATION_INVALID": ("HOLD", "검색되지 않은 근거가 인용되어 수정안을 확정하지 않았어요."),
    "NO_CHANGES": ("HOLD", "근거를 붙인 수정 문장이 없어 수정안을 확정하지 않았어요."),
}


def content_hash(v: JobVersion) -> str:
    return hashlib.sha256(json.dumps(v.model_dump(), ensure_ascii=False, sort_keys=True).encode()).hexdigest()


@dataclass
class GateResult:
    path: str                      # "existing" | "deterministic" | "agent"
    reason_code: str | None = None
    existing_run_id: str | None = None
    invalidated: list[str] = field(default_factory=list)


def pre_gate(store, user_key: str, e: JobEvent, job: JobVersion, persona: Persona) -> GateResult:
    seen = store.seen_event(user_key, e.job_id, e.version)
    if seen:                                                   # S02: 같은 사건·버전 재수신 → 새 실행 없음
        return GateResult("existing", "DUPLICATE_EVENT", existing_run_id=seen["run_id"])
    if e.version < store.last_version(user_key, e.job_id):     # 늦게 도착한 옛 버전은 상태를 덮어쓰지 않는다
        return GateResult("deterministic", "STALE_VERSION")
    invalidated = []
    for a in store.pending_approvals(user_key, e.job_id):     # S03: 새 버전이 오면 이전 버전 승인 대기는 무효
        if a["version"] < e.version:
            store.update_approval(a["approval_id"], status="INVALIDATED", invalidated_by_version=e.version)
            invalidated.append(a["approval_id"])
    if not any(r in job.role or job.role in r for r in persona.desired_roles):
        return GateResult("deterministic", "NOT_RELEVANT", invalidated=invalidated)
    if persona.applied.get(e.job_id, 0) >= e.version:          # S05: 같은 공고라도 지원 이력이 있으면 침묵
        return GateResult("deterministic", "ALREADY_APPLIED", invalidated=invalidated)
    return GateResult("agent", invalidated=invalidated)
