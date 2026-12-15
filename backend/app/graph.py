"""LangGraph 판단 그래프. 정해진 순서·분기·멈춤(승인)·재개는 여기서 결정하고, 글쓰기만 Deep Agents에 맡긴다.

흐름
1. gate: 같은 사건 재수신 → 기존 실행 반환하고 끝(S02) / 옛 버전·무관·지원 완료 → SILENT(S03·S05)
2. check_job: 공고에 필수 제출 서류 정보가 없으면 → HOLD
3. check_evidence: 필수요건별 경력 근거 검색, 부족하면 범위를 넓혀 최대 N회 재검색 후 → HOLD(S04)
4. draft: Deep Agents가 수정안 작성(live) / 같은 도구로 대본 실행(offline)
5. rules: 인용 검증 실패 → HOLD(S07) / 통과 → 승인 요청 생성
6. await_approval: interrupt로 멈춤 → 승인·거절 API가 재개(S01)
7. deliver: 승인일 때만 모의 발송함에 한 번 기록(S06) → finalize
"""
from __future__ import annotations

import hashlib
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt

from app import agent as agent_mod
from app import notify
from app.gate import REASONS, content_hash, pre_gate
from app.models import Draft, JobEvent, JobVersion, Persona
from app.rules import check_draft
from app.store import expires_at, new_id, now


class RunState(TypedDict, total=False):
    run_id: str
    user_key: str
    event: dict
    path: str
    decision: str
    reason_code: str
    existing_run_id: str
    prev_version: int
    invalidated: list[str]
    evidence_retries: int
    coverage: dict
    draft: dict
    files: dict
    todos: list
    retrieved_ids: list[str]
    bad_citations: list[str]
    approval_id: str
    approval_result: dict
    missing: list[str]
    outbox_created: bool
    slack: dict


class Deps:
    """그래프 노드가 쓰는 외부 의존성. 테스트는 여기에 메모리 저장소·오프라인 작성기를 넣는다."""

    def __init__(self, store, retriever, seed, settings, model=None) -> None:
        self.store, self.retriever, self.seed, self.s, self.model = store, retriever, seed, settings, model

    def job(self, job_id: str, version: int, payload: dict | None) -> JobVersion | None:
        if payload:
            return JobVersion(**payload)
        return self.seed.job(job_id, version)

    def persona(self, user_key: str) -> Persona:
        return self.seed.persona(user_key.split(":", 1)[1])


def build_graph(deps: Deps, checkpointer):
    st, s = deps.store, deps.s

    def _ctx(state: RunState) -> tuple[JobEvent, JobVersion, Persona]:
        e = JobEvent(**state["event"])
        return e, deps.job(e.job_id, e.version, state["event"].get("payload")), deps.persona(state["user_key"])

    def gate(state: RunState) -> RunState:
        e, job, persona = _ctx(state)
        g = pre_gate(st, state["user_key"], e, job, persona) if job else None
        if g and g.path == "existing":                              # 같은 사건 재수신: 실행 기록을 새로 만들지 않는다(S02)
            return {"path": g.path, "reason_code": g.reason_code, "existing_run_id": g.existing_run_id}
        st.create_run({"run_id": state["run_id"], "user_key": state["user_key"], "created_at": now(),
                       "job_id": e.job_id, "version": e.version, "event_id": e.event_id, "status": "RUNNING",
                       "mode": s.mode, "invalidated": g.invalidated if g else []})
        if job is None:
            return {"path": "deterministic", "reason_code": "NOT_RELEVANT", "invalidated": []}
        prev_version = st.last_version(state["user_key"], e.job_id)   # 이 사용자가 직전에 처리한 버전(비교 기준)
        st.record_event(state["user_key"], state["event"], content_hash(job), state["run_id"])
        if g.path == "agent" or g.reason_code != "STALE_VERSION":   # 옛 버전은 마지막 버전 기록을 바꾸지 않는다
            st.set_last_version(state["user_key"], e.job_id, e.version)
        return {"path": g.path, "reason_code": g.reason_code or "", "invalidated": g.invalidated,
                "prev_version": prev_version}

    def check_job(state: RunState) -> RunState:
        _, job, _ = _ctx(state)
        missing = [name for name, ok in (("마감일", job.deadline), ("필수요건", job.required),
                                         ("제출 서류", job.documents)) if not ok]
        if missing:                                                 # S04: 핵심 날짜·조건이 없으면 추측하지 않고 보류
            return {"decision": "HOLD", "reason_code": "MISSING_REQUIRED_INFO", "missing": missing}
        return {}

    def check_evidence(state: RunState) -> RunState:
        """필수요건마다 경력 근거를 검색한다. 절반 미만이면 범위를 넓혀 최대 N회 재검색 후 보류(S04)."""
        _, job, _ = _ctx(state)
        retries, k = 0, s.top_k
        while True:
            covered = [r.id for r in job.required
                       if deps.retriever.search(r.text, state["user_key"], doc_type="resume", k=k)]
            ratio = len(covered) / max(1, len(job.required))
            if ratio >= 0.5 or retries >= s.max_evidence_retries:
                break
            retries, k = retries + 1, k * 2
        cov = {"covered": covered, "total": len(job.required), "ratio": round(ratio, 2)}
        if ratio < 0.5:
            return {"decision": "HOLD", "reason_code": "INSUFFICIENT_EVIDENCE", "evidence_retries": retries,
                    "coverage": cov}
        return {"evidence_retries": retries, "coverage": cov}

    def draft(state: RunState) -> RunState:
        e, job, persona = _ctx(state)
        pv = state.get("prev_version") or 0
        prev = deps.job(e.job_id, pv, None) if 0 < pv < e.version else None   # 처음 보는 공고면 비교 대상 없음
        ctx = agent_mod.AgentContext(user_key=state["user_key"], persona=persona, job=job, prev_job=prev,
                                     retriever=deps.retriever)
        if s.live:
            out = agent_mod.run_deep_agent(deps.model, ctx, {"recursion_limit": 60,
                                                             "metadata": {"run_id": state["run_id"]},
                                                             "tags": ["stable-signal", s.retrieval_mode]})
        else:
            out = agent_mod.run_offline_drafter(ctx)
        d = out["draft"]
        return {"draft": d.model_dump() if d else None, "files": out["files"], "todos": out["todos"],
                "retrieved_ids": sorted(ctx.retrieved)}

    def rules(state: RunState) -> RunState:
        d = Draft(**state["draft"]) if state.get("draft") else None
        decision, code, bad = check_draft(d, set(state.get("retrieved_ids", [])))
        if decision == "HOLD":
            return {"decision": "HOLD", "reason_code": code, "bad_citations": bad}
        e = JobEvent(**state["event"])
        approval_id = new_id("apr")
        st.create_approval({"approval_id": approval_id, "user_key": state["user_key"], "run_id": state["run_id"],
                            "job_id": e.job_id, "version": e.version, "status": "PENDING", "created_at": now(),
                            "expires_at": expires_at(s.approval_ttl_days), "draft": state["draft"]})
        code = "MATERIAL_CHANGE" if e.type == "JOB_UPDATED" and e.version > 1 else "NEW_RELEVANT_POSTING"
        st.update_run(state["run_id"], status="WAITING_APPROVAL", decision="ACTION", reason_code=code,
                      reason=REASONS[code][1], approval_id=approval_id, files=state.get("files", {}),
                      todos=state.get("todos", []), evidence_retries=state.get("evidence_retries", 0),
                      coverage=state.get("coverage"))   # 승인 대기 중에도 화면이 중간 결과를 볼 수 있게
        return {"decision": "ACTION", "reason_code": code, "approval_id": approval_id}

    def await_approval(state: RunState) -> RunState:
        # 여기서 그래프가 멈춘다. 체크포인터에 상태가 저장되고, /approvals/{id}/approve|reject가 resume 값을 넣어 재개한다.
        answer = interrupt({"approval_id": state["approval_id"], "draft": state["draft"]})
        return {"approval_result": answer}

    def deliver(state: RunState) -> RunState:
        ans = state.get("approval_result") or {}
        if ans.get("approved"):
            created = st.add_outbox_once({"outbox_id": new_id("out"), "approval_id": state["approval_id"],
                                          "user_key": state["user_key"], "channel": "Notion(모의)",
                                          "subject": f"[Stable Signal] 경력기술서 수정안 · {state['event']['job_id']} "
                                                     f"v{state['event']['version']}",
                                          "body": state["draft"]["summary"], "created_at": now()})
            slack = {"sent": False, "reason": "NOT_REQUESTED"}
            if not created:                                         # 이미 기록됨(중복) → 슬랙도 보내지 않는다
                slack["reason"] = "OUTBOX_DUPLICATE"
            elif not ans.get("notify"):                             # 시연 키 없는 요청(게스트) → 모의 발송함만
                slack["reason"] = "NOT_DEMO_REQUEST"
            elif not notify.slack_ready(s):
                slack["reason"] = "SLACK_DISABLED"
            else:
                d = state["draft"]
                ok, err = notify.send_slack(s, notify.build_message(state["event"]["job_id"], state["event"]["version"],
                                                                    state["run_id"], len(d["changes"])))
                slack = {"sent": ok, "reason": err}                 # 실패해도 승인은 그대로 성공
            return {"outbox_created": created, "slack": slack}
        return {"outbox_created": False, "slack": {"sent": False, "reason": "REJECTED"}}

    def finalize(state: RunState) -> RunState:
        code = state.get("reason_code") or "NOT_RELEVANT"
        decision = state.get("decision") or REASONS[code][0]
        status = {"SILENT": "SILENT", "HOLD": "HOLD"}.get(decision, "COMPLETED")
        if decision == "ACTION" and not (state.get("approval_result") or {}).get("approved"):
            status = "REJECTED"
        st.update_run(state["run_id"], status=status, decision=decision, reason_code=code, reason=REASONS[code][1],
                      invalidated=state.get("invalidated", []), missing=state.get("missing", []), evidence_retries=state.get("evidence_retries", 0),
                      coverage=state.get("coverage"), bad_citations=state.get("bad_citations", []),
                      files=state.get("files", {}), todos=state.get("todos", []),
                      outbox_created=state.get("outbox_created", False), slack=state.get("slack"), finished_at=now())
        return {"decision": decision, "reason_code": code}

    g = StateGraph(RunState)
    for name, fn in [("gate", gate), ("check_job", check_job), ("check_evidence", check_evidence),
                     ("draft", draft), ("rules", rules), ("await_approval", await_approval), ("deliver", deliver),
                     ("finalize", finalize)]:
        g.add_node(name, fn)
    g.add_edge(START, "gate")
    g.add_conditional_edges("gate", lambda x: {"existing": END, "deterministic": "finalize"}.get(x["path"], "check_job"),
                            [END, "finalize", "check_job"])
    g.add_conditional_edges("check_job", lambda x: "finalize" if x.get("decision") == "HOLD" else "check_evidence",
                            ["finalize", "check_evidence"])
    g.add_conditional_edges("check_evidence", lambda x: "finalize" if x.get("decision") == "HOLD" else "draft",
                            ["finalize", "draft"])
    g.add_edge("draft", "rules")
    g.add_conditional_edges("rules", lambda x: "await_approval" if x["decision"] == "ACTION" else "finalize",
                            ["await_approval", "finalize"])
    g.add_edge("await_approval", "deliver")
    g.add_edge("deliver", "finalize")
    g.add_edge("finalize", END)
    return g.compile(checkpointer=checkpointer)


def start_config(run_id: str, user_key: str, mode: str, retrieval_mode: str) -> dict[str, Any]:
    return {"configurable": {"thread_id": run_id}, "run_name": "stable_signal_run",
            "tags": ["stable-signal", mode, retrieval_mode], "metadata": {"user": hashlib.sha256(user_key.encode()).hexdigest()[:10]}}  # 추적에 원래 ID를 남기지 않는다
