"""승인, 재시작, 세션 분리처럼 어긋나면 안 되는 동작"""
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.service import NewerVersionRunning, Service
from app.steps import write
from tests.conftest import play, prepare


def test_pending_approval_survives_restart(settings):
    first = Service(settings)
    session = prepare(first, "U1", "JOB-001", "작성 중", [1])
    run = play(first, session, "U1", "JOB-001-v2")
    first.close()

    second = Service(settings)
    assert second.decide(session, run["id"], True)["status"] == "발송됨"
    assert len(second.store.outbox(session, "U1")) == 1
    second.close()


def test_interrupted_run_can_be_retried_after_restart(settings):
    first = Service(settings)
    session = prepare(first, "U1", "JOB-001", "작성 중", [1])
    run = first.start(session, "U1", "JOB-001-v2")
    first.store.claim_seen(run, "x")
    first.store.finish(run["id"], "처리 중", {"claimed": True})
    first.close()

    second = Service(settings)
    assert second.store.run(run["id"])["status"] == "실패"
    assert play(second, session, "U1", "JOB-001-v2")["status"] == "승인 대기"
    second.close()


def test_simultaneous_clicks_send_once(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v2")
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda _: service.decide(session, run["id"], True), range(8)))
    assert len(service.store.outbox(session, "U1")) == 1
    assert service.store.run(run["id"])["status"] == "발송됨"


def test_simultaneous_events_run_once(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    started = [service.start(session, "U1", "JOB-001-v2") for _ in range(5)]
    with ThreadPoolExecutor(5) as pool:
        done = list(pool.map(lambda run: service.execute(run["id"]), started))
    assert sorted(run["status"] for run in done) == ["승인 대기"] + ["완료"] * 4


def test_cannot_approve_while_newer_version_is_running(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [])
    old = play(service, session, "U1", "JOB-001-v1")
    newer = service.start(session, "U1", "JOB-001-v2")
    with pytest.raises(NewerVersionRunning):
        service.decide(session, old["id"], True)
    service.execute(newer["id"])
    assert service.decide(session, old["id"], True)["status"] == "무효"
    assert service.store.outbox(session, "U1") == []


def test_recheck_blocks_expired_approval(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v2")
    service.store.ttl *= 0
    done = service.decide(session, run["id"], True)
    assert (done["status"], done["result"]["outcome_reason"]) == ("무효", "승인 요청이 만료되었습니다.")
    assert service.store.outbox(session, "U1") == []


def test_repost_keeps_pending_approval(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v2")
    play(service, session, "U1", "JOB-001-v3")  # 내용이 같은 재게시
    assert service.decide(session, run["id"], True)["status"] == "발송됨"


def test_failed_run_can_be_retried(service, monkeypatch):
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    with monkeypatch.context() as patch:
        patch.setattr(write, "template", lambda *_: 1 / 0)
        assert play(service, session, "U1", "JOB-001-v2")["status"] == "실패"
    assert play(service, session, "U1", "JOB-001-v2")["status"] == "승인 대기"


def test_api_flow_and_session_isolation(settings):
    with TestClient(create_app(settings)) as client:
        def guest():
            return {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}

        mine, other = guest(), guest()
        body = {"user_id": "U1", "event_id": "JOB-001-v2"}
        assert client.post("/events", json=body).status_code == 401
        run_id = client.post("/events", json=body, headers=mine).json()["id"]
        state = client.get("/state", params={"user_id": "U1"}, headers=mine).json()
        assert state["runs"][0]["status"] == "승인 대기"

        assert client.get("/state", params={"user_id": "U1"}, headers=other).json()["runs"] == []
        decision = f"/runs/{run_id}/decision"
        assert client.post(decision, json={"approved": True}, headers=other).status_code == 404
        assert client.post(decision, json={"approved": True}, headers=mine).json()["status"] == "발송됨"

        client.post("/reset", headers=mine)
        state = client.get("/state", params={"user_id": "U1"}, headers=mine).json()
        assert (state["runs"], state["outbox"], state["runs_used"]) == ([], [], 1)
        assert client.post("/events", json=body | {"event_id": "없음"}, headers=mine).status_code == 404


def test_run_limit(settings):
    settings.run_limit = 1
    with TestClient(create_app(settings)) as client:
        headers = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        body = {"user_id": "U1", "event_id": "JOB-001-v1"}
        assert client.post("/events", json=body, headers=headers).status_code == 202
        assert client.post("/events", json=body, headers=headers).status_code == 429


def test_checkpointer_ready_before_first_run(service, settings):
    """체크포인터 표와 WAL은 시작할 때 만든다. 첫 실행 때 만들면 동시 실행과 겹쳐 'database is locked'가 난다."""
    import sqlite3

    db = sqlite3.connect(settings.database_url.removeprefix("sqlite:///"))
    try:
        assert db.execute("SELECT name FROM sqlite_master WHERE name = 'checkpoints'").fetchone()
        assert db.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
    finally:
        db.close()
