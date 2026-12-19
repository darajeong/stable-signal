"""Deep Agents 연결 확인. 정해진 답을 내는 가짜 모델을 쓰므로 글의 품질은 확인하지 않는다."""
import json

from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage

from app.service import Service
from tests.conftest import play, prepare


class ScriptedModel(GenericFakeChatModel):
    def bind_tools(self, tools, **kwargs):
        return self


def call(name: str, **args) -> AIMessage:
    return AIMessage("", tool_calls=[{"name": name, "args": args, "id": f"call-{name}-{len(str(args))}"}])


def run_with(settings, *messages):
    service = Service(settings, model=ScriptedModel(messages=iter(messages)))
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v2")
    service.close()
    return run


def test_agent_delegates_and_leaves_files(settings):
    run = run_with(
        settings,
        call("task", subagent_type="career-matcher", description="근거표를 만들어 줘"),
        call("search_my_career", query="SQL"),
        call("write_file", file_path="/work/matching.json", content='{"requirements": [{"requirement": "SQL 실무 경험", "refs": ["U1/P-03#2"]}]}'),
        call("write_file", file_path="/work/other.md", content="권한 밖의 파일"),
        AIMessage("끝"),
        call("write_file", file_path="/result.md", content="SQL로 주문 데이터를 추출했다. [U1/P-03#2]"),
        AIMessage("완료"),
    )
    draft = run["result"]["draft"]
    assert run["status"] == "승인 대기"
    assert draft["made_by"] == "agent"
    body, sources = draft["body"].split("\n\n## 출처\n")  # 서버가 출처 절을 붙인다(sources.py)
    assert body == "SQL로 주문 데이터를 추출했다. [U1/P-03#2]"
    assert sources.startswith("- [인용] U1/P-03#2 · ")
    plan = json.loads(draft["files"].pop("/plan.json"))
    assert [d["to"] for d in plan["delegations"]] == ["career-matcher"]
    assert draft["files"] == {"/work/matching.json": '{"requirements": [{"requirement": "SQL 실무 경험", "refs": ["U1/P-03#2"]}]}'}


def test_unknown_source_holds(settings):
    """출처 검사(노션 12/16): 경력 자료에 없는 출처를 쓰면 실패가 아니라 HOLD로 끝나고 승인 요청을 만들지 않는다."""
    run = run_with(
        settings,
        call("write_file", file_path="/result.md", content="없는 경험 [U2/P-01#2]"),
        AIMessage("완료"),
    )
    assert run["status"] == "완료"
    assert run["result"]["decision"]["action"] == "HOLD"
    assert "U2/P-01#2" in run["result"]["decision"]["reason"]


def test_posting_analyst_searches_posting_and_reads_previous_version(settings):
    """posting-analyst는 지금 공고 버전만 검색하고, 앞 버전을 읽어 달라진 점을 /work/requirements.md에 쓴다."""
    run = run_with(
        settings,
        call("task", subagent_type="posting-analyst", description="요건과 달라진 점을 정리해 줘"),
        call("search_postings", query="SQL"),
        call("read_previous_posting"),
        call("write_file", file_path="/work/requirements.md", content="## 이전 버전과 달라진 점\n- SQL: 우대 → 필수"),
        AIMessage("끝"),
        call("write_file", file_path="/result.md", content="SQL로 주문 데이터를 추출했다. [U1/P-03#2]"),
        AIMessage("완료"),
    )
    assert run["status"] == "승인 대기"
    assert run["result"]["draft"]["files"]["/work/requirements.md"].startswith("## 이전 버전과 달라진 점")


def test_posting_tools_stay_in_current_version():
    from app.steps.write import posting_search, previous_posting

    state = {"user_id": "U1", "job_id": "JOB-001", "version": 2}
    refs = [row["ref"] for row in posting_search(state, "SQL 실무 경험")]
    assert refs and all(ref.startswith("JOB-001/v2#") for ref in refs)
    assert "SQL" in previous_posting(state)
    assert previous_posting({**state, "version": 1}) is None


def test_roles_only_get_read_tools(monkeypatch):
    """권한 확인(노션 12/17): 팀원 도구는 읽기·검색만 있고, 발송·DB 쓰기 도구는 어떤 역할에도 없다. 쓰기는 정해진 파일 한 곳뿐."""
    from app.steps import write as w

    captured = {}
    monkeypatch.setattr(w, "create_deep_agent", lambda **kwargs: captured.update(kwargs))
    state = {"user_id": "U1", "job_id": "JOB-001", "version": 2, "posting": "공고"}
    w.build_agent(state, None, False, dict.fromkeys(("coordinator", "writer", "posting-analyst", "career-matcher")))

    tools = {spec["name"]: sorted(t.name for t in spec["tools"]) for spec in captured["subagents"]}
    assert tools == {
        "posting-analyst": ["read_posting", "read_previous_posting", "search_postings"],
        "career-matcher": ["search_my_career"],
        "writer": [],
    }
    assert "tools" not in captured  # 조정자에게는 직접 도구를 주지 않는다(위임 task는 Deep Agents 기본 도구)
    # 계획 write_todos는 팀장만. 일시적인 모델 오류 재시도는 모든 역할에 붙인다(12/19 하네스)
    assert [type(m).__name__ for m in captured["middleware"]] == ["TodoListMiddleware", "ModelRetryMiddleware"]
    assert {spec["name"]: [type(m).__name__ for m in spec["middleware"]] for spec in captured["subagents"]} == dict.fromkeys(
        ("posting-analyst", "career-matcher", "writer"), ["ModelRetryMiddleware"])
    writable = {spec["name"]: spec["permissions"][0].paths for spec in captured["subagents"]}
    assert writable == {"posting-analyst": ["/work/requirements.md"], "career-matcher": ["/work/matching.json"], "writer": ["/result.md"]}
    every = [t for spec in captured["subagents"] for t in spec["tools"]]
    assert not [t.name for t in every if any(word in t.name for word in ("send", "outbox", "approve", "slack", "db"))]


def test_coordinator_plans_with_write_todos():
    """팀장이 계획을 write_todos로 남겨야 Trace에 계획 단계가 보인다"""
    from app.steps.write import COORDINATOR

    assert "write_todos" in COORDINATOR
    assert "{goal}" in COORDINATOR


def test_plan_record_keeps_todos_and_delegations():
    """화면의 '계획' 칸: 최종 할 일, 계획 갱신 횟수, 팀원에게 맡긴 순서"""
    from langchain_core.messages import AIMessage

    from app.steps.write import plan_record

    result = {
        "todos": [{"content": "공고 분석", "status": "completed"}, {"content": "작성", "status": "in_progress"}],
        "messages": [
            AIMessage(content="", tool_calls=[{"name": "write_todos", "args": {"todos": []}, "id": "1"}]),
            AIMessage(content="", tool_calls=[
                {"name": "task", "args": {"subagent_type": "posting-analyst", "description": "공고를 정리해 줘"}, "id": "2"},
                {"name": "task", "args": {"subagent_type": "writer", "description": "x" * 500}, "id": "3"},
            ]),
            AIMessage(content="", tool_calls=[{"name": "write_todos", "args": {"todos": []}, "id": "4"}]),
        ],
    }
    plan = plan_record(result)
    assert plan["todos"] == result["todos"]
    assert plan["plan_updates"] == 2
    assert [d["to"] for d in plan["delegations"]] == ["posting-analyst", "writer"]
    assert len(plan["delegations"][1]["task"]) == 200
    assert plan_record({"messages": []}) == {"todos": [], "plan_updates": 0, "delegations": []}
