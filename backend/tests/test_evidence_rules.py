"""근거 판단 규칙(supports)과 다시 검색(rewrite, after_search)을 문단 단위로 확인한다.

행동 사례(A01, A03, A11, A12)는 test_action_cases.py가 전체 흐름으로 확인한다.
여기서는 빼면 안 되는 문단을 잘못 빼지 않는지도 함께 본다.
"""
import pytest

from app import data
from app.contracts import MAX_RESEARCH
from app.steps.search import after_search, rewrite, search_career, supports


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
    ("U2/P-04#1", "완료 건수 기준을 맞춘 경험"),  # 재무팀이 말하는 (꾸미는 말, 다른 팀이 맡은 일이 아니다)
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


@pytest.mark.parametrize("user, query", [
    ("U1", "Airflow로 데이터 파이프라인을 운영한 경험"),  # 회사·기간 줄과 '데이터'만 겹쳤다
    ("U1", "SQL 쿼리 성능을 튜닝한 경험"),  # SQL은 있지만 튜닝한 적은 없다
    ("U2", "Kubernetes 운영 경험"),  # '운영 지표 화면'의 '운영'만 겹쳤다
    ("U4", "데이터 엔지니어링 팀을 이끈 경험"),
    ("U1", "리테일 미디어 또는 커머스 플랫폼 광고 경험"),  # 회사 이름 '예시리테일'은 근거가 아니다 (A23)
    ("U2", "Python으로 머신러닝 모델을 만든 경험"),  # 'Python으로'의 조사 '으로'는 핵심어가 아니다
])
def test_absent_experience_gets_no_evidence(user, query):
    from app.steps.search import search_career
    assert not [row for row in search_career(user, query) if supports(query, row)]


def test_company_line_counts_only_for_years():
    line = passage("U1/resume#1")  # 예시리테일, 데이터 분석 담당, 2024-03 ~ 재직 중
    assert supports("데이터 분석 경력 2년 이상", line)
    assert not supports("데이터 분석 경험", line)


def test_dates_in_project_text_are_not_company_lines():
    # 로그인 계정은 본문에 기간을 같이 쓸 수 있다. 쉼표 뒤 기간으로 끝나는 줄만 회사·기간 줄로 본다(다라 #67 리뷰).
    body = {"ref": "X/P-01#1", "title": "", "score": 1.0,
            "text": "2024-03 ~ 2024-06 SQL로 주문 데이터를 추출해 월별 매출 표를 만들었다."}
    assert supports("SQL 실무 경험", body)
    # 프로젝트 문서는 끝에 기간을 붙여 써도 회사·기간 줄이 아니다. 회사·기간 줄은 resume 문서에서만 본다.
    dated = {"ref": "X/P-02#1", "title": "", "score": 1.0, "text": "SQL로 주문 데이터를 추출해 월별 매출 표를 만듦, 2024-03 ~ 2024-06"}
    assert supports("SQL 실무 경험", dated)
    pasted = {"ref": "X/resume#1", "title": "", "score": 1.0, "text": "예시회사, 데이터 분석가, 2023.01 ~ 2024.06"}
    assert not supports("데이터 분석 경험", pasted)
    assert supports("데이터 분석 경력 1년 이상", pasted)


@pytest.mark.parametrize("ref, query", [
    ("U1/P-01#2", "Python 활용 경험"),
    ("U1/P-01#1", "Excel 파일 취합 경험"),  # 엑셀 = Excel
    ("U1/P-03#2", "SQL 실무 경험"),
])
def test_tool_names_match_in_either_language(ref, query):
    assert supports(query, passage(ref))


def test_requirement_tool_is_not_widened_by_synonyms():
    # 세 번째 검색어에는 '대시보드 → Looker Studio Tableau 화면'이 붙는다. 그래도 요건의 도구(Tableau)는 있어야 한다.
    query = rewrite("Tableau 대시보드 구축 경험", 2)
    assert "looker" in query.lower()
    assert not supports(query, passage("U1/P-05#2"), "Tableau 대시보드 구축 경험")  # U1은 Looker Studio만 썼다
    assert supports(query, passage("U2/P-05#2"), "Tableau 대시보드 구축 경험")


def test_abbreviation_in_brackets_is_not_a_tool():
    assert supports("고객 의견(VOC)을 주제별로 분류한 경험", passage("U1/P-02#2"))


def test_project_title_counts_when_the_tool_is_in_the_text():
    # U4/P-02 '고객 설문 분석': 본문은 'SPSS로 분석', '설문'은 제목에만 있다(E93).
    assert supports("SPSS로 설문 데이터를 분석한 경험", passage("U4/P-02#2"))
    # 도구가 없는 요건은 제목만으로 통과하지 않는다: 같은 문서의 배경 문단이 줄줄이 근거가 되지 않게
    assert not supports("설문 조사 기획 경험", {**passage("U4/P-02#2"), "text": "응답 840건을 비교했다."})
    # 도구는 본문에 있어야 한다. 제목의 낱말이 도구를 대신하지 않는다
    assert not supports("Tableau로 설문 결과를 시각화한 경험", passage("U4/P-02#2"))


def test_common_title_words_do_not_lift_other_projects():
    # '주문 데이터 점검 규칙'의 '데이터'는 흔한 낱말이라 '데이터 분석 경력' 검색에서 P-07을 끌어올리지 않는다(S01 top_projects)
    found = [row["ref"] for row in search_career("U1", "데이터 분석 경력 2년 이상")]
    assert "U1/P-07#2" not in found
