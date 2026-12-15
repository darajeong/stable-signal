"""공고 한 건의 처리 흐름. 기획서의 그림과 순서가 같다."""
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph

from .contracts import Deps, State
from .steps.approval import approve, recheck, send
from .steps.compare import compare
from .steps.extract import extract
from .steps.search import accept, after_search, hold, search
from .steps.write import write


def unless(key: str, next_step: str):
    """key가 채워졌으면 끝내고, 아니면 다음 단계로 간다."""
    def route(state: State) -> str:
        return END if state.get(key) else next_step
    return route


def build_graph(checkpointer: BaseCheckpointSaver):
    graph = StateGraph(State, context_schema=Deps)
    for step in (compare, extract, search, hold, accept, write, approve, recheck, send):
        graph.add_node(step.__name__, step)
    graph.add_edge(START, "compare")
    graph.add_conditional_edges("compare", unless("decision", "extract"), ["extract", END])
    graph.add_conditional_edges("extract", unless("decision", "search"), ["search", END])
    graph.add_conditional_edges("search", after_search, ["search", "hold", "accept"])
    graph.add_edge("hold", END)
    graph.add_edge("accept", "write")
    graph.add_edge("write", "approve")
    graph.add_conditional_edges("approve", unless("outcome", "recheck"), ["recheck", END])
    graph.add_conditional_edges("recheck", unless("outcome", "send"), ["send", END])
    graph.add_edge("send", END)
    return graph.compile(checkpointer=checkpointer, name="job-change")
