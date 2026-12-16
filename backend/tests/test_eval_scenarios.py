"""터미널 시나리오 실행기(evals/scenarios.py)가 모델 없이 정답과 맞는지"""
from evals.scenarios import main


def test_runs_chosen_scenarios_without_model(capsys):
    assert main(["S01", "S02", "S04", "S05"]) == 0
    out = capsys.readouterr().out
    assert "모델 없음" in out
    assert "PASS S02 중복: SILENT DUPLICATE_EVENT" in out
    assert "SCENARIOS: PASS (4/4)" in out


def test_unknown_scenario_fails(capsys):
    assert main(["S99"]) == 1
    assert "없는 시나리오" in capsys.readouterr().out
