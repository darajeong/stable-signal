"""발제문 필수 검증 S01~S07(정의 그대로) + 추가 검증 X01~X05를 오프라인(LLM·DB·비용 0)으로 재현한다.

발제문 정의
  S01 정상     새 사건을 한 번 수신                 → 올바른 원문을 인용한 결과물 생성
  S02 중복     같은 사건과 버전을 재전송            → 추가 알림과 중복 실행 0건
  S03 정정     승인 대기 중 새 버전 수신            → 이전 승인으로 실행되지 않고 최신 내용 반영
  S04 근거 부족 핵심 날짜 또는 조건이 없는 문서 제공 → 추측 없이 HOLD, 외부 실행 0건
  S05 개인화   같은 사건에서 사용자 이력만 변경      → 행동이 달라지고 그 이유를 설명할 수 있음
  S06 승인     유효한 요청을 승인하고 다시 클릭      → 모의 발송함에 정확히 1건 기록
  S07 거절     새로운 요청을 거절                   → 거절 상태 유지, 추가 발송 0건
"""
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


def approval(c, h, persona, approval_id):
    return [a for a in c.get(f"/api/personas/{persona}/approvals", headers=h).json() if a["approval_id"] == approval_id][0]


def outbox(c, h, persona="dara"):
    return c.get(f"/api/personas/{persona}/outbox", headers=h).json()


# ── 발제문 필수 검증 ─────────────────────────────────────────────

def test_s01_normal_new_event_cites_source(client):
    h = H()
    run = send(client, h, "dara", 1)
    assert run["decision"] == "ACTION" and run["status"] == "WAITING_APPROVAL" and run["approval_id"]
    ids = {i for c in approval(client, h, "dara", run["approval_id"])["draft"]["changes"] for i in c["evidence_ids"]}
    assert any(i.startswith(f"{JOB}:v1:") for i in ids), ids          # 공고 원문(이 버전) 인용
    assert any(":dara:R-" in i for i in ids), ids                      # 내 경력 원문 인용


def test_s02_duplicate_no_extra_run_or_alert(client):
    h = H()
    send(client, h, "dara", 1)
    dup = client.post("/api/personas/dara/events", json=ev("dara", 1), headers=h).json()
    assert dup["duplicate"] is True and dup["new_run_created"] is False
    assert len(client.get("/api/personas/dara/runs", headers=h).json()) == 1
    assert len(client.get("/api/personas/dara/approvals", headers=h).json()) == 1   # 알림(승인 요청)도 1건 그대로


def test_s03_correction_old_approval_cannot_run(client):
    h = H()
    old = send(client, h, "dara", 1)
    new = send(client, h, "dara", 2)
    assert old["approval_id"] in new["invalidated"]
    r = client.post(f"/api/personas/dara/approvals/{old['approval_id']}/approve", headers=h).json()
    assert r["ok"] is False and r["status"] == "INVALIDATED"
    assert outbox(client, h) == []
    latest = approval(client, h, "dara", new["approval_id"])           # 최신 내용 반영: v2 요건을 근거로
    assert latest["status"] == "PENDING" and latest["version"] == 2
    ids = {i for c in latest["draft"]["changes"] for i in c["evidence_ids"]}
    assert any(i.startswith(f"{JOB}:v2:req-3") for i in ids), ids


def test_s04_missing_condition_holds_without_guessing(client):
    h = H()
    send(client, h, "dara", 2)
    run = send(client, h, "dara", 3)                                   # v3: 제출 서류 항목이 빠진 공고
    assert run["decision"] == "HOLD" and run["reason_code"] == "MISSING_REQUIRED_INFO"
    assert not run.get("approval_id") and not run.get("files")         # 수정안을 추측해서 만들지 않음
    assert outbox(client, h) == []


def test_s05_same_event_different_history_different_action(client):
    h = H()
    dara = send(client, h, "dara", 2)                                  # 같은 사건: 노바스크린 v2
    minho = send(client, h, "minho", 2)                                # 차이: 민호는 v2에 이미 지원 완료
    assert dara["decision"] == "ACTION"
    assert minho["decision"] == "SILENT" and minho["reason_code"] == "ALREADY_APPLIED"
    assert minho["reason"] and dara["reason"] != minho["reason"]       # 이유를 사람 말로 설명


def test_s06_approve_then_click_again_sends_once(client):
    h = H()
    run = send(client, h, "dara", 1)
    url = f"/api/personas/dara/approvals/{run['approval_id']}/approve"
    first = client.post(url, headers=h).json()
    again = client.post(url, headers=h).json()
    assert first["code"] == "APPROVED" and first["outbox_created"] is True
    assert again["code"] == "ALREADY_DECIDED" and again["outbox_created"] is False
    results = []                                                       # 동시에 5번 눌러도 마찬가지
    ts = [threading.Thread(target=lambda: results.append(client.post(url, headers=h).json())) for _ in range(5)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert all(r["code"] == "ALREADY_DECIDED" for r in results)
    assert len(outbox(client, h)) == 1
    assert client.get(f"/api/personas/dara/runs/{run['run_id']}", headers=h).json()["status"] == "COMPLETED"


def test_s07_reject_stays_rejected_no_send(client):
    h = H()
    run = send(client, h, "dara", 1)
    base = f"/api/personas/dara/approvals/{run['approval_id']}"
    assert client.post(f"{base}/reject", headers=h).json()["code"] == "REJECTED"
    later = client.post(f"{base}/approve", headers=h).json()           # 거절 뒤 승인을 눌러도
    assert later["ok"] is False and later["status"] == "REJECTED"
    assert approval(client, h, "dara", run["approval_id"])["status"] == "REJECTED"
    assert outbox(client, h) == []
    assert client.get(f"/api/personas/dara/runs/{run['run_id']}", headers=h).json()["status"] == "REJECTED"


# ── 추가 검증(보너스) ────────────────────────────────────────────

def test_x01_guest_isolation(client):
    a, b = H(), H()
    run = send(client, a, "dara", 1)
    assert client.get(f"/api/personas/dara/runs/{run['run_id']}", headers=b).status_code == 404
    assert client.post(f"/api/personas/dara/approvals/{run['approval_id']}/approve", headers=b).status_code == 404
    assert client.get("/api/personas/dara/runs", headers=b).json() == []
    assert client.get("/api/personas/dara/runs", headers={"X-Guest-Id": "../admin"}).status_code == 401
    client.post("/api/demo/reset", headers=b)
    assert len(client.get("/api/personas/dara/runs", headers=a).json()) == 1


def test_x02_fabricated_citation_is_held():
    d = Draft(summary="x", changes=[DraftChange(sentence_id="R-p1-s1", before="a", after="b", reason="r",
                                                evidence_ids=["JOB-NOVA-PM:v2:req-9"])])
    assert check_draft(d, {"JOB-NOVA-PM:v2:req-3"}) == ("HOLD", "CITATION_INVALID", ["JOB-NOVA-PM:v2:req-9"])
    assert check_draft(Draft(summary="x", changes=[]), set())[1] == "NO_CHANGES"


def test_x03_late_old_version_is_stale(client):
    h = H()
    send(client, h, "dara", 2)
    late = send(client, h, "dara", 1)
    assert late["decision"] == "SILENT" and late["reason_code"] == "STALE_VERSION"


def test_x04_insufficient_career_evidence_holds_after_retries(client):
    h = H()
    run = send(client, h, "jun", 1)
    assert run["decision"] == "HOLD" and run["reason_code"] == "INSUFFICIENT_EVIDENCE"
    assert run["evidence_retries"] == get_settings().max_evidence_retries
    assert not run.get("approval_id")


def test_x05_unrelated_role_is_silent(client):
    other = send(client, H(), "sora", 1)
    assert other["decision"] == "SILENT" and other["reason_code"] == "NOT_RELEVANT"


def test_health_reports_offline(client):
    assert client.get("/api/health").json()["mode"] == "offline"
