"""비교 스크립트의 결과물 점검(evals/compare_single.check)"""
from evals.compare_single import check


def test_check_counts_refs_and_posting_changes():
    text = "## 공고에서 달라진 점\n- SQL 요건이 우대에서 필수로 바뀜\n- 마감 2026-12-28\nSQL로 추출했다. [U1/P-03#2] [U9/P-01#1]"
    result = check(text, {"U1/P-03#2"})
    assert result["refs"] == 2
    assert result["bad_refs"] == ["U9/P-01#1"]
    assert result["sql_required"] and result["deadline"]


def test_check_misses_when_changes_absent():
    result = check("고객 분석 경험 [U1/P-03#2]", {"U1/P-03#2"})
    assert not result["sql_required"] and not result["deadline"] and result["bad_refs"] == []
