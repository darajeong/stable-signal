"""검색 함수 모양 확인 (노션 12/15 '검색 함수 모양 정하기')"""
import re

import pytest

from app import data, index_postings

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


def test_posting_search_finds_requirement():
    """job_id·version을 주면 그 공고 버전의 조각만 나온다(개선 실험의 필터)."""
    rows = search_evidence("U1", "SQL 실무 경험", ["posting"], job_id="JOB-001", version=2)
    assert rows and rows[0]["ref"] == "JOB-001/v2#11"
    assert rows[0]["text"] == "SQL 실무 경험"
    assert all(row["ref"].startswith("JOB-001/v2#") for row in rows)
    assert all(set(row) == set(Evidence.__annotations__) for row in rows)


def test_posting_search_without_filter_spans_postings():
    """job_id를 안 주면 거르지 않는다(기준 실험). 여러 공고·버전이 섞여 나온다."""
    rows = search_evidence("U1", "SQL 실무 경험", ["posting"], k=10)
    assert len({row["ref"].split("#")[0] for row in rows}) > 1


def test_posting_job_filter_without_version():
    rows = search_evidence("U1", "SQL 실무 경험", ["posting"], job_id="JOB-001", k=10)
    assert rows and all(row["ref"].startswith("JOB-001/") for row in rows)


def test_disclosure_search():
    rows = search_evidence("U1", "회원 데이터 플랫폼 구축", ["disclosure"])
    assert rows and rows[0]["ref"].startswith("disclosures/D-001_related#")
    assert all(re.fullmatch(r"disclosures/D-\d{3}_\w+#\d+", row["ref"]) for row in rows)


def test_posting_and_disclosure_do_not_leak_career():
    """공고·공시만 골랐으면 경력 조각은 나오지 않는다."""
    rows = search_evidence("U1", "SQL 데이터 분석", ["posting", "disclosure"], k=20)
    assert rows and not any(row["ref"].startswith("U") for row in rows)


def test_posting_ref_matches_paragraph_rule():
    """ref 번호는 data.paragraphs() 순서와 같다(경력 ref와 같은 규칙)."""
    raw = (data.DATA / "jobs" / "JOB-001" / "v2.md").read_text(encoding="utf-8")
    expected = data.paragraphs(raw)
    rows = [doc for doc in index_postings.posting_chunks() if doc.id.startswith("JOB-001/v2#")]
    assert [doc.page_content for doc in rows] == expected
    assert rows[-1].id == f"JOB-001/v2#{len(expected)}"


def test_tool_in_parentheses_survives():
    """'이상(SQL'이 통째로 지워지면 SQL과 상관없는 문단이 근거로 붙는다(작업표 33 K07)."""
    from app.steps.search import rewrite, supports

    requirement = "데이터 분석 실무 경험 2년 이상(SQL 활용)"
    assert "SQL" in rewrite(requirement, 1)
    row = {"ref": "U1/P-04#3", "title": "댓글 분석", "score": 1.0}
    assert not supports(requirement, {**row, "text": "댓글 4만 건을 분석해 주제별 리포트를 공개했다."})
    assert supports(requirement, {**row, "text": "SQL로 구매 로그를 추출해 분석했다."})


def test_market_survey_matches_research():
    from app.steps.search import rewrite, supports

    row = {"ref": "U1/P-09#2", "title": "동남아 OTT 시장 조사", "score": 1.0, "text": "6개국 데스크 리서치와 현지 파트너 인터뷰를 했다."}
    assert "리서치" in rewrite("시장 조사", 2) and supports("시장 조사", row)
