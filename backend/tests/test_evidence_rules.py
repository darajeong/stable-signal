"""근거 판단 규칙(supports)과 다시 검색(rewrite, after_search)을 문단 단위로 확인한다.

행동 사례(A01, A03, A11, A12)는 test_action_cases.py가 전체 흐름으로 확인한다.
여기서는 빼면 안 되는 문단을 잘못 빼지 않는지도 함께 본다.
"""
import pytest

from app import data
from app.contracts import MAX_RESEARCH
from app.steps.search import after_search, rewrite, supports


def passage(ref: str) -> dict:
    user = ref.split("/")[0]
    return next(row for row in data.career(user) if row["ref"] == ref)


@pytest.mark.parametrize("ref, query", [
    ("U4/P-03#2", "SQL 실무 경험"),  # SQL 작성과 추출은 데이터팀이 맡았다 (A11)
    ("U4/resume#6", "SQL 사용 경험"),  # SQL 온라인 강의 수강 예정 (A03)
    ("U2/P-03#1", "A/B 테스트를 직접 설계하고 결과를 해석한 경험"),  # 제품팀이 A/B 테스트를 진행했다 (A12)
    ("U2/P-03#2", "A/B 테스트를 직접 설계하고 결과를 해석한 경험"),  # 설계와 판단은 제품팀, 나는 표로 옮겼다 (A12)
])
def test_not_own_work(ref, query):
    assert not supports(query, passage(ref))


@pytest.mark.parametrize("ref, query", [
    ("U1/P-03#2", "SQL 실무 경험"),  # SQL로 추출했다
    ("U1/P-04#2", "A/B 테스트를 직접 설계하고 결과를 해석한 경험"),  # 계획을 직접 세웠다 ('계획'이 있어도 지난 일)
    ("U1/P-03#1", "고객 데이터 분석 경험"),  # 마케팅팀이 요청했다 (요청한 팀은 일을 맡은 팀이 아니다)
    ("U2/P-04#1", "여러 부서와 지표 기준을 합의한 경험"),  # 재무팀이 말하는 (꾸미는 말)
    ("U1/P-05#2", "대시보드 구축 Looker Studio Tableau 화면"),
])
def test_own_work(ref, query):
    assert supports(query, passage(ref))


def test_mixed_paragraph_keeps_own_sentence():
    text = "제품팀이 실험을 진행했다. 나는 결과를 해석해 보고서를 썼다."
    assert supports("결과를 해석한 경험", {"ref": "X", "title": "", "text": text, "score": 1.0})
    assert not supports("실험을 설계한 경험", {"ref": "X", "title": "", "text": text, "score": 1.0})


def test_rewrite_widens_each_attempt():
    assert [rewrite("대시보드 구축 경험", n) for n in range(3)] == [
        "대시보드 구축 경험", "대시보드 구축", "대시보드 구축 Looker Studio Tableau 화면",
    ]


@pytest.mark.parametrize("missing, gaps, searches, step", [
    ([], [], 1, "accept"),
    ([], ["대시보드 구축 경험"], 1, "search"),  # 우대 요건도 다시 찾는다 (A01)
    ([], ["SQL 사용 경험"], MAX_RESEARCH + 1, "accept"),  # 끝까지 없으면 부족한 점으로 표시하고 진행 (A03)
    (["SQL 실무 경험"], [], MAX_RESEARCH, "search"),
    (["SQL 실무 경험"], [], MAX_RESEARCH + 1, "hold"),  # 규칙 6 (A11)
])
def test_after_search(missing, gaps, searches, step):
    assert after_search({"missing": missing, "gaps": gaps, "searches": searches}) == step
