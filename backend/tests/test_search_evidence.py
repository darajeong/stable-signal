"""검색 함수 모양 확인 (노션 12/15 '검색 함수 모양 정하기')"""
import pytest

from app.contracts import Evidence
from app.search import search_evidence
from app.steps.search import search_career


def test_career_matches_existing_search():
    """경력 검색은 그래프가 지금 쓰는 search_career와 같은 결과를 낸다."""
    query = "SQL 데이터 분석"
    assert search_evidence("U1", query, ["career"]) == search_career("U1", query)


def test_result_shape_is_evidence():
    rows = search_evidence("U1", "SQL 데이터 분석", ["career"])
    assert rows, "U1 경력에서 근거가 하나는 나와야 한다"
    assert all(set(row) == set(Evidence.__annotations__) for row in rows)
    assert [row["score"] for row in rows] == sorted((row["score"] for row in rows), reverse=True)


def test_k_limits_results():
    assert len(search_evidence("U1", "데이터 분석 SQL 대시보드 실험", ["career"], k=1)) <= 1


def test_only_own_career():
    """다른 사용자의 경력 조각은 나오지 않는다."""
    rows = search_evidence("U2", "SQL 데이터 분석", ["career"], k=10)
    assert all(row["ref"].startswith("U2/") for row in rows)


@pytest.mark.parametrize("doc_types", [[], ["resume"], ["career", "news"]])
def test_unknown_doc_type_is_rejected(doc_types):
    with pytest.raises(ValueError):
        search_evidence("U1", "SQL", doc_types)


@pytest.mark.parametrize("doc_type", ["posting", "disclosure"])
def test_posting_and_disclosure_are_not_built_yet(doc_type):
    """12/16에 공고·공시 검색을 붙이면 이 테스트를 실제 검색 확인으로 바꾼다."""
    with pytest.raises(NotImplementedError):
        search_evidence("U1", "데이터 분석", [doc_type], job_id="JOB-001", version=2)
