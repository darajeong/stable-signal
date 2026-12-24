"""근거 검색의 공통 입구 (노션 12/15 '검색 함수 모양 정하기').

경력·공고·공시를 모두 이 함수 하나로 찾는다. 결과 모양은 contracts.py의 Evidence와 같다.
검색 방법은 method 인자나 .env의 SEARCH_METHOD로 고른다(기본 keyword).
- keyword: 경력은 지금 그래프가 쓰는 키워드 검색(steps/search.py의 KeywordRetriever).
  공고·공시는 index_postings.py의 문단 조각을 같은 키워드 점수(BM25)로 찾는다(12/16 다라).
  경력과 공고 점수 잣대가 달라 섞어 정렬하면 한쪽이 위로 몰릴 수 있다.
- vector: 노션 12/16 '검색기 하나로 합치기'의 기본 실험. 경력·공고·공시를 한 저장소에서
  OpenAI 임베딩으로 찾는다(vector_search.py). 점수가 같은 잣대라 섞어서 정렬해도 된다.
- hybrid: 경력만. 키워드로 후보를 고르고 벡터 순위를 RRF로 합쳐 다시 줄 세운다(steps/search.py의 HybridRetriever).
  SEARCH_METHOD=hybrid면 그래프의 근거 검색도 이것을 쓴다. 공고·공시는 키워드.

규칙
- user_id 본인 자료와 모두에게 공개된 자료(공고·공시)만 돌려준다. 다른 사용자의 경력은 섞이지 않는다.
- job_id·version을 주면 그 공고 버전의 조각만 돌려준다(개선 실험의 필터). 안 주면 거르지 않는다(기준 실험).
- ref는 출처를 가리키는 고유 이름이다. 경력은 "U1/P-03#2", 공고는 "JOB-001/v2#3", 공시는 "disclosures/<파일>#<문단>" 형식으로 한다.
"""
import math
import os
from functools import cache

from . import data, index_postings
from .contracts import Evidence
from .steps.search import HybridRetriever, KeywordRetriever, tokens

DOC_TYPES = ("career", "posting", "disclosure")
METHODS = ("keyword", "vector", "hybrid")


def search_evidence(
    user_id: str,
    query: str,
    doc_types: list[str],
    job_id: str | None = None,
    version: int | None = None,
    k: int = 3,
    method: str | None = None,
) -> list[Evidence]:
    """query와 가까운 근거를 doc_types에서 찾아 점수 높은 순으로 최대 k개 돌려준다.

    반환: [{"ref", "title", "text", "score"}]
    """
    unknown = [t for t in doc_types if t not in DOC_TYPES]
    if unknown or not doc_types:
        raise ValueError(f"doc_types는 {DOC_TYPES} 중에서 골라야 합니다: {doc_types}")
    method = method or os.environ.get("SEARCH_METHOD") or "keyword"
    if method not in METHODS:
        raise ValueError(f"method는 {METHODS} 중에서 골라야 합니다: {method}")
    if method in ("vector", "hybrid") and not data.is_example_user(user_id):
        method = "keyword"  # 벡터 색인은 서버를 켤 때 예제 사용자로만 만든다. 로그인 계정은 매번 DB에서 읽어 키워드로 찾는다
    if method == "vector":
        from .vector_search import vector_search

        return vector_search().search(user_id, query, doc_types, job_id, version, k)

    found: list[Evidence] = []
    if "career" in doc_types:
        found += _search_career(user_id, query, k, hybrid=method == "hybrid")
    if "posting" in doc_types:
        found += _search_postings(query, job_id, version, k)
    if "disclosure" in doc_types:
        found += _search_disclosures(query, k)
    return sorted(found, key=lambda row: -row["score"])[:k]


def _search_career(user_id: str, query: str, k: int, hybrid: bool = False) -> list[Evidence]:
    expand = hybrid and os.environ.get("SEARCH_EXPAND") == "1"
    docs = (HybridRetriever(user_id=user_id, k=k, expand=expand) if hybrid else KeywordRetriever(user_id=user_id, k=k)).invoke(query)
    return [
        {"ref": d.metadata["ref"], "title": d.metadata["title"], "text": d.page_content, "score": round(d.metadata["score"], 3)}
        for d in docs
    ]


def _search_postings(query: str, job_id: str | None, version: int | None, k: int) -> list[Evidence]:
    rows = [
        row for row in _public_rows("posting")
        if (job_id is None or row["job_id"] == job_id) and (version is None or row["version"] == version)
    ]
    return _rank(rows, query, k)


def search_text(text: str, doc_id: str, query: str, k: int) -> list[Evidence]:
    """글 하나 안에서만 찾는다. 색인에 없는 실제 공고에 쓴다. 문단 이름 규칙은 index_postings와 같다."""
    rows = [{"ref": f"{doc_id}#{page}", "title": doc_id, "text": part} for page, part in enumerate(data.paragraphs(text), start=1)]
    return _rank(rows, query, k)


def _search_disclosures(query: str, k: int) -> list[Evidence]:
    return _rank(_public_rows("disclosure"), query, k)


@cache
def _all_public_rows() -> tuple[dict, ...]:
    """index_postings의 조각을 키워드 검색용 dict로 바꿔 한 번만 만들어 둔다."""
    return tuple(
        {"ref": doc.id, "title": doc.metadata["title"], "text": doc.page_content, **doc.metadata}
        for doc in index_postings.build()
    )


def _public_rows(doc_type: str) -> list[dict]:
    return [row for row in _all_public_rows() if row["doc_type"] == doc_type]


def _rank(rows: list[dict], query: str, k: int) -> list[Evidence]:
    """KeywordRetriever와 같은 BM25 점수로 rows를 매겨 점수가 0보다 큰 것만 최대 k개 돌려준다."""
    if not rows:
        return []
    docs = [tokens(row["text"]) for row in rows]
    average = sum(map(len, docs)) / len(docs) or 1
    scores = [0.0] * len(docs)
    for term in set(tokens(query)):
        matched = sum(term in doc for doc in docs)
        weight = math.log(1 + (len(docs) - matched + 0.5) / (matched + 0.5))
        for i, doc in enumerate(docs):
            count = doc.count(term)
            scores[i] += weight * count * 2.5 / (count + 1.5 * (0.25 + 0.75 * len(doc) / average))
    best = sorted(range(len(docs)), key=lambda i: -scores[i])[:k]
    return [
        {"ref": rows[i]["ref"], "title": rows[i]["title"], "text": rows[i]["text"], "score": round(scores[i], 3)}
        for i in best if scores[i] > 0
    ]
