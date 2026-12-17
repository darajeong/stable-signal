"""판단·효율 측정(evals/judgment.py)의 '기본' 방식이 근거 검색만 PR #18 이전으로 바꾸고 되돌리는지 확인한다."""
from app.steps import search
from evals.judgment import variant

OTHER_TEAM = {"text": "SQL 작성과 추출은 데이터팀이 맡았다. 나는 요청서 양식을 만들었다."}


def test_base_counts_other_team_work_and_restores():
    before = search.rewrite, search.supports
    assert not search.supports("SQL", OTHER_TEAM)  # 개선: 다른 팀이 한 일은 근거가 아니다
    with variant("기본"):
        assert search.supports("SQL", OTHER_TEAM)  # 기본: 검색에 걸리면 모두 근거
        assert search.rewrite("대시보드 구축 경험", 2) == "대시보드 구축"  # 다른 표현을 더하지 않는다
    assert (search.rewrite, search.supports) == before


def test_base_cases_match_known_failures(service):
    """기본 방식이면 A11은 ACTION(틀림), 개선이면 HOLD(정답)."""
    from tests.conftest import load_cases
    from tests.test_action_cases import run_case

    a11 = next(case for case in load_cases() if case["case_id"] == "A11")
    with variant("기본"):
        assert run_case(service, a11)["decision"]["action"] == "ACTION"
    assert run_case(service, a11)["decision"]["action"] == "HOLD"
