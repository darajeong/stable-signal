"""실행 진행 기록(SSE)과 승인 내용 지문 (노션 12/18 ② 형준, 강의 S4-2·S4-3)."""
import json

from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage

from app import run_log as rl
from app.main import create_app
from app.service import Service
from tests.conftest import play, prepare
from tests.test_agent import ScriptedModel, call


def read_stream(client, run_id, headers, **params) -> list[dict]:
    """SSE 응답을 [{id, event, data}]로 나눈다."""
    with client.stream("GET", f"/runs/{run_id}/stream", headers=headers, params=params) as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        text = "".join(response.iter_text())
    events = []
    for block in text.strip().split("\n\n"):
        fields = dict(line.split(": ", 1) for line in block.splitlines() if ": " in line)
        if "event" in fields:
            events.append({"id": fields.get("id"), "event": fields["event"], "data": json.loads(fields["data"])})
    return events


def test_stream_shows_progress_in_order_and_resumes(settings):
    with TestClient(create_app(settings)) as client:
        mine = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        other = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        run_id = client.post("/events", json={"user_id": "U1", "event_id": "JOB-003-v1"}, headers=mine).json()["id"]

        events = read_stream(client, run_id, mine)
        kinds = [e["event"] for e in events]
        assert kinds[0] == rl.STARTED
        assert kinds[-2:] == [rl.WAITING, "end"]
        assert events[-1]["data"]["status"] == "승인 대기"
        # 순번은 1부터 빠짐없이
        seqs = [e["data"]["seq"] for e in events[:-1]]
        assert seqs == list(range(1, len(seqs) + 1))
        assert [e["id"] for e in events[:-1]] == [str(s) for s in seqs]
        # 실제로 지난 단계, 찾은 근거, 판단이 들어 있다
        steps = [e["data"]["node"] for e in events if e["event"] == rl.STEP]
        assert steps[:2] == ["compare", "retry"] and "write" in steps and "approve" not in steps
        assert any(e["event"] == rl.EVIDENCE and e["data"]["count"] > 0 for e in events)
        decision = next(e["data"] for e in events if e["event"] == rl.DECISION and e["data"]["action"] == "ACTION")
        assert decision["reason_code"] == "NEW_RELEVANT_POSTING"
        # 결과물 본문은 기록에 넣지 않는다
        assert "body" not in json.dumps([e["data"] for e in events], ensure_ascii=False)

        # 끊긴 뒤 이어 받기: ?after= 와 Last-Event-ID 둘 다
        assert [e["data"].get("seq") for e in read_stream(client, run_id, mine, after=3)][:1] == [4]
        resumed = read_stream(client, run_id, {**mine, "Last-Event-ID": str(seqs[-1])})
        assert [e["event"] for e in resumed] == ["end"]

        # 다른 게스트의 실행은 없는 것으로
        assert client.get(f"/runs/{run_id}/stream", headers=other).status_code == 404
        assert client.get("/runs/nope/stream", headers=mine).status_code == 404

        # 승인하면 이어서 쌓이고, 발송으로 끝난다
        client.post(f"/runs/{run_id}/decision", json={"approved": True}, headers=mine)
        after = read_stream(client, run_id, mine, after=seqs[-1])
        assert after[0]["event"] == rl.DECIDED and after[0]["data"]["approved"] is True
        assert [e["data"]["node"] for e in after if e["event"] == rl.STEP] == ["approve", "recheck", "send"]
        assert after[-2]["event"] == rl.FINISHED and after[-2]["data"]["status"] == "발송됨"
        assert after[0]["data"]["seq"] == seqs[-1] + 1


def test_silent_run_finishes_without_waiting(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v1")  # 이미 본 버전 → SILENT
    events = service.log.since(run["id"])
    assert run["status"] == "완료"
    assert events[-1]["type"] == rl.FINISHED and events[-1]["payload"]["status"] == "완료"
    assert not any(e["type"] == rl.WAITING for e in events)


def test_reset_forgets_events(service):
    session = prepare(service, "U1", "JOB-003", "작성 중", [])
    run = play(service, session, "U1", "JOB-003-v1")
    assert service.log.since(run["id"])
    service.reset(session)
    assert service.log.since(run["id"]) == []


def test_team_plan_and_teammates_are_recorded(settings):
    service = Service(settings, model=ScriptedModel(messages=iter([
        call("write_todos", todos=[{"content": "요건 정리", "status": "pending"}, {"content": "근거 연결", "status": "pending"}]),
        call("task", subagent_type="career-matcher", description="근거표를 만들어 줘"),
        call("write_file", file_path="/work/matching.json", content='{"requirements": []}'),
        AIMessage("끝"),
        call("write_file", file_path="/result.md", content="SQL로 주문 데이터를 추출했다. [U1/P-03#2]"),
        AIMessage("완료"),
    ])))
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v2")
    events = service.log.since(run["id"])
    service.close()
    assert run["status"] == "승인 대기"
    kinds = [e["type"] for e in events]
    plan = next(e["payload"] for e in events if e["type"] == rl.PLAN)
    teammate = next(e["payload"] for e in events if e["type"] == rl.TEAMMATE)
    assert plan["todos"] == ["요건 정리", "근거 연결"]
    assert teammate == {"name": "career-matcher", "task": "근거표를 만들어 줘"}
    # 계획 → 팀원 시작 → 작성 단계 끝 → 승인 대기 순서
    assert kinds.index(rl.PLAN) < kinds.index(rl.TEAMMATE) < kinds.index(rl.WAITING)


# 승인 내용 지문 (payload_hash)

def test_payload_hash_only_looks_at_what_is_sent():
    draft = {"recipient": "나", "subject": "수정안", "body": "본문"}
    assert rl.payload_hash(draft) == rl.payload_hash({**draft, "files": {"/x": "y"}, "made_by": "agent"})
    assert rl.payload_hash(draft) != rl.payload_hash({**draft, "body": "본문 "})
    assert len(rl.payload_hash(draft)) == 64


def test_approval_saves_hash_and_sends(service):
    session = prepare(service, "U1", "JOB-003", "작성 중", [])
    run = play(service, session, "U1", "JOB-003-v1")
    done = service.decide(session, run["id"], True)
    assert done["status"] == "발송됨"
    assert service.log.approved_hash(run["id"]) == rl.payload_hash(run["result"]["draft"])
    assert len(service.store.outbox(session, "U1")) == 1


def test_changed_after_approval_is_not_sent(service):
    """사람이 본 결과물과 실제로 보낼 결과물이 다르면 발송 0건, 실패로 기록."""
    session = prepare(service, "U1", "JOB-003", "작성 중", [])
    run = play(service, session, "U1", "JOB-003-v1")
    config = {"configurable": {"thread_id": run["id"]}}
    draft = service.graph.get_state(config).values["draft"]
    service.graph.update_state(config, {"draft": {**draft, "body": draft["body"] + "\n(승인 뒤 몰래 바뀐 문장)"}})

    done = service.decide(session, run["id"], True)
    assert done["status"] == "실패"
    assert "승인한 내용과 보낼 내용이 달라" in done["result"]["outcome_reason"]
    assert service.store.outbox(session, "U1") == []
    last = service.log.since(run["id"])[-1]
    assert last["type"] == rl.FINISHED and last["payload"]["status"] == "실패"


def test_rejection_saves_no_hash(service):
    session = prepare(service, "U1", "JOB-003", "작성 중", [])
    run = play(service, session, "U1", "JOB-003-v1")
    assert service.decide(session, run["id"], False)["status"] == "거절"
    assert service.log.approved_hash(run["id"]) is None
