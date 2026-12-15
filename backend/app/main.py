"""Stable Signal AI 서버 (FastAPI).

화면(Next.js · Vercel)은 이 API만 부른다. OpenAI 키·DB 주소는 이 서버의 환경변수에만 있다(Vercel에 넣지 않는다).
사용자 구분: 로그인 대신 게스트 세션. 요청마다 X-Guest-Id 헤더 + 경로의 persona_id → user_key = '<guest>:<persona>'.
"""
from __future__ import annotations

import json
from datetime import datetime
import re
import threading
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from langgraph.types import Command

from app import notify, retrieval
from app.config import Settings, get_settings
from app.graph import Deps, build_graph, start_config
from app.models import DecisionIn, JobEvent, JobVersion, Persona
from app.store import MemoryStore, now

SEED = Path(__file__).resolve().parents[1] / "data" / "seed.json"
GUEST_RE = re.compile(r"^[0-9a-f]{32}$")


class Seed:
    def __init__(self, path: Path = SEED) -> None:
        raw = json.loads(path.read_text(encoding="utf-8"))
        self.jobs = {(v["job_id"], v["version"]): JobVersion(**v) for j in raw["jobs"] for v in j["versions"]}
        self.personas = {p["persona_id"]: Persona(**p) for p in raw["personas"]}

    def job(self, job_id: str, version: int) -> JobVersion | None:
        return self.jobs.get((job_id, version))

    def persona(self, persona_id: str) -> Persona:
        if persona_id not in self.personas:
            raise HTTPException(404, "PERSONA_NOT_FOUND")
        return self.personas[persona_id]


class Runtime:
    """프로세스당 1개. 저장소·검색기·그래프·체크포인터를 묶는다."""

    def __init__(self, s: Settings, store=None, checkpointer=None, model=None) -> None:
        self.s, self.seed = s, Seed()
        if store is None:
            if s.live:
                from app.store import PgStore

                store = PgStore(s.database_url, s.embedding_dim)
            else:
                store = MemoryStore()
        if checkpointer is None:
            if s.live:
                from langgraph.checkpoint.postgres import PostgresSaver
                from psycopg import Connection

                conn = Connection.connect(s.database_url, autocommit=True, prepare_threshold=0)
                checkpointer = PostgresSaver(conn)
                checkpointer.setup()
            else:
                from langgraph.checkpoint.memory import InMemorySaver

                checkpointer = InMemorySaver()
        if model is None and s.live:
            from langchain.chat_models import init_chat_model

            model = init_chat_model(f"openai:{s.chat_model}", api_key=s.openai_api_key)
        self.store, self.model = store, model
        self.emb = retrieval.make_embeddings(s)
        self.retriever = retrieval.Retriever(store, self.emb, s)
        self.graph = build_graph(Deps(store, self.retriever, self.seed, s, model), checkpointer)
        self._indexed: set[str] = set()
        self._locks: dict[str, threading.Lock] = {}
        self._guard = threading.Lock()
        retrieval.index(store, self.emb, [c for v in self.seed.jobs.values() for c in retrieval.job_chunks(v)])

    def lock(self, key: str) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(key, threading.Lock())

    def ensure_persona_indexed(self, user_key: str, persona: Persona) -> None:
        if user_key not in self._indexed:
            retrieval.index(self.store, self.emb, retrieval.resume_chunks(user_key, persona))
            self._indexed.add(user_key)

    def forget(self, guest_id: str) -> None:
        self._indexed = {k for k in self._indexed if not k.startswith(f"{guest_id}:")}


_rt: Runtime | None = None


def rt() -> Runtime:
    global _rt
    if _rt is None:
        _rt = Runtime(get_settings())
    return _rt


def set_runtime(r: Runtime | None) -> None:  # 테스트용
    global _rt
    _rt = r


@asynccontextmanager
async def lifespan(_: FastAPI):
    rt()
    yield


s0 = get_settings()
app = FastAPI(title="Stable Signal AI", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=list(s0.allowed_origins), allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type", "X-Guest-Id", "X-Demo-Key"])


def guest(x_guest_id: str = Header(default="")) -> str:
    if not GUEST_RE.match(x_guest_id):
        raise HTTPException(401, "GUEST_SESSION_REQUIRED")
    return x_guest_id


def _public_run(r: dict) -> dict:
    return {k: v for k, v in r.items() if k != "user_key"}


@app.get("/api/health")
def health():
    s = rt().s
    return {"ok": True, "mode": s.mode, "retrieval_mode": s.retrieval_mode, "model": s.chat_model if s.live else None}


@app.post("/api/session")
def create_session():
    """게스트 세션 발급. 개인정보를 받지 않고, 합성 페르소나 중 하나를 골라 쓴다."""
    r = rt()
    return {"guest_id": uuid.uuid4().hex,
            "personas": [{"persona_id": p.persona_id, "name": p.name, "desired_roles": p.desired_roles}
                         for p in r.seed.personas.values()]}


@app.get("/api/jobs")
def list_jobs():
    return [v.model_dump() for v in rt().seed.jobs.values()]


@app.post("/api/personas/{persona_id}/events")
def post_event(persona_id: str, event: JobEvent, gid: str = Depends(guest)):
    r = rt()
    if event.persona_id != persona_id:
        raise HTTPException(400, "PERSONA_MISMATCH")
    persona = r.seed.persona(persona_id)
    user_key = f"{gid}:{persona_id}"
    if r.s.live and r.store.bump_live_runs(gid) > r.s.guest_daily_live_runs:
        raise HTTPException(429, "DAILY_LIVE_LIMIT")
    r.ensure_persona_indexed(user_key, persona)
    run_id = f"run_{uuid.uuid4().hex[:12]}"
    with r.lock(f"{user_key}:{event.job_id}"):   # 같은 사용자·같은 공고 이벤트는 한 번에 하나씩(경합 방지)
        out = r.graph.invoke({"run_id": run_id, "user_key": user_key, "event": event.model_dump()},
                             config=start_config(run_id, user_key, r.s.mode, r.s.retrieval_mode))
    if out.get("path") == "existing":
        return {"run_id": out["existing_run_id"], "duplicate": True, "decision": "SILENT",
                "reason_code": "DUPLICATE_EVENT", "new_run_created": False}
    run = r.store.get_run(run_id)
    return {**_public_run(run), "duplicate": False, "new_run_created": True}


@app.get("/api/personas/{persona_id}/runs")
def list_runs(persona_id: str, gid: str = Depends(guest)):
    return [_public_run(x) for x in rt().store.list_runs(f"{gid}:{persona_id}")]


@app.get("/api/personas/{persona_id}/runs/{run_id}")
def get_run(persona_id: str, run_id: str, gid: str = Depends(guest)):
    run = rt().store.get_run(run_id)
    if not run or run["user_key"] != f"{gid}:{persona_id}":
        raise HTTPException(404, "RUN_NOT_FOUND")   # 남의 실행은 '없음'과 똑같이 응답한다
    return _public_run(run)


@app.get("/api/personas/{persona_id}/approvals")
def list_approvals(persona_id: str, gid: str = Depends(guest)):
    return [{k: v for k, v in a.items() if k != "user_key"} for a in rt().store.list_approvals(f"{gid}:{persona_id}")]


@app.get("/api/personas/{persona_id}/outbox")
def list_outbox(persona_id: str, gid: str = Depends(guest)):
    return [{k: v for k, v in o.items() if k != "user_key"} for o in rt().store.list_outbox(f"{gid}:{persona_id}")]


def _decide(persona_id: str, approval_id: str, gid: str, approved: bool, body: DecisionIn | None,
            demo_key: str | None = None) -> dict:
    r = rt()
    user_key = f"{gid}:{persona_id}"
    with r.lock(approval_id):                               # 같은 승인 버튼 연타·동시 요청 → 한 번만 처리
        a = r.store.get_approval(approval_id)
        if not a or a["user_key"] != user_key:
            raise HTTPException(404, "APPROVAL_NOT_FOUND")
        if a["status"] != "PENDING":
            return {"ok": a["status"] == ("APPROVED" if approved else "REJECTED"), "code": "ALREADY_DECIDED",
                    "status": a["status"], "outbox_created": False}
        if r.store.last_version(user_key, a["job_id"]) > a["version"]:  # 승인 직전 최신 버전 재확인(S03)
            r.store.update_approval(approval_id, status="INVALIDATED")
            return {"ok": False, "code": "INVALIDATED_BY_NEW_VERSION", "status": "INVALIDATED", "outbox_created": False}
        exp = a["expires_at"]
        if (datetime.fromisoformat(exp) if isinstance(exp, str) else exp) < now():
            r.store.update_approval(approval_id, status="EXPIRED")
            return {"ok": False, "code": "EXPIRED", "status": "EXPIRED", "outbox_created": False}
        status = "APPROVED" if approved else "REJECTED"
        r.store.update_approval(approval_id, status=status, decided_at=now(), comment=body.comment if body else None)
        cfg = start_config(a["run_id"], user_key, r.s.mode, r.s.retrieval_mode)
        resume = {"approved": approved, "notify": approved and notify.is_demo_request(r.s, demo_key)}
        out = r.graph.invoke(Command(resume=resume), config=cfg)
        return {"ok": True, "code": status, "status": status, "outbox_created": bool(out.get("outbox_created")),
                "slack_sent": bool((out.get("slack") or {}).get("sent"))}


@app.post("/api/personas/{persona_id}/approvals/{approval_id}/approve")
def approve(persona_id: str, approval_id: str, body: DecisionIn | None = None, gid: str = Depends(guest),
            x_demo_key: str | None = Header(default=None)):
    return _decide(persona_id, approval_id, gid, True, body, x_demo_key)


@app.post("/api/personas/{persona_id}/approvals/{approval_id}/reject")
def reject(persona_id: str, approval_id: str, body: DecisionIn | None = None, gid: str = Depends(guest)):
    return _decide(persona_id, approval_id, gid, False, body)


@app.post("/api/demo/reset")
def reset(gid: str = Depends(guest)):
    """이 게스트의 데이터만 지운다. 다른 게스트·공용 공고 청크는 건드리지 않는다."""
    r = rt()
    r.store.reset_guest(gid)
    r.forget(gid)
    return {"ok": True}
