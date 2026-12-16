"""Deep Agents 연결 확인. 정해진 답을 내는 가짜 모델을 쓰므로 글의 품질은 확인하지 않는다."""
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
    assert draft["body"] == "SQL로 주문 데이터를 추출했다. [U1/P-03#2]"
    assert draft["files"] == {"/work/matching.json": '{"requirements": [{"requirement": "SQL 실무 경험", "refs": ["U1/P-03#2"]}]}'}


def test_unknown_source_fails(settings):
    run = run_with(
        settings,
        call("write_file", file_path="/result.md", content="없는 경험 [U2/P-01#2]"),
        AIMessage("완료"),
    )
    assert run["status"] == "실패"
