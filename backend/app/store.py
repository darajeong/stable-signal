"""저장소. offline = MemoryStore(프로세스 메모리), live = PgStore(PostgreSQL + pgvector).

모든 사용자 데이터는 user_key = '<게스트 ID>:<페르소나 ID>'로 나눈다. 공고 청크만 owner='public'으로 공유한다.
두 구현은 같은 메서드를 가진다. 그래프·API는 이 메서드만 쓴다.
"""
from __future__ import annotations

import json
import math
import threading
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any, Protocol


def now() -> datetime:
    return datetime.now(timezone.utc)


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


class Store(Protocol):
    # 이벤트·상태
    def seen_event(self, user_key: str, job_id: str, version: int) -> dict | None: ...
    def record_event(self, user_key: str, event: dict, content_hash: str, run_id: str) -> None: ...
    def last_version(self, user_key: str, job_id: str) -> int: ...
    def set_last_version(self, user_key: str, job_id: str, version: int) -> None: ...
    # 실행
    def create_run(self, run: dict) -> None: ...
    def update_run(self, run_id: str, **fields: Any) -> None: ...
    def get_run(self, run_id: str) -> dict | None: ...
    def list_runs(self, user_key: str) -> list[dict]: ...
    # 승인·발송
    def create_approval(self, approval: dict) -> None: ...
    def get_approval(self, approval_id: str) -> dict | None: ...
    def update_approval(self, approval_id: str, **fields: Any) -> None: ...
    def pending_approvals(self, user_key: str, job_id: str) -> list[dict]: ...
    def list_approvals(self, user_key: str) -> list[dict]: ...
    def add_outbox_once(self, msg: dict) -> bool: ...
    def list_outbox(self, user_key: str) -> list[dict]: ...
    # 청크
    def upsert_chunks(self, chunks: list[dict]) -> int: ...
    def search(self, vector: list[float], owners: list[str], k: int,
               filters: dict | None = None) -> list[dict]: ...
    # 게스트
    def bump_live_runs(self, guest_id: str) -> int: ...
    def reset_guest(self, guest_id: str) -> None: ...


def cosine(a: list[float], b: list[float]) -> float:
    na = math.sqrt(sum(x * x for x in a)) or 1.0
    nb = math.sqrt(sum(x * x for x in b)) or 1.0
    return sum(x * y for x, y in zip(a, b)) / (na * nb)


class MemoryStore:
    """테스트·오프라인 데모용. 재시작하면 사라진다(체크포인트도 MemorySaver라 함께 사라진다)."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.events: dict[tuple, dict] = {}
        self.versions: dict[tuple, int] = {}
        self.runs: dict[str, dict] = {}
        self.approvals: dict[str, dict] = {}
        self.outbox: dict[str, dict] = {}
        self.chunks: dict[str, dict] = {}
        self.live_runs: dict[tuple, int] = {}

    def seen_event(self, user_key, job_id, version):
        return self.events.get((user_key, job_id, version))

    def record_event(self, user_key, event, content_hash, run_id):
        with self._lock:
            self.events[(user_key, event["job_id"], event["version"])] = {
                "event_id": event["event_id"], "content_hash": content_hash, "run_id": run_id, "received_at": now()}

    def last_version(self, user_key, job_id):
        return self.versions.get((user_key, job_id), 0)

    def set_last_version(self, user_key, job_id, version):
        with self._lock:
            self.versions[(user_key, job_id)] = max(version, self.versions.get((user_key, job_id), 0))

    def create_run(self, run):
        with self._lock:
            self.runs[run["run_id"]] = dict(run)

    def update_run(self, run_id, **fields):
        with self._lock:
            self.runs[run_id].update(fields)

    def get_run(self, run_id):
        r = self.runs.get(run_id)
        return dict(r) if r else None

    def list_runs(self, user_key):
        return sorted((dict(r) for r in self.runs.values() if r["user_key"] == user_key),
                      key=lambda r: r["created_at"], reverse=True)

    def create_approval(self, approval):
        with self._lock:
            self.approvals[approval["approval_id"]] = dict(approval)

    def get_approval(self, approval_id):
        a = self.approvals.get(approval_id)
        return dict(a) if a else None

    def update_approval(self, approval_id, **fields):
        with self._lock:
            self.approvals[approval_id].update(fields)

    def pending_approvals(self, user_key, job_id):
        return [dict(a) for a in self.approvals.values()
                if a["user_key"] == user_key and a["job_id"] == job_id and a["status"] == "PENDING"]

    def list_approvals(self, user_key):
        return sorted((dict(a) for a in self.approvals.values() if a["user_key"] == user_key),
                      key=lambda a: a["created_at"], reverse=True)

    def add_outbox_once(self, msg):
        with self._lock:  # approval_id가 멱등 키: 같은 승인으로는 한 번만 기록된다
            if any(o["approval_id"] == msg["approval_id"] for o in self.outbox.values()):
                return False
            self.outbox[msg["outbox_id"]] = dict(msg)
            return True

    def list_outbox(self, user_key):
        return [dict(o) for o in self.outbox.values() if o["user_key"] == user_key]

    def upsert_chunks(self, chunks):
        with self._lock:
            for c in chunks:
                self.chunks[c["chunk_id"]] = dict(c)  # 같은 chunk_id는 덮어쓴다(두 번 적재해도 중복 없음)
        return len(chunks)

    def search(self, vector, owners, k, filters=None):
        filters = filters or {}
        hits = []
        for c in self.chunks.values():
            if c["owner"] not in owners:
                continue
            if any(c.get(f) != v for f, v in filters.items() if v is not None):
                continue
            hits.append({**{x: c[x] for x in ("chunk_id", "doc_type", "job_id", "version", "text")},
                         "score": cosine(vector, c["embedding"])})
        return sorted(hits, key=lambda h: h["score"], reverse=True)[:k]

    def bump_live_runs(self, guest_id):
        with self._lock:
            key = (guest_id, date.today().isoformat())
            self.live_runs[key] = self.live_runs.get(key, 0) + 1
            return self.live_runs[key]

    def reset_guest(self, guest_id):
        with self._lock:
            pre = f"{guest_id}:"
            for d in (self.runs, self.approvals, self.outbox):
                for key in [k for k, v in d.items() if v["user_key"].startswith(pre)]:
                    del d[key]
            for d in (self.events, self.versions):
                for key in [k for k in d if k[0].startswith(pre)]:
                    del d[key]
            for key in [k for k, v in self.chunks.items() if v["owner"].startswith(pre)]:
                del self.chunks[key]


SCHEMA_SQL = """
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS ss_events (
  user_key text, job_id text, version int, event_id text, content_hash text, run_id text,
  received_at timestamptz DEFAULT now(), PRIMARY KEY (user_key, job_id, version));
CREATE TABLE IF NOT EXISTS ss_versions (user_key text, job_id text, last_version int, PRIMARY KEY (user_key, job_id));
CREATE TABLE IF NOT EXISTS ss_runs (run_id text PRIMARY KEY, user_key text, created_at timestamptz, data jsonb);
CREATE INDEX IF NOT EXISTS ss_runs_user ON ss_runs (user_key, created_at DESC);
CREATE TABLE IF NOT EXISTS ss_approvals (approval_id text PRIMARY KEY, user_key text, job_id text, status text,
  created_at timestamptz, data jsonb);
CREATE TABLE IF NOT EXISTS ss_outbox (outbox_id text PRIMARY KEY, approval_id text UNIQUE, user_key text, data jsonb);
CREATE TABLE IF NOT EXISTS ss_chunks (chunk_id text PRIMARY KEY, owner text, doc_type text, job_id text, version int,
  text text, embedding vector(%(dim)s));
CREATE TABLE IF NOT EXISTS ss_live_runs (guest_id text, day date, n int, PRIMARY KEY (guest_id, day));
"""


class PgStore:
    """live 모드. 승인 대기·발송 기록이 재시작 후에도 남는다. 모든 SQL은 매개변수(%s)로만 값을 넘긴다."""

    def __init__(self, database_url: str, dim: int) -> None:
        import psycopg
        from pgvector.psycopg import register_vector
        from psycopg.rows import dict_row
        from psycopg_pool import ConnectionPool

        def _configure(conn):
            register_vector(conn)

        with psycopg.connect(database_url, autocommit=True) as conn:
            conn.execute(SCHEMA_SQL % {"dim": int(dim)})
        self.pool = ConnectionPool(database_url, kwargs={"row_factory": dict_row, "autocommit": True},
                                   configure=_configure, open=True)

    def _q(self, sql, params=(), one=False):
        with self.pool.connection() as conn:
            cur = conn.execute(sql, params)
            if cur.description is None:
                return None
            return cur.fetchone() if one else cur.fetchall()

    @staticmethod
    def _js(v):
        return json.dumps(v, ensure_ascii=False, default=str)

    def seen_event(self, user_key, job_id, version):
        return self._q("SELECT * FROM ss_events WHERE user_key=%s AND job_id=%s AND version=%s",
                       (user_key, job_id, version), one=True)

    def record_event(self, user_key, event, content_hash, run_id):
        self._q("INSERT INTO ss_events (user_key, job_id, version, event_id, content_hash, run_id) "
                "VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                (user_key, event["job_id"], event["version"], event["event_id"], content_hash, run_id))

    def last_version(self, user_key, job_id):
        r = self._q("SELECT last_version FROM ss_versions WHERE user_key=%s AND job_id=%s", (user_key, job_id), one=True)
        return r["last_version"] if r else 0

    def set_last_version(self, user_key, job_id, version):
        self._q("INSERT INTO ss_versions VALUES (%s,%s,%s) ON CONFLICT (user_key, job_id) "
                "DO UPDATE SET last_version = GREATEST(ss_versions.last_version, EXCLUDED.last_version)",
                (user_key, job_id, version))

    def create_run(self, run):
        self._q("INSERT INTO ss_runs VALUES (%s,%s,%s,%s)", (run["run_id"], run["user_key"], run["created_at"], self._js(run)))

    def update_run(self, run_id, **fields):
        self._q("UPDATE ss_runs SET data = data || %s::jsonb WHERE run_id=%s", (self._js(fields), run_id))

    def get_run(self, run_id):
        r = self._q("SELECT data FROM ss_runs WHERE run_id=%s", (run_id,), one=True)
        return r["data"] if r else None

    def list_runs(self, user_key):
        return [r["data"] for r in self._q("SELECT data FROM ss_runs WHERE user_key=%s ORDER BY created_at DESC LIMIT 100",
                                           (user_key,))]

    def create_approval(self, a):
        self._q("INSERT INTO ss_approvals VALUES (%s,%s,%s,%s,%s,%s)",
                (a["approval_id"], a["user_key"], a["job_id"], a["status"], a["created_at"], self._js(a)))

    def get_approval(self, approval_id):
        r = self._q("SELECT data FROM ss_approvals WHERE approval_id=%s", (approval_id,), one=True)
        return r["data"] if r else None

    def update_approval(self, approval_id, **fields):
        self._q("UPDATE ss_approvals SET data = data || %s::jsonb, status = COALESCE(%s, status) WHERE approval_id=%s",
                (self._js(fields), fields.get("status"), approval_id))

    def pending_approvals(self, user_key, job_id):
        return [r["data"] for r in self._q("SELECT data FROM ss_approvals WHERE user_key=%s AND job_id=%s AND status='PENDING'",
                                           (user_key, job_id))]

    def list_approvals(self, user_key):
        return [r["data"] for r in self._q("SELECT data FROM ss_approvals WHERE user_key=%s ORDER BY created_at DESC",
                                           (user_key,))]

    def add_outbox_once(self, msg):
        r = self._q("INSERT INTO ss_outbox VALUES (%s,%s,%s,%s) ON CONFLICT (approval_id) DO NOTHING RETURNING outbox_id",
                    (msg["outbox_id"], msg["approval_id"], msg["user_key"], self._js(msg)), one=True)
        return r is not None

    def list_outbox(self, user_key):
        return [r["data"] for r in self._q("SELECT data FROM ss_outbox WHERE user_key=%s", (user_key,))]

    def upsert_chunks(self, chunks):
        for c in chunks:
            self._q("INSERT INTO ss_chunks VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (chunk_id) DO UPDATE SET "
                    "text=EXCLUDED.text, embedding=EXCLUDED.embedding",
                    (c["chunk_id"], c["owner"], c["doc_type"], c.get("job_id"), c.get("version"), c["text"],
                     c["embedding"]))
        return len(chunks)

    def search(self, vector, owners, k, filters=None):
        import numpy as np

        where, params = ["owner = ANY(%s)"], [owners]
        for f in ("doc_type", "job_id", "version"):
            if filters and filters.get(f) is not None:
                where.append(f"{f} = %s")  # 열 이름은 위 고정 목록에서만 온다
                params.append(filters[f])
        sql = (f"SELECT chunk_id, doc_type, job_id, version, text, 1 - (embedding <=> %s) AS score FROM ss_chunks "
               f"WHERE {' AND '.join(where)} ORDER BY embedding <=> %s LIMIT %s")
        v = np.array(vector, dtype=np.float32)
        return [dict(r, score=float(r["score"])) for r in self._q(sql, [v, *params, v, k])]

    def bump_live_runs(self, guest_id):
        r = self._q("INSERT INTO ss_live_runs VALUES (%s, CURRENT_DATE, 1) ON CONFLICT (guest_id, day) "
                    "DO UPDATE SET n = ss_live_runs.n + 1 RETURNING n", (guest_id,), one=True)
        return r["n"]

    def reset_guest(self, guest_id):
        pre = f"{guest_id}:%"
        for t in ("ss_runs", "ss_approvals", "ss_outbox", "ss_events", "ss_versions"):
            self._q(f"DELETE FROM {t} WHERE user_key LIKE %s", (pre,))  # 테이블 이름은 고정 목록
        self._q("DELETE FROM ss_chunks WHERE owner LIKE %s", (pre,))


def expires_at(days: int) -> datetime:
    return now() + timedelta(days=days)
