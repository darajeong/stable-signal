"""적합도와 프로젝트 순위(steps/match.py), 작성 중 검색 도구의 본인 판단(write.career_search)."""
from app import data
from app.contracts import Deps
from app.steps.match import matching
from app.steps.search import search_career
from app.steps.write import career_search
from tests.conftest import play, prepare


def row(ref: str, score: float = 1.0, title: str = "제목") -> dict:
    return {"ref": ref, "title": title, "text": "", "score": score}


def test_fit_weights_required_twice():
    facts = {"required": ["A", "B"], "preferred": ["C"], "deadline": "x"}
    result = matching(facts, {"A": [row("U1/P-01#1")], "B": [], "C": [row("U1/P-02#1")]})
    assert result["fit"] == {"score": 60, "required": [1, 2], "preferred": [1, 1]}  # (2+1)/(4+1)
    assert result["requirements"] == [
        {"requirement": "A", "kind": "필수", "refs": ["U1/P-01#1"]},
        {"requirement": "B", "kind": "필수", "refs": []},
        {"requirement": "C", "kind": "우대", "refs": ["U1/P-02#1"]},
    ]


def test_projects_ranked_by_requirements_then_score():
    facts = {"required": ["A", "B"], "preferred": ["C"], "deadline": "x"}
    evidence = {
        "A": [row("U1/P-01#1", 5), row("U1/P-02#1", 1), row("U1/resume#1", 9)],
        "B": [row("U1/P-02#2", 1), row("U1/P-02#3", 1)],
        "C": [row("U1/P-03#1", 9)],
    }
    top = matching(facts, evidence)["top_projects"]
    assert [p["project"] for p in top] == ["U1/P-02", "U1/P-01", "U1/P-03"]  # 경력기술서 줄은 프로젝트가 아니다
    assert top[0] == {"project": "U1/P-02", "title": "제목", "requirements": ["A", "B"],
                      "refs": ["U1/P-02#1", "U1/P-02#2", "U1/P-02#3"], "points": 4, "score": 3.0}


def test_top_five_only():
    facts = {"required": ["A"], "preferred": [], "deadline": "x"}
    top = matching(facts, {"A": [row(f"U1/P-0{i}#1", i) for i in range(1, 8)]})["top_projects"]
    assert [p["project"] for p in top] == ["U1/P-07", "U1/P-06", "U1/P-05", "U1/P-04", "U1/P-03"]


def run_result(service, user, event, status="작성 중", done=()):
    session = prepare(service, user, data.events()[event]["job_id"], status, list(done))
    return play(service, session, user, event)["result"]


def test_matching_in_run_result(service):
    result = run_result(service, "U1", "JOB-001-v2", done=[1])  # S01, A01
    assert result["matching"]["fit"] == {"score": 100, "required": [2, 2], "preferred": [1, 1]}
    assert [p["project"] for p in result["matching"]["top_projects"]][:2] == ["U1/P-03", "U1/P-05"]


def test_matching_on_hold_shows_missing_requirement(service):
    result = run_result(service, "U4", "JOB-001-v2", done=[1])  # A11
    assert result["decision"]["action"] == "HOLD"
    sql = next(r for r in result["matching"]["requirements"] if r["requirement"] == "SQL 실무 경험")
    assert sql["refs"] == []
    assert result["matching"]["fit"]["required"] == [1, 2]


def test_s07_gold_projects_in_top_five(service):
    """평가 시트 S07의 정답 근거 프로젝트(P-04, P-06, P-01)가 TOP5에 든다."""
    result = run_result(service, "U1", "JOB-003-v1")
    top = {p["project"] for p in result["matching"]["top_projects"]}
    assert {"U1/P-04", "U1/P-06", "U1/P-01"} <= top


def test_writer_search_tool_drops_other_teams_work():
    deps = Deps(search=search_career, invalid_reason=lambda _: None, send=lambda *_: None)
    refs = {r["ref"] for r in career_search(deps, "U4", "SQL 실무 경험")}
    assert "U4/P-03#2" not in refs and "U4/resume#6" not in refs
    assert {r["ref"] for r in career_search(deps, "U1", "SQL 실무 경험")} == {"U1/P-03#2"}
