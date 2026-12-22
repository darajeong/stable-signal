"""시그의 기억: 거절하며 남긴 부탁은 다음 글에, '그만 알려 주세요'는 다음 판단에 반영된다. 실제 모델은 부르지 않는다."""
from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage

from app import store as st
from app.main import create_app
from app.service import Service
from tests.conftest import play, prepare
from tests.test_agent import ScriptedModel, call

WISH = "더 짧게 써 주세요"


def reject(service, session, run, **kwargs):
    return service.decide(session, run["id"], False, **kwargs)


def test_reject_reason_is_remembered_for_that_user_only(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v2")
    assert reject(service, session, run, feedback=f"  {WISH} ")["status"] == st.REJECTED
    assert [(m["kind"], m["text"]) for m in service.store.memories(session, "U1")] == [(st.WISH, WISH)]
    assert service.store.memories(session, "U2") == []
    assert service.store.memories(service.store.create_session(), "U1") == []


def test_approval_or_second_click_leaves_no_memory(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v2")
    assert service.decide(session, run["id"], True, feedback=WISH, mute=True)["status"] == st.SENT
    reject(service, session, run, feedback=WISH, mute=True)  # 이미 보낸 요청
    assert service.store.memories(session, "U1") == []


def test_muted_posting_is_silent_and_others_are_not(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [])
    reject(service, session, play(service, session, "U1", "JOB-001-v1"), mute=True)
    muted = play(service, session, "U1", "JOB-001-v2")["result"]["decision"]
    assert (muted["action"], muted["rule"], muted["reason_code"]) == ("SILENT", 10, "USER_MUTED")
    assert "무신사" in service.store.memories(session, "U1")[0]["text"]
    assert play(service, session, "U1", "JOB-003-v1")["result"]["decision"]["reason_code"] != "USER_MUTED"
    # 기억을 지우면 다시 알린다
    assert service.store.forget(session, "U1", service.store.memories(session, "U1")[0]["id"])
    assert play(service, session, "U1", "JOB-001-v4")["result"]["decision"]["action"] == "ACTION"


def test_wish_reaches_writer_and_result(settings, monkeypatch):
    """부탁은 작성자가 읽는 파일로 가고, 화면에 보여 줄 수 있게 결과에도 남는다."""
    from app.steps import write as w

    prompts, real = [], w.create_deep_agent
    monkeypatch.setattr(w, "create_deep_agent", lambda **kwargs: prompts.append(kwargs) or real(**kwargs))
    model = ScriptedModel(messages=iter([
        call("read_file", file_path="/input/wishes.md"),
        call("write_file", file_path="/result.md", content="SQL로 주문 데이터를 추출했다. [U1/P-03#2]"), AIMessage("완료"),
    ]))
    service = Service(settings, model=model)
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    service.store.remember(session, "U1", st.WISH, WISH)
    run = play(service, session, "U1", "JOB-001-v2")
    service.close()
    writer = next(s for s in prompts[0]["subagents"] if s["name"] == "writer")["system_prompt"]
    assert run["result"]["wishes"] == [WISH]
    assert "/input/wishes.md" in writer and "없는 경험이나 숫자를 쓰지 않는다" in writer
    assert WISH not in writer  # 부탁 글은 지시문에 섞지 않고 자료 파일로만 준다


def test_no_memory_keeps_prompt_and_result_as_before(settings, monkeypatch):
    from app.steps import write as w

    captured = {}
    monkeypatch.setattr(w, "create_deep_agent", lambda **kwargs: captured.update(kwargs))
    w.build_agent({"user_id": "U1", "job_id": "JOB-001", "version": 2, "posting": "공고"}, None, False,
                  dict.fromkeys(("coordinator", "writer", "posting-analyst", "career-matcher")))
    assert all("wishes" not in spec["system_prompt"] for spec in captured["subagents"])


def test_same_memory_once_and_old_ones_drop(service):
    session = service.store.create_session()
    for _ in range(2):
        service.store.remember(session, "U1", st.WISH, WISH)
    assert len(service.store.memories(session, "U1")) == 1
    for n in range(st.MAX_MEMORIES + 3):
        service.store.remember(session, "U1", st.WISH, f"부탁 {n}")
    kept = service.store.memories(session, "U1")
    assert len(kept) == st.MAX_MEMORIES and kept[-1]["text"] == f"부탁 {st.MAX_MEMORIES + 2}" and WISH not in [m["text"] for m in kept]


def test_api_add_list_forget_and_reset(settings):
    with TestClient(create_app(settings)) as client:
        mine = {"authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        other = {"authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        rows = client.post("/memories", json={"user_id": "U1", "text": WISH}, headers=mine).json()
        assert [row["text"] for row in rows] == [WISH]
        assert client.get("/state?user_id=U1", headers=mine).json()["memories"][0]["text"] == WISH
        assert client.get("/state?user_id=U1", headers=other).json()["memories"] == []
        assert client.delete(f"/memories/{rows[0]['id']}?user_id=U1", headers=other).status_code == 404  # 다른 사람의 기억은 못 지운다
        assert client.delete(f"/memories/{rows[0]['id']}?user_id=U1", headers=mine).json() == {"ok": True}
        assert client.post("/memories", json={"user_id": "U1", "text": "   "}, headers=mine).status_code == 422
        client.post("/memories", json={"user_id": "U1", "text": WISH}, headers=mine)
        client.post("/reset", headers=mine)
        assert client.get("/state?user_id=U1", headers=mine).json()["memories"] == []
