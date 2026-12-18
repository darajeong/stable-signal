"""동의 안 한 로그인 계정의 실행이 LangSmith로 무엇을 보내는지 실제 그래프로 확인한다(형준 #68 리뷰).

가짜 LangSmith 클라이언트로 보내려던 내용을 그대로 잡는다. 기본 추적기도 같은 방식으로 잡아서,
가린 추적기 말고 다른 추적기가 따로 붙지 않는지도 함께 본다. 실제 모델·네트워크는 쓰지 않는다.
"""
import json

import langsmith._internal._context as ls_context
import langsmith.run_trees as ls_run_trees
import pytest
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from langchain_core.tracers.langchain import wait_for_all_tracers
from langsmith import Client

from app import data, fortune, service as service_module
from app.service import Service
from app.steps.extract import read_facts

DARA = "0b6f2c1e-1111-4a5b-9c3d-0000000000aa"
SECRET = "주문 테이블에서 최근 6개월 데이터를 SQL로 추출해 월별 매출을 정리했다."  # 경력 원문
RESUME = SECRET + "\n\nLooker Studio로 매출 대시보드를 만들어 주간 보고 시간을 절반으로 줄였다."


class Spy(Client):
    """보내지 않고 보낼 내용(가림 처리가 끝난 것)을 모아 둔다."""

    def __init__(self, **kwargs):
        super().__init__(api_key="test", api_url="http://127.0.0.1:9", auto_batch_tracing=False, **kwargs)
        self.sent: list = []

    def _create_run(self, run_create, **kwargs):
        self.sent.append(run_create)

    def _update_run(self, run_update, **kwargs):
        self.sent.append(run_update)


def dumped(sent: list) -> str:
    def plain(o):
        if isinstance(o, (bytes, bytearray)):
            return o.decode("utf-8", "ignore")
        return vars(o) if hasattr(o, "__dict__") else str(o)
    return json.dumps(sent, default=plain, ensure_ascii=False)


class Scripted(GenericFakeChatModel):
    def bind_tools(self, tools, **kwargs):
        return self


class Broken(GenericFakeChatModel):
    """경력 문장이 섞인 예외를 낸다(오류 칸에 원문이 남는지 보려고)."""

    def bind_tools(self, tools, **kwargs):
        return self

    def _generate(self, *args, **kwargs):
        raise ValueError(f"모델이 이 문장을 처리하지 못함: {SECRET}")


def write(path: str, content: str) -> AIMessage:
    return AIMessage("", tool_calls=[{"name": "write_file", "args": {"file_path": path, "content": content}, "id": f"call-{path}"}])


@pytest.fixture
def spies(monkeypatch):
    """LangSmith 추적을 켠 것처럼 만들고, 가린 클라이언트와 기본 클라이언트를 둘 다 가짜로 바꾼다."""
    masked, default = Spy(**service_module.MASKED), Spy()
    monkeypatch.setattr(ls_context, "_GLOBAL_TRACING_ENABLED", True)
    monkeypatch.setattr(ls_run_trees, "_CLIENT", default)
    monkeypatch.setattr(service_module, "masked_client", lambda: masked)
    return masked, default


def account_run(settings, model, consent: bool | None) -> dict:
    service = Service(settings, model=model)
    try:
        session = service.store.account_session(DARA)
        if consent is not None:
            service.store.set_trace_consent(session, consent)
        service.store.save_career(DARA, "resume", "경력기술서", RESUME)
        service.store.add_application(session, DARA, "JOB-001", "작성 중")
        row = {"session_id": session, "user_id": DARA, "job_id": "JOB-001", "version": 1, "application_status": "작성 중"}
        text = data.posting("JOB-001", 1)
        service.store.claim_seen(row, data.content_hash(text))
        service.store.save_seen(row, read_facts(text), material=True)
        run = service.execute(service.start(session, DARA, "JOB-001-v2")["id"])
        wait_for_all_tracers()
        return run
    finally:
        service.close()


def test_no_consent_hides_career_in_whole_graph(settings, spies):
    masked, default = spies
    model = Scripted(messages=iter([write("/result.md", f"{SECRET} [{DARA}/resume#1]"), AIMessage("완료")]))
    run = account_run(settings, model, consent=None)  # 아직 고르지 않음 = 기본값 '안 함'
    assert run["status"] == "승인 대기" and SECRET in run["result"]["draft"]["body"]  # 화면에는 그대로 나온다
    assert masked.sent, "가린 추적기로 단계 기록은 가야 한다"
    assert default.sent == [], "기본 추적기가 따로 붙으면 안 된다"
    sent = dumped(masked.sent)
    assert SECRET not in sent and "Looker Studio" not in sent
    assert '"chat_model"' in sent or "write_file" in sent  # 모델·도구 호출 단계 자체는 남는다


def test_no_consent_error_keeps_only_kind(settings, spies):
    masked, default = spies
    run = account_run(settings, Broken(messages=iter([])), consent=False)
    assert run["status"] == "실패"
    sent = dumped(masked.sent)
    assert default.sent == [] and masked.sent
    assert SECRET not in sent
    assert "ValueError" in sent


def test_consent_sends_everything(settings, spies):
    """동의하면 지금처럼 다 남긴다. 잡는 방식이 내용을 제대로 보는지도 이걸로 확인된다."""
    masked, default = spies
    model = Scripted(messages=iter([write("/result.md", f"{SECRET} [{DARA}/resume#1]"), AIMessage("완료")]))
    account_run(settings, model, consent=True)
    assert masked.sent == []
    assert SECRET in dumped(default.sent)


def test_fortune_is_never_traced(spies):
    masked, default = spies
    body = fortune.FortuneInput.model_validate({
        "birth_date": "1994-09-09", "birth_time": "07:30", "card": "별", "keyword": "희망", "role": "데이터 분석", "goal": "대시보드", "skills": ["SQL"],
    })
    model = Scripted(messages=iter([AIMessage("{}")]))
    try:
        fortune.interpret(body, model, 10_000)
    except Exception:
        pass  # 가짜 모델 답이 형식에 안 맞아도 된다. 보낸 기록이 없는지만 본다
    wait_for_all_tracers()
    assert default.sent == [] and masked.sent == []


def test_error_kind():
    assert service_module.error_kind({"error": f"ValueError('{SECRET}')\n\nTraceback ..."}) == {"error": "ValueError"}
    assert service_module.error_kind({"error": ""}) == {"error": "Error"}
    assert service_module.error_kind({"run_id": "r1"}) == {"run_id": "r1"}  # 메타데이터는 그대로
