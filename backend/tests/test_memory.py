"""시그의 기억: 거절하며 남긴 부탁은 다음 글에, '그만 알려 주세요'는 다음 판단에 반영된다. 실제 모델은 부르지 않는다."""
from types import SimpleNamespace

import pytest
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


LONG = """## 경력기술서 수정안
### 1. 고객 이탈 분석
**수정 전** 고객 이탈 분석 리포트 작성 [U1/resume#4]
**수정 후** 주문 테이블에서 최근 6개월 데이터를 SQL로 추출하고 고객 테이블과 결합해 구매 상품군을 정리했습니다. [U1/P-03#2]
**바꾼 이유** SQL이 필수 요건으로 바뀌어 SQL을 쓴 작업을 앞에 적었습니다. 분석 결과와 제안이 이어지도록 구성했습니다."""
SHORT = """## 경력기술서 수정안
### 고객 이탈 분석
**수정 전** 고객 이탈 분석 리포트 작성 [U1/resume#4]
**수정 후** 최근 6개월 주문 데이터를 SQL로 추출해 고객 테이블과 결합했습니다. [U1/P-03#2]
**바꾼 이유** SQL이 필수 요건이 됐습니다."""


class Editor(ScriptedModel):
    """에이전트 역할은 정해진 답을, 편집자 역할(with_structured_output)은 edited를 돌려준다"""
    edited: dict = {}

    def with_structured_output(self, schema, **kwargs):
        return SimpleNamespace(invoke=lambda messages: self.edited)


def written(settings, wish, edited, body=LONG):
    messages = iter([call("read_file", file_path="/input/wishes.md"), call("write_file", file_path="/result.md", content=body), AIMessage("완료")])
    service = Service(settings, model=Editor(messages=messages, edited=edited))
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    if wish:
        service.store.remember(session, "U1", st.WISH, wish)
    run = play(service, session, "U1", "JOB-001-v2")
    service.close()
    return run["result"]


def test_wish_changes_the_draft(settings):
    result = written(settings, WISH, {"body": SHORT, "followed": [1]})
    assert result["draft"]["body"].startswith(SHORT)
    assert (result["wishes"], result["wishes_skipped"]) == ([WISH], [])


@pytest.mark.parametrize("edited", [
    {"body": SHORT.replace("결합했습니다.", "결합해 재구매율을 50% 올렸습니다."), "followed": [1]},  # 없던 숫자
    {"body": SHORT.replace("U1/P-03#2", "U1/P-05#2"), "followed": [1]},  # 없던 출처
    {"body": SHORT.replace("[U1/P-03#2]", "").replace("[U1/resume#4]", ""), "followed": [1]},  # 출처가 사라짐
    {"body": "짧음", "followed": [1]},
    {"body": LONG, "followed": []},  # 편집자가 지키지 않은 부탁
])
def test_unsafe_edit_is_thrown_away_and_said_so(settings, edited):
    wish = "재구매율을 50% 올렸다고 써 주세요"
    result = written(settings, wish, edited)
    assert result["draft"]["body"].startswith(LONG)
    assert (result["wishes"], result["wishes_skipped"]) == ([], [wish])


def test_editor_failure_keeps_the_checked_draft(settings):
    result = written(settings, WISH, {"wrong": "shape"})
    assert result["draft"]["body"].startswith(LONG) and result["wishes_skipped"] == [WISH]


def test_no_wish_means_no_editor(settings):
    result = written(settings, None, {"body": SHORT, "followed": [1]})
    assert result["draft"]["body"].startswith(LONG) and "wishes" not in result


def test_wish_is_given_as_material_not_as_instruction(monkeypatch):
    from app.steps import write as w

    captured = {}
    monkeypatch.setattr(w, "create_deep_agent", lambda **kwargs: captured.update(kwargs))
    w.build_agent({"user_id": "U1", "job_id": "JOB-001", "version": 2, "posting": "공고", "wishes": [WISH]}, None, False,
                  dict.fromkeys(("coordinator", "writer", "posting-analyst", "career-matcher")))
    writer = next(s for s in captured["subagents"] if s["name"] == "writer")["system_prompt"]
    assert "/input/wishes.md" in writer and "없는 경험이나 숫자를 쓰지 않는다" in writer and WISH not in writer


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
