"""행동 사례(A01~A12 공고 도착, A13~A30 사건 2~8). 아직 구현하지 않은 사례는 xfail로 둔다.
근거 검사(test_evidence)는 경력 근거를 쓰는 ACTION만 본다. 사건 7 체크리스트(A26)는 경력을 인용하지 않는다.

strict=True라서 구현이 끝나 통과하면 오히려 실패로 알려 준다. 그때 아래 목록에서 지우면 된다.
"""
import pytest

from app import data
from tests.conftest import load_cases, play, prepare

TODO_ACTION: dict[str, str] = {}  # 12/16: A08(다라 #19)과 A11·A12(형준 #18)까지 모두 통과
TODO_EVIDENCE: dict[str, str] = {}


def cases(todo: dict[str, str], only_action: bool = False) -> list:
    return [
        pytest.param(
            case, id=case["case_id"],
            marks=[pytest.mark.xfail(reason=todo[case["case_id"]], strict=True)] if case["case_id"] in todo else [],
        )
        for case in load_cases() if not only_action or (case["expected_action"] == "ACTION" and "career_citations" in case)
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
    assert (result.get("gaps") or []) == case.get("expected_gaps", [])  # 사건 3·6은 요건 빈칸(gaps)을 따로 세지 않는다
