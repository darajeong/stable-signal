"""공고 한 건의 처리 흐름. 기획서의 그림과 순서가 같다."""
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph

from .contracts import Deps, State
from .steps.approval import approve, recheck, send
from .steps.compare import compare
from .steps.consistency import consistency
from .steps.deadline import deadline
from .steps.disclosure import disclosure
from .steps.eve import eve
from .steps.extract import extract
from .steps.market import market
from .steps.retry import retry
from .steps.search import accept, after_search, hold, search
from .steps.stage import stage
from .steps.write import write


def unless(key: str, next_step: str):
    """key가 채워졌으면 끝내고, 아니면 다음 단계로 간다."""
    def route(state: State) -> str:
        return END if state.get(key) else next_step
    return route


FIRST_STEP = {"RESUME_SAVED": "consistency", "STAGE_CHANGED": "stage", "MARKET_TREND": "market", "INTERVIEW_EVE": "eve", "DISCLOSURE": "disclosure", "DEADLINE_CHECK": "deadline"}


def entry(state: State) -> str:
    """사건 종류로 첫 단계를 고른다. 지원서 저장(사건 6)은 비교부터, 서류 합격(사건 5)은 면접 준비 판단부터 한다.
    공고 버전 비교(compare)는 공고 사건만 거친다."""
    return FIRST_STEP.get(state.get("event_type"), "compare")


def after_consistency(state: State) -> str:
    """수정안이 있으면 승인을 기다리고, 아니면 끝낸다."""
    return "approve" if state["decision"]["action"] == "ACTION" else END


def after_write(state: State) -> str:
    """출처 검사에서 보류(HOLD)됐으면 승인 요청 없이 끝낸다."""
    return END if state["decision"]["action"] == "HOLD" else "approve"


def build_graph(checkpointer: BaseCheckpointSaver):
    graph = StateGraph(State, context_schema=Deps)
    for step in (compare, retry, extract, search, hold, accept, write, approve, recheck, send, consistency, stage, market, eve, disclosure, deadline):
        graph.add_node(step.__name__, step)
    graph.add_conditional_edges(START, entry, ["compare", "consistency", "stage", "market", "eve", "disclosure", "deadline"])
    graph.add_conditional_edges("consistency", after_consistency, ["approve", END])
    graph.add_conditional_edges("stage", unless("decision", "search"), ["search", END])
    graph.add_conditional_edges("eve", unless("decision", "search"), ["search", END])  # 사건 8도 사건 5처럼 근거를 찾아 쓴다
    graph.add_conditional_edges("disclosure", unless("decision", "search"), ["search", END])  # 사건 4: 관련 공시면 공고 요건으로 경력 근거를 찾아 쓴다
    graph.add_conditional_edges("market", after_consistency, ["approve", END])  # 사건 3도 수정안이 있을 때만 승인을 기다린다
    graph.add_conditional_edges("deadline", after_consistency, ["approve", END])  # 사건 7: 체크리스트가 있을 때만 승인을 기다린다
    graph.add_conditional_edges("compare", unless("decision", "retry"), ["retry", END])
    graph.add_conditional_edges("retry", unless("decision", "extract"), ["extract", END])  # 사건 2: 같은 회사의 지난 불합격·철회 기록을 본다
    graph.add_conditional_edges("extract", unless("decision", "search"), ["search", END])
    graph.add_conditional_edges("search", after_search, ["search", "hold", "accept"])
    graph.add_edge("hold", END)
    graph.add_edge("accept", "write")
    graph.add_conditional_edges("write", after_write, ["approve", END])
    graph.add_conditional_edges("approve", unless("outcome", "recheck"), ["recheck", END])
    graph.add_conditional_edges("recheck", unless("outcome", "send"), ["send", END])
    graph.add_edge("send", END)
    return graph.compile(checkpointer=checkpointer, name="job-change")
