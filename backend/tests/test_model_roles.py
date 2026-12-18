"""역할별 모델(상위·작업자), 상위 모델 승격, 토큰 상한, 비용 장부. 정해진 답을 내는 가짜 모델을 쓴다."""
from langchain_core.messages import AIMessage

from app.config import Settings
from app.service import Service
from app.usage import cost, price
from tests.conftest import play, prepare
from tests.test_agent import ScriptedModel

TOP, LIGHT = "claude-opus-5-5", "gpt-6-luna"


def said(model: str, tokens: int, text: str = "", /, **call) -> AIMessage:
    """model이 tokens만큼 써서 말한 것. call이 있으면 도구 호출이다(도구 인자 content도 call에 들어간다)."""
    tool_calls = [{"name": call.pop("name"), "args": call, "id": f"call-{tokens}-{len(str(call))}"}] if call else []
    return AIMessage(
        text, tool_calls=tool_calls, response_metadata={"model_name": model},
        usage_metadata={"input_tokens": tokens - 10, "output_tokens": 10, "total_tokens": tokens},
    )


class Named(ScriptedModel):
    model_name: str = ""


def run_with(settings, top: list, light: list | None):
    top_model = Named(messages=iter(top), model_name=TOP)
    light_model = Named(messages=iter(light), model_name=LIGHT) if light is not None else None
    service = Service(settings, model=top_model, model_light=light_model)
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v2")
    service.close()
    return run, top_model, light_model


def leftover(model) -> list:
    return list(model.messages)


def test_workers_use_light_model_and_writer_uses_top(settings):
    run, top, light = run_with(
        settings,
        top=[
            said(TOP, 1000, name="task", subagent_type="career-matcher", description="근거표를 만들어 줘"),
            said(TOP, 1000, name="task", subagent_type="writer", description="수정안을 써 줘"),
            said(TOP, 1000, name="write_file", file_path="/result.md", content="SQL로 주문 데이터를 추출했다. [U1/P-03#2]"),
            said(TOP, 1000, "작성 끝"),
            said(TOP, 1000, "완료"),
        ],
        light=[
            said(LIGHT, 500, name="search_my_career", query="SQL"),
            said(LIGHT, 500, name="write_file", file_path="/work/matching.json", content='{"requirements": [{"requirement": "SQL 실무 경험", "refs": ["U1/P-03#2"]}]}'),
            said(LIGHT, 500, "끝"),
        ],
    )
    assert run["status"] == "승인 대기"
    assert leftover(top) == [] and leftover(light) == []  # 각 역할이 자기 모델만 썼다
    usage = run["result"]["usage"]
    assert usage["roles"] == {"coordinator": TOP, "writer": TOP, "posting-analyst": LIGHT, "career-matcher": LIGHT}
    assert usage["escalated"] is None
    assert usage["by_model"] == {
        TOP: {"input": 4950, "output": 50, "total": 5000},
        LIGHT: {"input": 1470, "output": 30, "total": 1500},
    }
    assert usage["total_tokens"] == 6500
    assert usage["cost_usd"] == round((4950 * 4 + 50 * 20 + 1470 * 0.1 + 30 * 0.5) / 1_000_000, 6)


def test_escalates_to_top_model_when_sources_fail(settings):
    run, top, light = run_with(
        settings,
        top=[
            # 1차: 작업자 근거표를 받아 쓴 결과에 없는 출처가 있다
            said(TOP, 100, name="task", subagent_type="career-matcher", description="근거표"),
            said(TOP, 100, name="write_file", file_path="/result.md", content="없는 경험 [U2/P-01#2]"),
            said(TOP, 100, "완료"),
            # 2차: 상위 모델만으로 다시 실행
            said(TOP, 100, name="write_file", file_path="/result.md", content="SQL로 주문 데이터를 추출했다. [U1/P-03#2]"),
            said(TOP, 100, "완료"),
        ],
        light=[said(LIGHT, 50, "근거표 끝")],
    )
    assert run["status"] == "승인 대기"
    body, sources = run["result"]["draft"]["body"].split("\n\n## 출처\n")  # 서버가 출처 절을 붙인다(sources.py)
    assert body == "SQL로 주문 데이터를 추출했다. [U1/P-03#2]"
    assert sources.startswith("- [인용] U1/P-03#2 · ")
    usage = run["result"]["usage"]
    assert "U2/P-01#2" in usage["escalated"]
    assert usage["total_tokens"] == 550  # 재실행까지 합친 값
    assert leftover(top) == [] and leftover(light) == []


def test_no_escalation_without_light_model(settings):
    run, top, _ = run_with(
        settings,
        top=[said(TOP, 100, name="write_file", file_path="/result.md", content="없는 경험 [U2/P-01#2]"), said(TOP, 100, "완료")],
        light=None,
    )
    # 출처 검사(노션 12/16): 없는 출처가 남으면 실패가 아니라 HOLD로 끝나고 승인 요청을 만들지 않는다
    assert run["status"] == "완료"
    assert run["result"]["decision"]["action"] == "HOLD"
    assert run["result"]["decision"]["reason_code"] == "INSUFFICIENT_EVIDENCE"
    assert "U2/P-01#2" in run["result"]["decision"]["reason"]
    assert not run["result"].get("draft")
    assert run["result"]["usage"]["escalated"] is None
    assert run["result"]["usage"]["roles"]["career-matcher"] == TOP
    assert run["result"]["usage"]["total_tokens"] == 200



def test_hold_when_sources_still_fail_after_escalation(settings):
    """작업자 모델 결과도, 상위 모델로 다시 쓴 결과도 없는 출처를 쓰면 HOLD(승인 요청 없음, 모의 발송 없음)."""
    run, top, light = run_with(
        settings,
        top=[
            said(TOP, 100, name="task", subagent_type="career-matcher", description="근거표"),
            said(TOP, 100, name="write_file", file_path="/result.md", content="없는 경험 [U2/P-01#2]"),
            said(TOP, 100, "완료"),
            said(TOP, 100, name="write_file", file_path="/result.md", content="출처 없는 문장"),
            said(TOP, 100, "완료"),
        ],
        light=[said(LIGHT, 50, "근거표 끝")],
    )
    assert run["status"] == "완료"
    decision = run["result"]["decision"]
    assert decision["action"] == "HOLD" and decision["reason_code"] == "INSUFFICIENT_EVIDENCE"
    assert "경력 출처가 없습니다" in decision["reason"]  # 상위 모델로 다시 쓴 결과의 문제
    assert not run["result"].get("draft")
    usage = run["result"]["usage"]
    assert "U2/P-01#2" in usage["escalated"] and usage["total_tokens"] == 550
    assert leftover(top) == [] and leftover(light) == []

def test_token_limit_stops_the_run(tmp_path):
    settings = Settings(database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}", model="", run_token_limit=1500)
    run, top, light = run_with(
        settings,
        top=[
            said(TOP, 1000, name="task", subagent_type="career-matcher", description="근거표"),
            said(TOP, 1000, "여기까지 오면 안 된다"),
        ],
        light=[said(LIGHT, 600, "근거표 끝")],  # 하위 에이전트의 호출도 같은 예산으로 센다
    )
    assert run["status"] == "실패"
    assert run["result"]["usage"]["total_tokens"] == 1600
    assert run["result"]["usage"]["escalated"] is None  # 상한을 넘으면 재실행하지 않는다
    assert len(leftover(top)) == 1


def test_template_run_has_no_usage(service):
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v2")
    assert run["result"]["draft"]["made_by"] == "template"
    assert run["result"]["usage"] is None


def test_prices():
    assert price("gpt-6-luna-2026-03-01") == (0.10, 0.50)
    assert price("unknown-model") is None
    assert cost({"gpt-6-luna": {"input": 1_000_000, "output": 0, "total": 1_000_000}}) == 0.1
    assert cost({"unknown-model": {"input": 1, "output": 1, "total": 2}}) is None


def test_same_light_model_is_not_created_twice(tmp_path):
    settings = Settings(
        database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}", model="", model_light="",
    )
    service = Service(settings)
    assert service.model is None and service.model_light is None
    service.close()
