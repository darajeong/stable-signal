"""노션 '9. 알림 정책' 슬랙 웹훅 규칙 검증. 실제 슬랙으로는 보내지 않는다(send_slack을 가짜로 바꾼다)."""
from __future__ import annotations

import os
import threading
import uuid

import pytest
from fastapi.testclient import TestClient

from app import main, notify
from app.config import get_settings

DEMO_KEY = "test-demo-key-not-secret"
FAKE_HOOK = "https://hooks.slack.com/services/TEST/TEST/TEST"


@pytest.fixture()
def slack_env(monkeypatch):
    monkeypatch.setenv("SS_MODE", "offline")
    monkeypatch.setenv("SLACK_ENABLED", "true")
    monkeypatch.setenv("SLACK_WEBHOOK_URL", FAKE_HOOK)
    monkeypatch.setenv("SS_DEMO_KEY", DEMO_KEY)
    sent: list[str] = []
    state = {"fail": None}

    def fake_send(s, text):
        if state["fail"]:
            return False, state["fail"]
        sent.append(text)
        return True, None

    monkeypatch.setattr(notify, "send_slack", fake_send)
    get_settings.cache_clear()
    main.set_runtime(main.Runtime(get_settings()))
    with TestClient(main.app) as c:
        yield c, sent, state
    main.set_runtime(None)
    get_settings.cache_clear()


def _new_approval(c):
    h = {"X-Guest-Id": uuid.uuid4().hex}
    ev = {"event_id": f"e-{uuid.uuid4().hex[:8]}", "type": "JOB_CREATED", "job_id": "JOB-NOVA-PM", "version": 1,
          "persona_id": "dara"}
    run = c.post("/api/personas/dara/events", json=ev, headers=h).json()
    return h, run, f"/api/personas/dara/approvals/{run['approval_id']}"


def test_demo_approval_sends_exactly_one_even_if_clicked_again(slack_env):
    c, sent, _ = slack_env
    h, run, url = _new_approval(c)
    demo = {**h, "X-Demo-Key": DEMO_KEY}
    first = c.post(f"{url}/approve", headers=demo).json()
    assert first["code"] == "APPROVED" and first["slack_sent"] is True
    ts = [threading.Thread(target=lambda: c.post(f"{url}/approve", headers=demo)) for _ in range(5)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert len(sent) == 1 and len(c.get("/api/personas/dara/outbox", headers=h).json()) == 1
    assert "JOB-NOVA-PM v1" in sent[0] and run["run_id"] in sent[0]
    assert "OTT" not in sent[0]                                       # 경력기술서 원문은 메시지에 넣지 않는다


def test_guest_without_demo_key_gets_outbox_only(slack_env):
    c, sent, _ = slack_env
    h, run, url = _new_approval(c)
    r = c.post(f"{url}/approve", headers=h).json()
    assert r["code"] == "APPROVED" and r["outbox_created"] is True and r["slack_sent"] is False
    assert sent == []
    assert c.get(f"/api/personas/dara/runs/{run['run_id']}", headers=h).json()["slack"]["reason"] == "NOT_DEMO_REQUEST"


def test_wrong_demo_key_is_treated_as_guest(slack_env):
    c, sent, _ = slack_env
    h, _, url = _new_approval(c)
    c.post(f"{url}/approve", headers={**h, "X-Demo-Key": "guess"})
    assert sent == []


def test_reject_sends_nothing(slack_env):
    c, sent, _ = slack_env
    h, _, url = _new_approval(c)
    c.post(f"{url}/reject", headers={**h, "X-Demo-Key": DEMO_KEY})
    c.post(f"{url}/approve", headers={**h, "X-Demo-Key": DEMO_KEY})   # 거절 뒤 승인 시도
    assert sent == [] and c.get("/api/personas/dara/outbox", headers=h).json() == []


def test_slack_failure_keeps_approval_and_records_reason(slack_env):
    c, sent, state = slack_env
    state["fail"] = "TIMEOUT"
    h, run, url = _new_approval(c)
    r = c.post(f"{url}/approve", headers={**h, "X-Demo-Key": DEMO_KEY}).json()
    assert r["code"] == "APPROVED" and r["outbox_created"] is True and r["slack_sent"] is False
    detail = c.get(f"/api/personas/dara/runs/{run['run_id']}", headers=h).json()
    assert detail["status"] == "COMPLETED" and detail["slack"] == {"sent": False, "reason": "TIMEOUT"}
    assert FAKE_HOOK not in str(detail)                               # 웹훅 주소는 기록에 남지 않는다


def test_disabled_flag_sends_nothing(slack_env, monkeypatch):
    c, sent, _ = slack_env
    monkeypatch.setenv("SLACK_ENABLED", "false")
    get_settings.cache_clear()
    main.set_runtime(main.Runtime(get_settings()))
    h, run, url = _new_approval(c)
    c.post(f"{url}/approve", headers={**h, "X-Demo-Key": DEMO_KEY})
    assert sent == []
    assert c.get(f"/api/personas/dara/runs/{run['run_id']}", headers=h).json()["slack"]["reason"] == "SLACK_DISABLED"


def test_send_slack_never_leaks_url_on_error(monkeypatch):
    monkeypatch.setenv("SLACK_WEBHOOK_URL", "https://hooks.slack.com/services/X/Y/Z")
    monkeypatch.setenv("SLACK_TIMEOUT_SEC", "0.001")
    get_settings.cache_clear()
    import httpx

    def boom(*a, **k):
        raise httpx.ConnectError("connect failed to https://hooks.slack.com/services/X/Y/Z")

    monkeypatch.setattr(httpx, "post", boom)
    ok, reason = notify.send_slack(get_settings(), "hi")
    assert ok is False and "hooks.slack.com" not in (reason or "")
    get_settings.cache_clear()
    os.environ.pop("SLACK_TIMEOUT_SEC", None)
