"""담당 B. 요건마다 내 경력에서 근거를 찾고, 부족하면 다시 검색한다(규칙 6~7)."""
import math
import os
import re
from functools import cache

from langchain_core.callbacks import CallbackManagerForRetrieverRun
from langchain_core.documents import Document
from langchain_core.retrievers import BaseRetriever
from langchain_core.runnables.config import ContextThreadPoolExecutor
from langgraph.runtime import Runtime

from .. import data
from ..contracts import MAX_RESEARCH, Deps, Evidence, State, decide
from .match import matching
from .tenure import as_of, needed_months, spell, worked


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
        # 프로젝트 제목에 있는 낱말도 낱말 하나만큼 더한다. 본문이 이미 걸린 문단에만 더해서,
        # 제목만 겹치는 같은 문서의 다른 문단(배경 설명, 남이 한 일)이 상위 3개를 채우지 않게 한다.
        heads = [set(tokens(_title(row))) for row in rows]
        for term in set(tokens(query)):
            matched = sum(term in head for head in heads)
            weight = math.log(1 + (len(docs) - matched + 0.5) / (matched + 0.5))
            for i, head in enumerate(heads):
                if scores[i] > 0 and term in head:
                    scores[i] += weight
        best = sorted(range(len(docs)), key=lambda i: -scores[i])[:self.k]
        return [
            Document(rows[i]["text"], metadata={"ref": rows[i]["ref"], "title": rows[i]["title"], "score": scores[i]})
            for i in best if scores[i] > 0
        ]


RRF_K = 60  # 순위 합치기(RRF)의 보통 값


class HybridRetriever(BaseRetriever):
    """키워드로 후보를 고르고, 키워드 순위와 벡터 순위를 RRF로 합쳐 다시 줄 세운다(SEARCH_METHOD=hybrid).

    벡터만으로 후보를 더하지 않는다. 키워드가 하나도 겹치지 않으면 비어 있게 두어
    다시 찾기(rewrite)와 HOLD(규칙 6)가 키워드 검색과 똑같이 돈다. 벡터 색인은 예제 사용자만 있다.
    """

    user_id: str
    k: int = 3
    expand: bool = False  # SEARCH_EXPAND=1: 이력서 줄 → 프로젝트 상세 문단 보강

    def _get_relevant_documents(self, query: str, *, run_manager: CallbackManagerForRetrieverRun) -> list[Document]:
        total = len(data.career(self.user_id))
        candidates = KeywordRetriever(user_id=self.user_id, k=total).invoke(query)
        if not candidates:
            return []
        from ..vector_search import vector_search

        vector_rank = {row["ref"]: rank for rank, row in
                       enumerate(vector_search().search(self.user_id, query, ["career"], k=total))}
        scored = []
        for rank, doc in enumerate(candidates):
            ref = doc.metadata["ref"]
            score = 1 / (RRF_K + rank + 1) + (1 / (RRF_K + vector_rank[ref] + 1) if ref in vector_rank else 0)
            scored.append(Document(doc.page_content, metadata={**doc.metadata, "score": score * 100}))
        ranked = sorted(scored, key=lambda d: -d.metadata["score"])
        return (self._expand(ranked, vector_rank) if self.expand else ranked)[:self.k]

    def _expand(self, ranked: list[Document], vector_rank: dict[str, int]) -> list[Document]:
        """보강(부모-자식): 이력서 요약 줄이 잡히면 그 줄이 가리키는 프로젝트의 상세 문단을 바로 뒤에 붙인다.

        이력서 줄은 그대로 둔다(그 줄 자체가 근거일 수 있다, 예: 재직 기간). 상세 문단은 이 검색의 후보 순위,
        후보가 아니면 벡터 순위가 가장 높은 문단을 고른다. 이력서 줄이 키워드 후보를 통과했으므로 근거 사슬은 끊기지 않는다.
        """
        rows = {row["ref"]: row for row in data.career(self.user_id)}
        position = {doc.metadata["ref"]: i for i, doc in enumerate(ranked)}
        order = lambda ref: position.get(ref, len(ranked) + vector_rank.get(ref, len(rows)))
        out, seen = [], set()
        for doc in ranked:
            for item in (doc, self._child(doc, rows, order)):
                if item is not None and item.metadata["ref"] not in seen:
                    seen.add(item.metadata["ref"])
                    out.append(item)
        return out

    def _child(self, doc: Document, rows: dict, order) -> Document | None:
        project = resume_links(self.user_id).get(doc.metadata["ref"])
        if project is None:
            return None
        ref = min((r for r in rows if r.startswith(project + "#")), key=order)
        row = rows[ref]
        return Document(row["text"], metadata={"ref": ref, "title": row["title"], "score": doc.metadata["score"], "via": doc.metadata["ref"]})


LINK_MIN = 0.5  # 이력서 줄의 낱말 조각 중 이만큼은 프로젝트 문서에 있어야 잇는다(회사·기간 줄은 잇지 않는다)


@cache
def resume_links(user_id: str) -> dict[str, str]:
    """이력서 요약 줄 → 같은 일을 적은 프로젝트 문서(예: 'U1/resume#3' → 'U1/P-01'). 모델 없이 낱말 조각 겹침으로 정한다."""
    projects: dict[str, set[str]] = {}
    lines = []
    for row in data.career(user_id):
        doc = row["ref"].rsplit("#", 1)[0]
        if doc.endswith("/resume"):
            lines.append(row)
        else:
            projects.setdefault(doc, set()).update(tokens(f'{row["title"]} {row["text"]}'))
    links = {}
    for line in lines:
        terms = set(tokens(line["text"]))
        if not terms or not projects:
            continue
        doc, words = max(projects.items(), key=lambda item: len(terms & item[1]))
        if len(terms & words) / len(terms) >= LINK_MIN:
            links[line["ref"]] = doc
    return links


def retriever(user_id: str) -> BaseRetriever:
    hybrid = os.environ.get("SEARCH_METHOD") == "hybrid" and data.is_example_user(user_id)
    return _retriever(user_id, hybrid, os.environ.get("SEARCH_EXPAND") == "1")


@cache
def _retriever(user_id: str, hybrid: bool, expand: bool) -> BaseRetriever:
    return HybridRetriever(user_id=user_id, expand=expand) if hybrid else KeywordRetriever(user_id=user_id)


def search_career(user_id: str, query: str) -> list[Evidence]:
    return [
        {"ref": doc.metadata["ref"], "title": doc.metadata["title"], "text": doc.page_content,
         "score": round(doc.metadata["score"], 3)}
        for doc in retriever(user_id).invoke(query)
    ]


GENERIC = re.compile(r"(경험|경력|활용|사용|실무|직접|이상)[^\s(]*")  # 괄호 앞에서 멈춘다: '2년 이상(SQL 활용)'의 SQL을 지우지 않게

# 공고 표현 → 경력 문서에서 같은 일을 가리키는 다른 표현. 세 번째 검색에서만 더한다.
# 예: 공고는 '대시보드'라고 쓰지만 경력에는 'Looker Studio로 한 화면에 모았다'고 적혀 있다(A01).
SYNONYMS = {
    "대시보드": "Looker Studio Tableau 화면",
    "A/B": "실험 그룹 무작위",  # 12/18 4차: A/B 실험 문단은 "무작위로 두 그룹"이라고 쓴다(A04, AI 재확인에서 본 원인)
    "SQL": "쿼리",
    "로그": "방문 이벤트",
    # 12/18: 근거 판정 규칙을 넣으며 더함(data/eval/evidence_rules.md, dev 문항 Q12·Q16·Q20)
    "코호트": "가입 주별",
    "잔존": "재방문 남아",
    "웨어하우스": "BigQuery",
    "CRM": "문자 발송",
    "메시지": "문자",
    # 12/18 2차(confirm에서 본 원인, dev Q06)
    "추출": "조회",
    "조사": "리서치",  # 12/22: 공고 '시장 조사' ← 경력 '데스크 리서치'(data/eval/companies)
    "세분화": "그룹 나눠",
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


# 이력서의 회사·기간 줄("예시리테일, 데이터 분석 담당, 2024-03 ~ 재직 중"). '경력 2년 이상' 같은 요건에만 근거가 된다.
# 경력기술서(resume 문서)에서 쉼표 뒤 기간으로 끝나는 줄만 본다. "2024-03 ~ 2024-06 SQL로 추출했다"처럼
# 본문에 날짜를 쓴 문단이나 프로젝트 문서는 거르지 않는다(다라 #67 리뷰).
HEADER = re.compile(r",\s*\d{4}[-.]\d{2}\s*~\s*(\d{4}[-.]\d{2}|재직\s*중|현재)?\s*$")
YEARS = re.compile(r"\d+\s*년")
# 같은 도구의 영문·한글 이름
TOOL_NAMES = [{"sql", "쿼리"}, {"excel", "엑셀"}, {"python", "파이썬"}, {"tableau", "태블로"}]
# 직무 글 어디에나 나와서 이 말만 겹쳐서는 근거가 안 되는 낱말
COMMON = re.compile(r"(데이터|분석|업무|운영|관리|기반|능력|역량|지식|이해|도구|작성|구축|개발|수행|진행|처리|만든|만들|담당"
                    r"|개선|위한|대한|통한|관련|여러|다양한|고객)")
PARTICLES = r"(으로|에서|에게|하고|하여|해서|과|와|을|를|이|가|은|는|의|에|로|한|해|된|별)"
PARTICLE = re.compile(PARTICLES + "$")


def _has_tool(word: str, text: str, found: set[str]) -> bool:
    """도구 이름이 문단에 있는지. 영문은 낱말째로(R이 Report에 걸리지 않게), 한글은 글자로 찾는다."""
    names = next((group for group in TOOL_NAMES if word in group), {word})
    return any(name in found if name.isascii() else name in text for name in names)


def _alts(text: str, skip: tuple[str, ...] = ()) -> list[str]:
    """text에 든 SYNONYMS 낱말의 다른 표현들. skip(도구 이름)은 뺀다: 'SQL 성능 튜닝'에서 '쿼리'는 핵심어가 아니다."""
    return [alt.lower() for key, alts in SYNONYMS.items()
            if key.lower() in text.lower() and key.lower() not in skip for alt in alts.split()]


def _parts(query: str) -> tuple[list[str], list[str]]:
    """검색어를 도구 이름과 핵심어로 나눈다. 흔한 낱말(경험·활용·데이터·분석 등)과 조사는 뺀다."""
    query = GENERIC.sub(" ", query.lower()).replace("a/b", " ")
    query = re.sub(r"\([a-z0-9 /+#.]*\)", " ", query)  # '고객 의견(VOC)'의 괄호 속 약어는 앞말의 다른 이름이지 도구가 아니다
    tools = re.findall(r"[a-z][a-z0-9+#]*", query)
    words = []
    for word in re.findall(r"[가-힣]+", query):
        if re.fullmatch(PARTICLES, word):
            continue  # 'Python으로'의 '으로'처럼 영문 뒤에 떨어져 나온 조사
        word = PARTICLE.sub("", word) if len(word) > 2 else word
        if any(word in group for group in TOOL_NAMES):
            tools.append(word)
        elif len(word) > 1 and not COMMON.fullmatch(word):
            words.append(word)
    return tools, words


def _title(passage: Evidence) -> str:
    """프로젝트 문서 제목의 핵심어. 흔한 낱말(데이터·분석·고객 등)은 뺀다: '주문 데이터 점검 규칙' → '주문 점검 규칙'.
    경력기술서(resume)의 제목은 '경력기술서'라 핵심어가 아니다."""
    doc = passage["ref"].rsplit("/", 1)[-1].split("#", 1)[0]
    if doc == "resume":
        return ""
    words = re.findall(r"[a-z0-9+#]+|[가-힣]+", (passage.get("title") or "").lower())
    return " ".join(w for w in words if not COMMON.fullmatch(w) and not GENERIC.fullmatch(w))


def _company_line(passage: Evidence) -> bool:
    doc = passage["ref"].rsplit("/", 1)[-1].split("#", 1)[0]  # "U1/resume#1" -> "resume"
    return doc == "resume" and bool(HEADER.search(passage["text"].strip()))


def career_months(user_id: str, requirement: str, today: str) -> int | None:
    """'경력 N년' 요건과 견줄 경력(달). 회사·기간 줄로 세고, 겹친 달은 한 번만 센다. 셀 수 없으면 None(견주지 않는다).

    요건과 같은 일을 한 회사만 센다: '채용 담당자 경력' ← '채용담당자'. 요건에 '데이터 분석'처럼 흔한 말만 있으면 그 말이 든 줄을 센다.
    어느 줄과도 이어지지 않으면('SQL 활용 3년 이상') 전체 경력을 센다. 전체가 모자라면 그 일도 그만큼 했을 수 없다.
    """
    lines = [row for row in data.career(user_id) if _company_line(row)]
    if not lines:
        return None
    common = {word for word in COMMON.findall(GENERIC.sub(" ", requirement)) if len(word) > 1}
    _, words = _parts(requirement)
    same = [row for row in lines if supports(requirement, row)] if words else [row for row in lines if any(w in row["text"] for w in common)]
    months: set[int] = set()
    for row in same or lines:
        counted = worked(row["text"], today)
        if counted is None:
            return None
        months |= counted
    return len(months)


def short_of_years(user_id: str, requirement: str, today: str) -> int | None:
    """요건의 햇수보다 경력이 짧으면 지금까지의 경력(달)을, 아니면 None을 준다."""
    needed = needed_months(requirement)
    months = career_months(user_id, requirement, today) if needed else None
    return months if months is not None and months < needed else None


def supports(query: str, passage: Evidence, requirement: str | None = None) -> bool:
    """본인이 실제로 한 일이고 요건을 정말 뒷받침하는지 문장 단위로 본다(모델 없이 규칙으로).

    1. 다른 팀이 맡은 문장과 앞으로 할 일을 적은 문장은 뺀다(A03, A11, A12).
    2. 회사·기간 줄은 '경력 N년' 요건에만 근거가 된다.
    3. 요건에 도구 이름(SQL, Airflow 등)이 있으면 근거에도 그 도구(또는 다른 이름)가 있어야 한다.
    4. 흔한 낱말을 뺀 핵심어(설계·튜닝·추천 등)가 하나는 겹쳐야 한다. 3을 통과했으면 프로젝트 제목의 낱말도 센다.
    2~4는 '없는 경험에 근거가 붙는' 문제를 막는다(data/eval/evidence_rules.md).
    2~4는 공고 요건 원문(requirement)으로 본다. 다시 검색할 때 더한 다른 표현(대시보드 → Looker Studio Tableau)이
    'Tableau 대시보드' 요건의 도구 목록을 넓히지 않게 하려는 것이다. 요건이 없으면(에이전트 도구 검색) 검색어로 본다.
    """
    sentences = [s for s in re.split(r"(?<=[.!?])\s+", passage["text"]) if s.strip()]
    own = [s for s in sentences if not OTHERS.search(s) and not FUTURE.search(s)]
    text = " ".join(own).lower()
    found = set(tokens(text))
    if len(own) < len(sentences):
        terms = {t for t in tokens(GENERIC.sub(" ", query)) if len(t) > 1}
        if not terms & found:
            return False
    requirement = requirement or query
    if not own or (_company_line(passage) and not YEARS.search(requirement)):
        return False
    tools, words = _parts(requirement)
    if tools and not any(_has_tool(t, text, found) or any(alt in text for alt in _alts(t)) for t in tools):
        return False
    if tools:
        # 도구가 본문에 있으면 주제 낱말은 프로젝트 제목에 있어도 된다: 'SPSS로 설문 분석' ← 제목 '고객 설문 분석' + 본문 'SPSS로 분석'
        text = f"{text} {_title(passage)}"
        found = set(tokens(text))
    if words and not (any(set(tokens(w)) & found for w in words)
                      or any(alt in text for alt in _alts(requirement, skip=tuple(tools)))):
        return False
    return True


def search(state: State, runtime: Runtime[Deps]) -> dict:
    from .verify import confirm, find  # verify가 이 모듈의 YEARS를 쓴다

    attempt = state.get("searches", 0)
    evidence = dict(state.get("evidence", {}))
    facts = state["facts"]
    if no_career(state):
        evidence = {requirement: [] for requirement in facts["required"] + facts["preferred"]}
        return {"evidence": evidence, "searches": MAX_RESEARCH + 1, "missing": facts["required"], "gaps": facts["preferred"],
                "matching": matching(facts, evidence)}
    today = as_of(state)

    def look(requirement: str) -> list[Evidence]:
        if short_of_years(state["user_id"], requirement, today) is not None:
            return []  # 회사·기간 줄이 있어도 햇수가 모자라면 근거가 아니다
        query = rewrite(requirement, attempt)
        found = runtime.context.search(state["user_id"], query)
        passed = [row for row in found if supports(query, row, requirement)]
        kept = confirm(runtime.context.judge, requirement, passed)  # EVIDENCE_JUDGE=1일 때만 묻는다
        if not kept and attempt >= MAX_RESEARCH:  # 마지막 검색에도 없으면 AI가 전체 경력에서 찾는다
            kept = find(runtime.context.finder, requirement, state["user_id"])  # EVIDENCE_FALLBACK=1일 때만
        return kept

    todo = [requirement for requirement in dict.fromkeys(facts["required"] + facts["preferred"]) if not evidence.get(requirement)]
    if data.is_real(state.get("job_id", "")):  # 실제 공고는 요건이 10개 안팎이라 한꺼번에 찾는다(하나씩이면 40~80초)
        with ContextThreadPoolExecutor(max_workers=6) as pool:
            evidence.update(zip(todo, pool.map(look, todo)))
    else:
        evidence.update((requirement, look(requirement)) for requirement in todo)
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
    return "hold" if state["missing"] and not mostly_met(state) else "accept"


def mostly_met(state: State) -> bool:
    """실제 공고는 필수 요건이 5~7개이고 다 갖춘 지원자가 드물다. 절반 이상에 근거가 있으면 진행하고, 빈 요건은 글에 '보완할 점'으로 적는다.
    예시 공고(필수 1~3개)는 규칙 6 그대로 하나라도 비면 보류한다."""
    return data.is_real(state.get("job_id", "")) and len(state["missing"]) * 2 <= len(state["facts"]["required"])


def no_career(state: State) -> bool:
    """실제 공고를 맡긴 로그인 계정에 저장된 경력이 없는지. 12/23부터 화면이 경력을 서버에 넣지 않아 새 계정은 늘 비어 있다."""
    return data.is_real(state.get("job_id", "")) and not data.has_career(state["user_id"])


def hold(state: State) -> dict:
    if no_career(state):
        return decide("HOLD", 6, "저장된 경력이 없어 요건과 맞춰 보지 못했습니다. 공고가 바뀌는지는 매일 아침 확인합니다.", "NO_CAREER")
    short = {r: short_of_years(state["user_id"], r, as_of(state)) for r in state["missing"]}
    asked = [r for r in state["missing"] if short[r] is None]
    reason = [f"경력 자료에 근거가 없습니다. 이런 경험이 있나요? {', '.join(asked)}"] if asked else []
    reason += [f"요건보다 경력이 짧습니다: {r} (경력 자료로는 {spell(months)})" for r, months in short.items() if months is not None]
    return decide("HOLD", 6, " ".join(reason), "INSUFFICIENT_EVIDENCE")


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
    if state.get("missing"):
        total = len(state["facts"]["required"])
        return decide("ACTION", 7, f"필수 요건 {total}개 중 {total - len(state['missing'])}개에 경력 근거가 있습니다. "
                      f"근거가 없는 요건은 '보완할 점'으로 적습니다: {', '.join(state['missing'])}", code)
    return decide("ACTION", 7, "모든 필수 요건에 경력 근거가 있습니다.", code)
