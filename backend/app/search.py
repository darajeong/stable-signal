"""근거 검색의 공통 입구 (노션 12/15 '검색 함수 모양 정하기').

경력·공고·공시를 모두 이 함수 하나로 찾는다. 결과 모양은 contracts.py의 Evidence와 같다.
- career: 지금 있는 경력 검색(steps/search.py의 KeywordRetriever)을 그대로 쓴다.
- posting, disclosure: 아직 비어 있다. TODO(A): 12/16에 공고·공시 색인과 검색기를 붙인다.

규칙
- user_id 본인 자료와 모두에게 공개된 자료(공고·공시)만 돌려준다. 다른 사용자의 경력은 섞이지 않는다.
- job_id·version을 주면 그 공고 버전의 조각만 돌려준다(개선 실험의 필터). 안 주면 거르지 않는다(기준 실험).
- ref는 출처를 가리키는 고유 이름이다. 경력은 "U1/P-03#2", 공고는 "JOB-001/v2#3", 공시는 "disclosures/<파일>#<문단>" 형식으로 한다.
"""
from .contracts import Evidence
from .steps.search import KeywordRetriever

DOC_TYPES = ("career", "posting", "disclosure")


def search_evidence(
    user_id: str,
    query: str,
    doc_types: list[str],
    job_id: str | None = None,
    version: int | None = None,
    k: int = 3,
) -> list[Evidence]:
    """query와 가까운 근거를 doc_types에서 찾아 점수 높은 순으로 최대 k개 돌려준다.

    반환: [{"ref", "title", "text", "score"}]
    """
    unknown = [t for t in doc_types if t not in DOC_TYPES]
    if unknown or not doc_types:
        raise ValueError(f"doc_types는 {DOC_TYPES} 중에서 골라야 합니다: {doc_types}")

    found: list[Evidence] = []
    if "career" in doc_types:
        found += _search_career(user_id, query, k)
    if "posting" in doc_types:
        found += _search_postings(query, job_id, version, k)
    if "disclosure" in doc_types:
        found += _search_disclosures(query, k)
    return sorted(found, key=lambda row: -row["score"])[:k]


def _search_career(user_id: str, query: str, k: int) -> list[Evidence]:
    docs = KeywordRetriever(user_id=user_id, k=k).invoke(query)
    return [
        {"ref": d.metadata["ref"], "title": d.metadata["title"], "text": d.page_content, "score": round(d.metadata["score"], 3)}
        for d in docs
    ]


def _search_postings(query: str, job_id: str | None, version: int | None, k: int) -> list[Evidence]:
    raise NotImplementedError("TODO(A): 공고 검색은 12/16에 만든다.")


def _search_disclosures(query: str, k: int) -> list[Evidence]:
    raise NotImplementedError("TODO(A): 공시 검색은 12/16에 만든다.")
