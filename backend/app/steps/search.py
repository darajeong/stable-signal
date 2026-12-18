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
from .match import matching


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


GENERIC = re.compile(r"(경험|경력|활용|사용|실무|직접|이상)\S*")

# 공고 표현 → 경력 문서에서 같은 일을 가리키는 다른 표현. 세 번째 검색에서만 더한다.
# 예: 공고는 '대시보드'라고 쓰지만 경력에는 'Looker Studio로 한 화면에 모았다'고 적혀 있다(A01).
SYNONYMS = {
    "대시보드": "Looker Studio Tableau 화면",
    "A/B": "실험 그룹",
    "SQL": "쿼리",
    "로그": "방문 이벤트",
}


def rewrite(requirement: str, attempt: int) -> str:
    """다시 검색할수록 넓게 찾는다. 0: 원문 → 1: 흔한 낱말(경험·활용 등) 빼기 → 2: 다른 표현 더하기."""
    if attempt == 0:
        return requirement
    core = " ".join(GENERIC.sub(" ", requirement).split()) or requirement
    if attempt == 1:
        return core
    return " ".join([core, *(alt for word, alt in SYNONYMS.items() if word.lower() in requirement.lower())])


# 다른 팀이 맡은 일: "SQL 작성과 추출은 데이터팀이 맡았다", "제품팀이 A/B 테스트를 진행했다"
OTHERS = re.compile(r"[가-힣A-Za-z]+팀(이|에서)\s.*(맡았|담당했|진행했|수행했)")
# 아직 하지 않은 일: "SQL 온라인 강의 수강 예정"
FUTURE = re.compile(r"예정|할 계획")


def supports(query: str, passage: Evidence) -> bool:
    """본인이 실제로 한 일인지 문장 단위로 본다(모델 없이 규칙으로).

    다른 팀이 맡은 문장과 앞으로 할 일을 적은 문장을 빼고, 남은 본인 문장이 검색어와 겹칠 때만 근거로 본다
    (A03, A11, A12). 뺄 문장이 없는 문단은 검색 결과를 그대로 믿는다.
    """
    sentences = [s for s in re.split(r"(?<=[.!?])\s+", passage["text"]) if s.strip()]
    own = [s for s in sentences if not OTHERS.search(s) and not FUTURE.search(s)]
    if len(own) == len(sentences):
        return True
    terms = {t for t in tokens(GENERIC.sub(" ", query)) if len(t) > 1}
    return any(terms & set(tokens(s)) for s in own)


def search(state: State, runtime: Runtime[Deps]) -> dict:
    attempt = state.get("searches", 0)
    evidence = dict(state.get("evidence", {}))
    facts = state["facts"]
    for requirement in facts["required"] + facts["preferred"]:
        if not evidence.get(requirement):
            query = rewrite(requirement, attempt)
            found = runtime.context.search(state["user_id"], query)
            evidence[requirement] = [row for row in found if supports(query, row)]
    return {
        "evidence": evidence,
        "searches": attempt + 1,
        "missing": [r for r in facts["required"] if not evidence[r]],
        "gaps": [r for r in facts["preferred"] if not evidence[r]],
        "matching": matching(facts, evidence),
    }


def after_search(state: State) -> str:
    """필수든 우대든 근거가 빈 요건이 있으면 표현을 바꿔 다시 찾는다. 그래도 필수가 비면 HOLD(규칙 6)."""
    if (state["missing"] or state["gaps"]) and state["searches"] <= MAX_RESEARCH:
        return "search"
    if state.get("event_type") in ("STAGE_CHANGED", "INTERVIEW_EVE", "DISCLOSURE") or state.get("retry"):
        return "accept"  # 사건 5·8·4·2: 근거가 빈 요건은 결과물에 '근거 없음'(재도전은 '보완할 점')으로 적고 보류하지 않는다
    return "hold" if state["missing"] else "accept"


def hold(state: State) -> dict:
    return decide("HOLD", 6, f"경력 자료에 근거가 없습니다. 이런 경험이 있나요? {', '.join(state['missing'])}", "INSUFFICIENT_EVIDENCE")


def accept(state: State) -> dict:
    if state.get("event_type") == "STAGE_CHANGED":
        return decide("ACTION", 7, "서류 합격이고 면접 일정·형식이 있어 면접 패키지를 준비합니다.", "STAGE_DOC_PASSED")
    if state.get("event_type") == "INTERVIEW_EVE":
        return decide("ACTION", 7, "내일 면접이 있고 시간·장소가 정해져 있어 1페이지 브리핑을 준비합니다.", "INTERVIEW_EVE_BRIEFING")
    if state.get("event_type") == "DISCLOSURE":
        found = state["disclosure"]
        return decide("ACTION", 7, f"지원 중인 {found['company']}의 공시 '{found['title']}'가 지원 직무와 관련 있어(점수 {found['score']}) 면접 포인트를 준비합니다.",
                      "DISCLOSURE_RELEVANT")
    if state.get("retry"):
        past = state["retry"]
        return decide("ACTION", 7, f"지난번 {past['company']} '{past['role']}'({past['result']})과 다른 유형의 직무가 열려 재도전 전략을 준비합니다.",
                      "RETRY_NEW_ROLE")
    seen = any(row["application_status"] == state["application_status"] for row in state["history"])
    code = "MATERIAL_CHANGE" if seen else "NEW_RELEVANT_POSTING"
    return decide("ACTION", 7, "모든 필수 요건에 경력 근거가 있습니다.", code)
