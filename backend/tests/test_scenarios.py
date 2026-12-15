"""발제문 S01~S07을 오프라인(LLM·DB·비용 0)으로 재현한다. `pytest -q`로 실행."""
from __future__ import annotations

import os
import threading
import uuid

os.environ["SS_MODE"] = "offline"

import pytest
from fastapi.testclient import TestClient

from app import main
from app.config import get_settings
from app.models import Draft, DraftChange
from app.rules import check_draft

JOB = "JOB-NOVA-PM"


@pytest.fixture()
def client():
    get_settings.cache_clear()
    main.set_runtime(main.Runtime(get_settings()))
    with TestClient(main.app) as c:
        yield c
    main.set_runtime(None)


def H(gid=None):
    return {"X-Guest-Id": gid or uuid.uuid4().hex}


def ev(persona, version, job=JOB, typ=None, eid=None):
    return {"event_id": eid or f"{job}-v{version}-{uuid.uuid4().hex[:6]}", "type": typ or ("JOB_CREATED" if version == 1
            else "JOB_UPDATED"), "job_id": job, "version": version, "persona_id": persona}


def send(c, h, persona, version, **kw):
    r = c.post(f"/api/personas/{persona}/events", json=ev(persona, version, **kw), headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def test_s01_material_change_creates_draft_and_waits(client):
    h = H()
    first = send(client, h, "dara", 1)
    assert first["decision"] == "ACTION" and first["status"] == "WAITING_APPROVAL"
    run = send(client, h, "dara", 2)
    assert run["decision"] == "ACTION" and run["reason_code"] == "MATERIAL_CHANGE"
    assert run["approval_id"] and run["status"] == "WAITING_APPROVAL"
    detail = client.get(f"/api/personas/dara/runs/{run['run_id']}", headers=h).json()
    assert detail["status"] == "WAITING_APPROVAL"
    apr = [a for a in client.get("/api/personas/dara/approvals", headers=h).json() if a["approval_id"] == run["approval_id"]][0]
    ids = {i for c in apr["draft"]["changes"] for i in c["evidence_ids"]}
    assert any(i.startswith(f"{JOB}:v2:req-3") for i in ids), ids   # 새 필수요건 원문을 근거로 인용


def test_s02_duplicate_event_no_new_run(client):
    h = H()
    send(client, h, "dara", 1)
    dup = client.post("/api/personas/dara/events", json=ev("dara", 1), headers=h).json()
    assert dup["duplicate"] is True and dup["new_run_created"] is False
    assert len(client.get("/api/personas/dara/runs", headers=h).json()) == 1


def test_s03_new_version_invalidates_old_approval(client):
    h = H()
    old = send(client, h, "dara", 1)
    new = send(client, h, "dara", 2)
    assert old["approval_id"] in new["invalidated"]
    r = client.post(f"/api/personas/dara/approvals/{old['approval_id']}/approve", headers=h).json()
    assert r["ok"] is False and r["code"] == "ALREADY_DECIDED" and r["status"] == "INVALIDATED"
    assert client.get("/api/personas/dara/outbox", headers=h).json() == []


def test_s03b_late_old_version_is_stale(client):
    h = H()
    send(client, h, "dara", 2)
    late = send(client, h, "dara", 1)
    assert late["decision"] == "SILENT" and late["reason_code"] == "STALE_VERSION"


def test_s04_insufficient_evidence_holds_after_retries(client):
    h = H()
    run = send(client, h, "jun", 1)
    assert run["decision"] == "HOLD" and run["reason_code"] == "INSUFFICIENT_EVIDENCE"
    assert run["evidence_retries"] == get_settings().max_evidence_retries
    assert not run.get("approval_id")


def test_s04b_missing_documents_holds(client):
    h = H()
    send(client, h, "dara", 2)
    run = send(client, h, "dara", 3)
    assert run["decision"] == "HOLD" and run["reason_code"] == "MISSING_REQUIRED_INFO"


def test_s05_already_applied_and_not_relevant_are_silent(client):
    h = H()
    applied = send(client, h, "minho", 2)
    assert applied["decision"] == "SILENT" and applied["reason_code"] == "ALREADY_APPLIED"
    other = send(client, h, "sora", 1)
    assert other["decision"] == "SILENT" and other["reason_code"] == "NOT_RELEVANT"


def test_s06_double_approval_sends_once(client):
    h = H()
    run = send(client, h, "dara", 1)
    url = f"/api/personas/dara/approvals/{run['approval_id']}/approve"
    results = []
    ts = [threading.Thread(target=lambda: results.append(client.post(url, headers=h).json())) for _ in range(5)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sum(1 for r in results if r["code"] == "APPROVED") == 1
    assert len(client.get("/api/personas/dara/outbox", headers=h).json()) == 1
    assert client.get(f"/api/personas/dara/runs/{run['run_id']}", headers=h).json()["status"] == "COMPLETED"


def test_s06b_reject_sends_nothing(client):
    h = H()
    run = send(client, h, "dara", 1)
    r = client.post(f"/api/personas/dara/approvals/{run['approval_id']}/reject", headers=h).json()
    assert r["code"] == "REJECTED"
    assert client.get("/api/personas/dara/outbox", headers=h).json() == []
    assert client.get(f"/api/personas/dara/runs/{run['run_id']}", headers=h).json()["status"] == "REJECTED"


def test_s07_guest_isolation(client):
    a, b = H(), H()
    run = send(client, a, "dara", 1)
    assert client.get(f"/api/personas/dara/runs/{run['run_id']}", headers=b).status_code == 404
    assert client.post(f"/api/personas/dara/approvals/{run['approval_id']}/approve", headers=b).status_code == 404
    assert client.get("/api/personas/dara/runs", headers=b).json() == []
    assert client.get("/api/personas/dara/runs", headers={"X-Guest-Id": "../admin"}).status_code == 401
    client.post("/api/demo/reset", headers=b)
    assert len(client.get("/api/personas/dara/runs", headers=a).json()) == 1   # B 초기화가 A를 지우지 않는다


def test_s07_fabricated_citation_is_held():
    d = Draft(summary="x", changes=[DraftChange(sentence_id="R-p1-s1", before="a", after="b", reason="r",
                                                evidence_ids=["JOB-NOVA-PM:v2:req-9"])])
    assert check_draft(d, {"JOB-NOVA-PM:v2:req-3"}) == ("HOLD", "CITATION_INVALID", ["JOB-NOVA-PM:v2:req-9"])
    assert check_draft(Draft(summary="x", changes=[]), set())[1] == "NO_CHANGES"


def test_health_reports_offline(client):
    assert client.get("/api/health").json()["mode"] == "offline"
