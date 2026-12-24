"""독립 평가(data/eval/holdout)에서 찾은 약점 세 가지: 연차 비교, 문장만 다듬은 공고, 직무 이름 (12/24 형준)"""
import copy

import pytest

from app import data
from app.steps import search as step
from app.steps.compare import posting_duties, relevant, words_match
from app.steps.extract import read_facts, same_facts, unchanged
from app.steps.meaning import Pair, Pairs, SameJob, same_job, same_requirements
from app.steps.tenure import needed_months, spell, worked

TODAY = "2026-12-16"


class Model:
    """정해 둔 답을 돌려주고 물은 글을 남긴다"""

    def __init__(self, *answers):
        self.answers, self.asked = list(answers), []

    def with_structured_output(self, schema):
        return self

    def invoke(self, messages):
        self.asked.append(messages[1][1])
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer


def pairs(*rows):
    return Pairs(pairs=[Pair(before=b, after=a, difference="없음" if same else "다름", kind="문장만" if same else "대상") for b, a, same in rows])


# 1. 연차
@pytest.mark.parametrize(("requirement", "months"), [
    ("데이터 분석 경력 2년 이상", 24), ("2년 이상의 데이터 분석 경력", 24), ("경력 3~7년", 36), ("3년~7년 경력", 36), ("5-10년차", 60),
    ("1년 6개월 이상", 18), ("3년 이상 5년 이하", 36), ("데이터 분석 실무 경험 2년 이상(SQL 활용)", 24),
    ("4년제 대학 졸업", None), ("2024년 졸업", None), ("최근 3년 이내 프로젝트", None), ("경력 3년 이하", None), ("경력 무관", None),
])
def test_needed_months(requirement, months):
    assert needed_months(requirement) == months


def test_worked_counts_months_once():
    assert len(worked("가상회사, 담당, 2022-09 ~ 2024-02", "")) == 18  # 끝난 경력은 시작 달과 끝 달을 모두 센다
    assert len(worked("가상회사, 담당, 2024.03 ~ 현재", TODAY)) == 33
    assert worked("가상회사, 담당, 2024-03 ~ 재직 중", "") is None  # 기준일이 없으면 세지 않는다
    assert len(worked("가, 담당, 2022-01 ~ 2022-12", "") | worked("나, 담당, 2022-07 ~ 2023-06", "")) == 18
    assert (spell(64), spell(24), spell(5)) == ("5년 4개월", "2년", "5개월")


@pytest.mark.parametrize(("requirement", "short"), [
    ("데이터 분석 경력 2년 이상", None),
    ("데이터 분석 경력 4년 이상", 33),  # 리서치 보조로 일한 기간은 데이터 분석 경력으로 세지 않는다
    ("실무 경력 4년 이상", None),  # 무슨 일인지 정하지 않으면 모두 센다(4년 3개월)
    ("실무 경력 5년 이상", 51),
    ("SQL 활용 경력 3년 이상", None),  # 회사 줄로는 알 수 없는 기술은 전체 경력보다 긴지만 본다
    ("SQL 활용 경력 10년 이상", 51),
    ("4년제 대학 졸업", None),
])
def test_short_of_years(requirement, short):
    assert step.short_of_years("U1", requirement, TODAY) == short


def test_short_years_is_hold_with_the_reason():
    state = {"user_id": "U1", "received_at": f"{TODAY}T09:00:00+09:00", "missing": ["데이터 분석 경력 12년 이상", "Tableau 대시보드 구축 경험"]}
    decision = step.hold(state)["decision"]
    assert (decision["action"], decision["rule"]) == ("HOLD", 6)
    assert decision["reason"] == ("경력 자료에 근거가 없습니다. 이런 경험이 있나요? Tableau 대시보드 구축 경험 "
                                  "요건보다 경력이 짧습니다: 데이터 분석 경력 12년 이상 (경력 자료로는 2년 9개월)")


# 2. 문장만 다듬은 공고
@pytest.fixture
def before():
    return read_facts(data.posting("JOB-001", 2))


@pytest.fixture
def reworded(before):
    after = copy.deepcopy(before)
    after["required"][1] = "쿼리를 직접 짜서 데이터를 다뤄 본 분"
    return after


def test_reworded_posting_is_the_same_only_when_every_item_pairs(before, reworded):
    assert not same_facts(before, reworded)  # 규칙만으로는 다르다고 본다
    model = Model(pairs((1, 1, True)))
    assert same_requirements(model, before, reworded)
    assert "쿼리를 직접 짜서" in model.asked[0] and before["required"][0] not in model.asked[0]  # 그대로인 요건은 묻지 않는다
    for answer in (pairs((1, 1, False)), pairs((1, 0, True)), pairs()):  # 두 번 다 같다고 하지 않으면 바뀐 공고다
        model = Model(answer, answer)
        assert same_requirements(model, before, reworded) is False and len(model.asked) == 2


def test_only_the_doubtful_item_is_asked_again():
    old = {"deadline": {"kind": "date", "value": "2027-01-10"}, "required": ["가 작성 경험", "나 작성 경험"], "preferred": []}
    new = old | {"required": ["가를 써 본 분", "나를 써 본 분"]}
    model = Model(pairs((1, 1, True), (2, 2, False)), pairs((1, 1, True)))
    assert same_requirements(model, old, new)
    assert "나 작성" in model.asked[1] and "가 작성" not in model.asked[1]


def test_failure_or_no_model_means_changed(before, reworded):
    for model in (None, Model(RuntimeError("끊김"))):
        assert same_requirements(model, before, reworded) is None
    assert not unchanged(None, before, reworded) and not unchanged(Model(RuntimeError("끊김")), before, reworded)


def test_ai_catches_a_change_the_word_rule_misses(before):
    old, new = copy.deepcopy(before), copy.deepcopy(before)
    old["required"], new["required"] = ["계약서 초안을 검토한 경험"], ["영문 계약서 초안을 검토한 경험"]
    assert unchanged(None, old, new)  # 낱말 규칙은 늘어난 말을 보지 못한다
    assert not unchanged(Model(*[pairs((1, 1, False))] * 2), old, new)
    assert unchanged(Model(), old, copy.deepcopy(old))  # 글자까지 같으면 묻지 않는다


@pytest.mark.parametrize("change", ["deadline", "number", "count", "moved"])
def test_hard_facts_are_never_asked(before, change):
    after = copy.deepcopy(before)
    if change == "deadline":
        after["deadline"] = {"kind": "date", "value": "2027-02-01"}
    elif change == "number":
        after["required"][0] = "3년 이상 분석 일을 해 본 분"
    elif change == "count":
        after["required"].append("발표 자료를 만든 경험")
    else:
        after["preferred"].append(after["required"].pop())
    model = Model()
    assert not same_requirements(model, before, after) and model.asked == []


def test_two_items_cannot_pair_with_one(before):
    old, new = copy.deepcopy(before), copy.deepcopy(before)
    old["required"], new["required"] = ["가 작성 경험", "나 작성 경험"], ["가를 써 본 분", "다를 써 본 분"]
    old["preferred"] = new["preferred"] = []
    assert same_requirements(Model(pairs((1, 1, True), (2, 1, True)), pairs((1, 1, False))), old, new) is False
    assert same_requirements(Model(pairs((1, 2, True), (2, 1, True))), old, new)


# 3. 직무 이름
def test_words_apart_in_the_title():
    assert not relevant("모바일 앱 UX 디자이너 채용", ["모바일 UX"])
    assert words_match("모바일 앱 UX 디자이너 채용", ["모바일 UX"])
    assert not words_match("모바일 게임 테스터", ["모바일 UX"]) and not words_match("아무 공고", ["", " "])


def test_same_job_shows_duties_and_falls_back():
    model = Model(SameJob(reason="같은 일", same=True))
    assert same_job(model, "CS 어드바이저", ["전화 문의 응대"], ["고객 상담"]) is True
    assert "전화 문의 응대" in model.asked[0] and "고객 상담" in model.asked[0]
    assert same_job(None, "CS 어드바이저", [], ["고객 상담"]) is None
    assert same_job(Model(RuntimeError("끊김")), "CS 어드바이저", [], ["고객 상담"]) is None
    assert same_job(Model(), "CS 어드바이저", [], [" "]) is None  # 희망 직무가 없으면 묻지 않는다
    assert posting_duties(data.posting("JOB-009", 1))
