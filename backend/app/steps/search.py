"""담당 B. 요건마다 내 경력에서 근거를 찾고, 부족하면 다시 검색한다(규칙 6~7)."""
import math
import re
from functools import cache

from langchain_core.callbacks import CallbackManagerForRetrieverRun
from langchain_core.documents import Document
from langchain_core.retrievers import BaseRetriever
from langgraph.runtime import Runtime

from .. import data
from ..contracts import MAX_RESEARCH, Deps, Evidence, State, decide


def tokens(text: str) -> list[str]:
    """한글은 두 글자씩, 영문과 숫자는 단어째로 나눈다."""
    result = []
    for word in re.findall(r"[a-z0-9]+|[가-힣]+", text.lower()):
        if re.match(r"[a-z0-9]", word) or len(word) == 1:
            result.append(word)
        else:
            result.extend(word[i:i + 2] for i in range(len(word) - 1))
    return result


class KeywordRetriever(BaseRetriever):
    """임시 구현이자 비교 실험의 출발점: 키워드 점수(BM25)만 쓴다.

    TODO(B): 벡터 검색(기준)과 벡터+키워드 하이브리드(개선)를 만들고 evals/hit_at_3.py로 비교한다.
    """

    user_id: str
    k: int = 3

    def _get_relevant_documents(self, query: str, *, run_manager: CallbackManagerForRetrieverRun) -> list[Document]:
        rows = data.career(self.user_id)  # 본인 경력만 읽는다
        docs = [tokens(row["text"]) for row in rows]
        average = sum(map(len, docs)) / len(docs)
        scores = [0.0] * len(docs)
        for term in set(tokens(query)):
            matched = sum(term in doc for doc in docs)
            weight = math.log(1 + (len(docs) - matched + 0.5) / (matched + 0.5))
            for i, doc in enumerate(docs):
                count = doc.count(term)
                scores[i] += weight * count * 2.5 / (count + 1.5 * (0.25 + 0.75 * len(doc) / average))
        best = sorted(range(len(docs)), key=lambda i: -scores[i])[:self.k]
        return [
            Document(rows[i]["text"], metadata={"ref": rows[i]["ref"], "title": rows[i]["title"], "score": scores[i]})
            for i in best if scores[i] > 0
        ]


@cache
def retriever(user_id: str) -> BaseRetriever:
    return KeywordRetriever(user_id=user_id)


def search_career(user_id: str, query: str) -> list[Evidence]:
    return [
        {"ref": doc.metadata["ref"], "title": doc.metadata["title"], "text": doc.page_content,
         "score": round(doc.metadata["score"], 3)}
        for doc in retriever(user_id).invoke(query)
    ]


def rewrite(requirement: str, attempt: int) -> str:
    """임시 구현: 다시 검색할 때 흔한 낱말을 뺀다. TODO(B): 다른 표현으로 바꿔 검색한다."""
    if attempt == 0:
        return requirement
    return re.sub(r"(경험|경력|활용|사용|실무|직접|이상)\S*", " ", requirement).strip() or requirement


def supports(requirement: str, passage: Evidence) -> bool:
    """임시 구현: 검색에 걸리면 모두 근거로 본다.

    TODO(B): 본인이 실제로 한 일인지 판단한다. "SQL 추출은 데이터팀이 맡았다"는 근거가 아니다(A03, A11, A12).
    """
    return True


def search(state: State, runtime: Runtime[Deps]) -> dict:
    attempt = state.get("searches", 0)
    evidence = dict(state.get("evidence", {}))
    facts = state["facts"]
    for requirement in facts["required"] + facts["preferred"]:
        if not evidence.get(requirement):
            found = runtime.context.search(state["user_id"], rewrite(requirement, attempt))
            evidence[requirement] = [row for row in found if supports(requirement, row)]
    return {
        "evidence": evidence,
        "searches": attempt + 1,
        "missing": [r for r in facts["required"] if not evidence[r]],
        "gaps": [r for r in facts["preferred"] if not evidence[r]],
    }


def after_search(state: State) -> str:
    if not state["missing"]:
        return "accept"
    return "search" if state["searches"] <= MAX_RESEARCH else "hold"


def hold(state: State) -> dict:
    return decide("HOLD", 6, f"경력 자료에 근거가 없습니다. 이런 경험이 있나요? {', '.join(state['missing'])}", "INSUFFICIENT_EVIDENCE")


def accept(state: State) -> dict:
    seen = any(row["application_status"] == state["application_status"] for row in state["history"])
    code = "MATERIAL_CHANGE" if seen else "NEW_RELEVANT_POSTING"
    return decide("ACTION", 7, "모든 필수 요건에 경력 근거가 있습니다.", code)
