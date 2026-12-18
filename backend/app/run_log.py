"""실행 진행 기록과 승인 내용 지문 (노션 12/18 ② 형준, 강의 S4-2·S4-3).

진행 기록: 실행 중에 일어난 일(시작, 단계, 근거 찾음, 계획 세움, 팀원 시작, 판단, 승인 대기, 끝)을
실행마다 1부터 매긴 순번(seq)과 함께 run_events 표에 쌓는다. GET /runs/{id}/stream(SSE)이 이 표를 흘려 보낸다.
연결이 끊겨도 마지막으로 받은 seq 다음부터 이어 받을 수 있다.

승인 지문: 승인할 때 사람이 본 결과물(받는 사람·제목·본문)의 sha256을 approvals 표에 저장한다.
발송 직전(recheck)에 보낼 결과물의 지문과 다시 비교해서, 다르면 보내지 않는다.

기록에는 이름·개수·출처 이름만 넣는다. 결과물 본문이나 경력 문장은 넣지 않는다.
"""
import hashlib
import json
import logging
import threading
from datetime import UTC, datetime

from langchain_core.callbacks import BaseCallbackHandler
from sqlalchemy import JSON, Column, Integer, String, Table, delete, func, insert, select
from sqlalchemy.exc import IntegrityError

from . import store as st

log = logging.getLogger(__name__)

run_events = Table(
    "run_events", st.meta,
    Column("run_id", String(36), primary_key=True),
    Column("seq", Integer, primary_key=True),  # 실행마다 1부터
    Column("type", String(40), nullable=False),
    Column("payload", JSON, nullable=False),
    Column("created_at", String(40), nullable=False),
)
approvals = Table(
    "approvals", st.meta,
    Column("run_id", String(36), primary_key=True),
    Column("payload_hash", String(64), nullable=False),
    Column("approved_at", String(40), nullable=False),
)

# 화면 타임라인에 쓰는 사건 종류
STARTED, STEP, EVIDENCE, PLAN, TEAMMATE = "started", "step", "evidence", "plan", "teammate"
DECISION, WAITING, DECIDED, FINISHED = "decision", "approval_waiting", "decided", "finished"

STEP_LABELS = {
    "compare": "이전 버전과 비교", "retry": "지난 지원 기록 확인", "extract": "요건 추출", "search": "근거 검색",
    "hold": "보류 판단", "accept": "대응 판단", "write": "결과물 작성", "approve": "승인 확인",
    "recheck": "발송 직전 재확인", "send": "모의 발송", "consistency": "지원서 수치 비교", "stage": "서류 합격 확인",
    "market": "숨은 강점 확인", "eve": "면접 전날 확인", "disclosure": "공시 확인", "deadline": "마감 확인",
}

_lock = threading.Lock()  # 팀원 두 명이 동시에 일해도 seq가 겹치지 않게 한다(서버 프로세스 하나 기준)


def now() -> str:
    return datetime.now(UTC).isoformat()


def payload_hash(draft: dict) -> str:
    """결과물 지문. 받는 사람·제목·본문만 본다(화면 표시용 값은 빼서 같은 내용이면 같은 지문)."""
    body = {key: draft.get(key) for key in ("recipient", "subject", "body")}
    return hashlib.sha256(json.dumps(body, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()


class RunLog:
    def __init__(self, engine):
        self.engine = engine

    def add(self, run_id: str, type_: str, **payload) -> int | None:
        """한 줄 쌓고 seq를 돌려준다. 기록이 실패해도 실행은 멈추지 않는다."""
        try:
            with _lock:
                for _ in range(3):
                    try:
                        with self.engine.begin() as db:
                            last = db.execute(
                                select(func.max(run_events.c.seq)).where(run_events.c.run_id == run_id)
                            ).scalar()
                            seq = (last or 0) + 1
                            db.execute(insert(run_events).values(
                                run_id=run_id, seq=seq, type=type_, payload=payload, created_at=now()))
                        return seq
                    except IntegrityError:  # 다른 프로세스가 같은 seq를 먼저 썼다
                        continue
        except Exception:
            log.warning("진행 기록 실패: %s %s", run_id, type_, exc_info=True)
        return None

    def since(self, run_id: str, after: int = 0) -> list[dict]:
        query = (select(run_events.c.seq, run_events.c.type, run_events.c.payload, run_events.c.created_at)
                 .where(run_events.c.run_id == run_id, run_events.c.seq > after).order_by(run_events.c.seq))
        with self.engine.connect() as db:
            return [dict(row) for row in db.execute(query).mappings()]

    def forget(self, run_ids: list[str]) -> None:
        if not run_ids:
            return
        with self.engine.begin() as db:
            for table in (run_events, approvals):
                db.execute(delete(table).where(table.c.run_id.in_(run_ids)))

    # 승인 지문
    def save_approval(self, run_id: str, digest: str) -> None:
        with self.engine.begin() as db:
            db.execute(delete(approvals).where(approvals.c.run_id == run_id))
            db.execute(insert(approvals).values(run_id=run_id, payload_hash=digest, approved_at=now()))

    def approved_hash(self, run_id: str) -> str | None:
        with self.engine.connect() as db:
            return db.execute(select(approvals.c.payload_hash).where(approvals.c.run_id == run_id)).scalar()


def node_events(update: dict) -> list[tuple[str, dict]]:
    """그래프 단계 하나가 끝났을 때 남길 기록. update는 stream_mode="updates"의 {단계 이름: 바뀐 값}."""
    events = []
    for node, values in update.items():
        if node.startswith("__"):
            continue
        events.append((STEP, {"node": node, "label": STEP_LABELS.get(node, node)}))
        values = values or {}
        evidence = values.get("evidence")
        if isinstance(evidence, dict) and evidence:  # {요건: [근거 조각]}
            refs = list(dict.fromkeys(row.get("ref") for rows in evidence.values() for row in rows or []))
            events.append((EVIDENCE, {
                "requirements": len(evidence), "found": sum(1 for rows in evidence.values() if rows),
                "count": len(refs), "refs": refs[:5], "missing": len(values.get("missing") or []),
            }))
        decision = values.get("decision")
        if decision:
            events.append((DECISION, {"action": decision.get("action"), "reason_code": decision.get("reason_code")}))
    return events


class TeamWatcher(BaseCallbackHandler):
    """Deep Agents가 계획을 세우거나(write_todos) 팀원에게 맡길 때(task) 바로 기록한다."""

    def __init__(self, run_log: RunLog, run_id: str):
        self.run_log, self.run_id = run_log, run_id

    def on_tool_start(self, serialized, input_str, *, inputs=None, **kwargs):
        name = (serialized or {}).get("name") or kwargs.get("name")
        args = inputs if isinstance(inputs, dict) else {}
        if name == "write_todos":
            todos = [str(t.get("content", ""))[:80] for t in args.get("todos") or [] if isinstance(t, dict)]
            self.run_log.add(self.run_id, PLAN, todos=todos)
        elif name == "task":
            self.run_log.add(self.run_id, TEAMMATE, name=args.get("subagent_type", ""),
                             task=str(args.get("description", ""))[:120])
