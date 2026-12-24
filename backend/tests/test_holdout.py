"""독립 평가 시험지(data/eval/holdout)가 얼린 그대로인지 본다. 점수는 여기서 보지 않는다.

점수를 테스트로 걸면 코드를 이 시험지에 맞추게 되어 독립 평가가 아니게 된다. 채점: python -m evals.holdout
"""
from collections import Counter

import pytest

from evals import holdout

SECOND = holdout.HERE.parents[2] / "data" / "eval" / "holdout2"


@pytest.mark.parametrize("folder", [holdout.ROOT, SECOND], ids=["holdout", "holdout2"])
def test_exam_is_exactly_what_was_frozen(monkeypatch, folder):
    monkeypatch.setattr(holdout, "ROOT", folder)
    monkeypatch.setattr(holdout, "RUNS", folder / "runs")
    assert holdout.changed() == []


def test_second_exam_has_new_jobs_and_both_sides(monkeypatch):
    first = {p["job"] for p in holdout.load("author.json")["people"]}
    monkeypatch.setattr(holdout, "ROOT", SECOND)
    assert not first & {p["job"] for p in holdout.load("author.json")["people"]}
    cases, questions = holdout.exam()
    kinds = Counter(c["case_id"].split("-", 1)[1] for c in cases)
    assert (len(cases), len(questions)) == (128, 63)
    assert all(kinds[name] >= 7 for both in holdout.PAIRS.values() for name in both)
    for q in questions:
        assert bool(q["gold"]) == q["has"] and set(q["gold"]) <= holdout.paragraphs(q["user_id"]).keys(), q["id"]


@pytest.mark.parametrize(("action", "rule", "right"), [("ACTION", 7, True), ("HOLD", 6, True), ("SILENT", 4, False), ("HOLD", 5, False)])
def test_a_real_change_must_be_told(action, rule, right):
    case = {"case_id": "U1-살짝바뀜", "group": "뜻", "expected_action": "알림", "expected_rule": None, "reason": "가 → 나"}
    row = holdout.check_case(case, {"result": {"decision": {"action": action, "rule": rule}}})
    assert (not row["wrong"]) == right


def test_a_changed_question_is_noticed(monkeypatch):
    files = holdout.exam_files()
    monkeypatch.setattr(holdout, "exam_files", lambda: files | {"cases.jsonl": "바뀐 지문"})
    assert holdout.changed() == ["cases.jsonl"]


def test_every_answer_is_in_the_exam():
    cases, questions = holdout.exam()
    users = {f"U{n}" for n in range(1, 9)}
    assert (len(cases), len(questions)) == (103, 63)
    assert {c["user_id"] for c in cases} == {q["user_id"] for q in questions} == users
    assert Counter(q["user_id"] for q in questions if q["has"]) == dict.fromkeys(users, 4)
    for q in questions:
        assert bool(q["gold"]) == q["has"], q["id"]
        assert set(q["gold"]) <= holdout.paragraphs(q["user_id"]).keys(), q["id"]


def test_new_people_are_not_in_the_service_data():
    from app import data

    mine = {event["job_id"] for event in data.events().values()}
    assert not mine & {case["event_id"].rsplit("-", 1)[0] for case in holdout.exam()[0]}


def test_saved_answers_can_be_used_again_without_a_model():
    from pydantic import BaseModel

    class Reply(BaseModel):
        refs: list[str]

    class Model:
        calls = 0

        def with_structured_output(self, schema):
            return self

        def invoke(self, messages):
            self.calls += 1
            return {"refs": [f"답 {self.calls}"]}

    def ask(answers):
        judge = answers.of("U1-새공고").with_structured_output(Reply)
        return [judge.invoke([("human", "같은 질문")]) for _ in range(2)]

    live = holdout.Answers(Model())
    assert ask(live) == ask(holdout.Answers(rows=live.rows)) == [{"refs": ["답 1"]}, {"refs": ["답 2"]}]
    empty = holdout.Answers()
    with pytest.raises(LookupError):
        ask(empty)
    assert len(empty.lost) == 1
