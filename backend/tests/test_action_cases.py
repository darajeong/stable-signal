"""행동 사례 12개. 아직 구현하지 않은 사례는 xfail로 둔다.

strict=True라서 구현이 끝나 통과하면 오히려 실패로 알려 준다. 그때 아래 목록에서 지우면 된다.
"""
import pytest

from app import data
from tests.conftest import load_cases, play, prepare

TODO_ACTION = {
    "A08": "A: 표현만 다른 요건을 같다고 판단하기",
    "A11": "B: 데이터팀이 한 SQL 추출을 근거에서 빼기",
    "A12": "B: 제품팀이 한 실험 설계를 근거에서 빼기",
}
TODO_EVIDENCE = {
    "A01": "B: '대시보드'로 Looker Studio 경험을 찾게 만들기",
    "A03": "B: 우대 요건의 근거가 없다고 표시하기",
}


def cases(todo: dict[str, str], only_action: bool = False) -> list:
    return [
        pytest.param(
            case, id=case["case_id"],
            marks=[pytest.mark.xfail(reason=todo[case["case_id"]], strict=True)] if case["case_id"] in todo else [],
        )
        for case in load_cases() if not only_action or case["expected_action"] == "ACTION"
    ]


def run_case(service, case):
    job_id = data.events()[case["event_id"]]["job_id"]
    session = prepare(service, case["user_id"], job_id, case["application_status"], case["processed_versions"])
    run = play(service, session, case["user_id"], case["event_id"])
    assert run["status"] != "실패", run["result"]
    return run["result"]


@pytest.mark.parametrize("case", cases(TODO_ACTION))
def test_action(service, case):
    result = run_case(service, case)
    assert (result["decision"]["action"], result["decision"]["rule"]) == (case["expected_action"], case["expected_rule"])
    if "expected_missing" in case:
        assert result["missing"] == case["expected_missing"]
    if "expected_output" in case:
        assert result["draft"]["kind"] == case["expected_output"]


@pytest.mark.parametrize("case", cases(TODO_EVIDENCE, only_action=True))
def test_evidence(service, case):
    result = run_case(service, case)
    refs = {row["ref"] for found in result["evidence"].values() for row in found}
    assert {cite["ref"] for cite in case["career_citations"]} <= refs
    assert result["gaps"] == case.get("expected_gaps", [])
