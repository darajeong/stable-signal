"""필수 시나리오 S01~S07"""
import pytest

from app import data
from tests.conftest import load_scenarios, play, prepare


@pytest.mark.parametrize("scenario", load_scenarios(), ids=lambda s: s["scenario_id"])
def test_scenario(service, scenario):
    user, start, expect = scenario["user_id"], scenario["start"], scenario["expect"]
    job_id = data.events()[next(s["event_id"] for s in scenario["steps"] if "event_id" in s)]["job_id"]
    session = prepare(service, user, job_id, start["application_status"], start["processed_versions"])
    last, requests = None, {}
    for step in scenario["steps"]:
        if step["do"] == "send_event":
            last = play(service, session, user, step["event_id"])
            requests.setdefault(step["event_id"], last["id"])
        elif step["do"] == "set_status":
            service.set_status(session, user, step["job_id"], step["status"])
        else:
            service.decide(session, requests[step["request_for"]], step["do"] == "approve")

    runs = service.store.runs(session, user)
    if "action" in expect:
        assert last["result"]["decision"]["action"] == expect["action"]
    if "output" in expect:
        assert last["result"]["draft"]["kind"] == expect["output"]
    if "missing" in expect:
        assert last["result"]["missing"] == expect["missing"]
    if "pending_approvals" in expect:
        assert sum(run["status"] == "승인 대기" for run in runs) == expect["pending_approvals"]
    if "outbox" in expect:
        assert len(service.store.outbox(session, user)) == expect["outbox"]
    if "request_status" in expect:
        assert runs[0]["status"] == expect["request_status"]
