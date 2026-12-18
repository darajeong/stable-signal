"""Postgres 연결 확인(선택). DATABASE_URL이 Postgres이고 POSTGRES_TESTS=1일 때만 돈다.

임시 스키마(stable_signal_test_xxxx)를 만들어 쓰고 끝나면 지운다.
public 스키마와 다른 스키마(특강 키트 표 등)는 건드리지 않는다. 모델은 부르지 않는다.
실행: $env:POSTGRES_TESTS=1; .venv\\Scripts\\python -m pytest tests/test_postgres.py -v
"""
import os
import uuid

import psycopg
import pytest

from app import store as st
from app.config import Settings
from app.service import Service
from app.store import is_postgres, libpq_url
from evals.scenarios import prepare

URL = os.environ.get("DATABASE_URL", "")
pytestmark = pytest.mark.skipif(
    not (is_postgres(URL) and os.environ.get("POSTGRES_TESTS") == "1"),
    reason="DATABASE_URL이 Postgres이고 POSTGRES_TESTS=1일 때만 확인한다",
)
OURS = {"sessions", "applications", "seen", "runs", "outbox", "careers",
        "checkpoints", "checkpoint_blobs", "checkpoint_writes", "checkpoint_migrations"}

OURS |= {"run_events", "approvals"}  # 진행 기록(SSE)과 승인 지문 (app/run_log.py)


def tables(schema: str) -> set[str]:
    with psycopg.connect(libpq_url(URL)) as db:
        rows = db.execute("select table_name from information_schema.tables where table_schema = %s", (schema,))
        return {row[0] for row in rows}


@pytest.fixture
def schema(monkeypatch):
    monkeypatch.setenv("LANGSMITH_TRACING", "false")
    name = f"stable_signal_test_{uuid.uuid4().hex[:8]}"
    yield name
    with psycopg.connect(libpq_url(URL), autocommit=True) as db:
        db.execute(f'DROP SCHEMA IF EXISTS "{name}" CASCADE')


def settings(schema: str) -> Settings:
    return Settings(database_url=URL, database_schema=schema, model="", model_light="")


def test_tables_go_to_own_schema(schema):
    public_before = tables("public")
    Service(settings(schema)).close()
    assert OURS <= tables(schema)
    assert tables("public") == public_before  # public에는 아무것도 더하지 않는다


def test_pending_approval_survives_restart(schema):
    first = Service(settings(schema))
    session = prepare(first, "U1", "JOB-001", "작성 중", [])
    run = first.execute(first.start(session, "U1", "JOB-001-v1")["id"])
    first.close()
    assert run["status"] == "승인 대기"

    second = Service(settings(schema))  # 서버를 다시 켠 것과 같다
    try:
        done = second.decide(session, run["id"], True)
        assert done["status"] == st.SENT
        assert len(second.store.outbox(session, "U1")) == 1
    finally:
        second.close()


def test_old_user_id_columns_are_widened(schema):
    """예전 서버가 만든 20글자 user_id 칸이 다음 시작 때 36글자(로그인 계정 uuid)로 늘어난다."""
    with psycopg.connect(libpq_url(URL), autocommit=True) as db:
        db.execute(f'CREATE SCHEMA "{schema}"')
        db.execute(f'CREATE TABLE "{schema}".applications (session_id varchar(36), user_id varchar(20), '
                   f'job_id varchar(40), status varchar(20) not null, primary key (session_id, user_id, job_id))')
    Service(settings(schema)).close()
    with psycopg.connect(libpq_url(URL)) as db:
        rows = db.execute("select table_name, character_maximum_length from information_schema.columns "
                          "where table_schema = %s and column_name = 'user_id'", (schema,)).fetchall()
    assert rows and all(size >= 36 for _, size in rows)
