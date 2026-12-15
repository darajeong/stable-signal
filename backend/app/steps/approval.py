"""담당 B. 사용자 승인을 기다리고, 승인 뒤에도 발송해도 되는지 다시 확인한다."""
from langgraph.runtime import Runtime
from langgraph.types import interrupt

from ..contracts import Deps, State


def approve(state: State) -> dict:
    draft = state["draft"]
    # 여기서 멈추고 상태를 저장한다. 서버가 다시 떠도 같은 자리에서 이어진다.
    approved = interrupt({key: draft[key] for key in ("recipient", "subject", "body")})
    return {} if approved else {"outcome": "rejected", "outcome_reason": "사용자가 거절했습니다."}


def recheck(state: State, runtime: Runtime[Deps]) -> dict:
    reason = runtime.context.invalid_reason(state["run_id"])
    return {"outcome": "invalid", "outcome_reason": reason} if reason else {}


def send(state: State, runtime: Runtime[Deps]) -> dict:
    runtime.context.send(state["run_id"], state["draft"])
    return {"outcome": "sent", "outcome_reason": "모의 발송함에 기록했습니다."}
