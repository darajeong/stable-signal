"""이력 찾기(app/career_history.py): 제목을 붙여 나누고, 적힌 것만 남기고, 같은 학교와 회사는 하나로 합친다."""
from unittest.mock import Mock

import pytest
from pydantic import ValidationError

from app import career_history as ch
from app import site_ai

CV = """Education
Gana University (2010.03 – 2015.08)
B.A. in History (3.6 / 4.3)
Professional Development
가나과학원 | 데이터 과정
2024.09.02 – 2024.12.20 수강 중
Experience
Mirae Retail Korea
Senior Manager
2016.09 – 2023.11

Project Experience
## 라마바 코리아 캠페인 분석
라마바 코리아
2018.02 – 2018.05
- 매체별 효과를 비교"""
INFO = """학력사항
고등학교 | 2007년 03월 입학 ~ 2010년 02월 졸업 | 인문계
대학교 | 2010년 03월 입학 ~ 2016년 02월 졸업 | History | 3.574 / 4.3
경력사항
미래리테일코리아
2016-09-05 ~ 2021-10-29
영업본부 / 사원"""
DOCS = [{"id": "cv", "title": "경력기술서", "kind": "경력기술서", "text": CV}, {"id": "info", "title": "학력사항.docx", "text": INFO}]


def numbers() -> dict[str, int]:
    """모델에게 보여 준 조각 번호. 두 자료가 짧아서 모든 조각이 보인다."""
    rows = ch.find(ch.HistoryBody(documents=DOCS))
    return {f"{row['doc_id']}:{row['where'].split(' > ')[0]}": n for n, row in enumerate(rows, start=101)}


def run(**seen):
    model = Mock()
    model.with_structured_output.return_value.invoke.return_value = {"schools": [], "companies": [], "courses": [], "certificates": [], "activities": [], "skills": [], **seen}
    return site_ai.run("history", ch.HistoryBody(documents=DOCS), model, 0), model


@pytest.fixture(autouse=True)
def keyword_only(monkeypatch):
    monkeypatch.setenv("RAG_EMBEDDINGS", "0")


def school(ref, same, name="", start="", end="", **more):
    return {"refs": [ref], "same": same, "name": name, "level": "대학교", "major": "", "start": start, "end": end, "gpa": "", "scale": "", **more}


def company(ref, same, name, start="", end="", team="", kind="다닌 회사"):
    return {"refs": [ref], "same": same, "name": name, "team": team, "start": start, "end": end, "kind": kind}


def test_chunks_keep_the_heading_they_were_under():
    rows = ch.chunks(ch.Source(**DOCS[0]))
    where = {row["text"].splitlines()[0]: row["title"] for row in rows}
    assert where["Mirae Retail Korea"] == "경력기술서 > Experience"
    assert where["라마바 코리아"] == "경력기술서 > Project Experience > 라마바 코리아 캠페인 분석"


def test_long_paragraph_is_cut_with_one_line_repeated():
    lines = [f"{n}번째 줄 " + "가" * 60 for n in range(40)]
    rows = ch.chunks(ch.Source(id="a", title="글", text="\n".join(lines)))
    assert len(rows) > 2 and all(len(row["text"]) < 1000 for row in rows)
    assert rows[1]["text"].splitlines()[0] == rows[0]["text"].splitlines()[-1]


def test_every_document_is_searched_so_a_long_one_does_not_push_out_a_resume():
    long = "\n\n".join(f"## 수업 {n}\n대학교 전공 학위 학점 회사 경력 과정 수료 이야기 {n} " + "나" * 300 for n in range(200))
    rows = ch.find(ch.HistoryBody(documents=[{"id": "note", "title": "노트", "text": long[:79_000]}, *DOCS]))
    assert {"cv", "info"} <= {row["doc_id"] for row in rows} and sum(len(row["text"]) for row in rows) <= ch.SHOW


def test_same_school_and_company_in_two_documents_become_one():
    at = numbers()
    made, model = run(
        schools=[school(at["cv:Education"], 1, "Gana University", "2010-03", "2015-08", major="B.A. in History", gpa="3.6", scale="4.3"),
                 school(at["info:학력사항"], 7, "대학교", "2010-03", "2016-02", major="History", gpa="3.574", scale="4.3"),
                 school(at["info:학력사항"], 8, "", "2007-03", "2010-02", major="인문계", level="고등학교")],
        companies=[company(at["cv:Experience"], 1, "Mirae Retail Korea", "2016-09", "2023-11", "Senior Manager"),
                   company(at["info:경력사항"], 2, "미래리테일코리아", "2016-09", "2021-10", "영업본부 / 사원"),
                   company(at["cv:Project Experience"], 3, "라마바 코리아", "2018-02", "2018-05", kind="고객사나 프로젝트")],
        courses=[{"refs": [at["cv:Professional Development"]], "same": 1, "name": "가나과학원 | 데이터 과정", "start": "2024-09", "end": "2024-12", "status": "수강 중"}])
    first, high = made["schools"]
    assert (first["name"], first["start"], first["end"], first["gpa"], first["sources"]) == ("Gana University", "2010-03", "2015-08", "3.6", ["경력기술서", "학력사항.docx"])
    assert first["differs"] == [{"field": "끝", "values": ["2015.08", "2016.02"]}] and first["check"] == ""  # 3.6와 3.574, 더 자세히 적은 전공은 다른 값이 아니다
    assert high["name"] == "" and "고등학교" in high["check"]
    assert [(c["name"], c["team"], c["differs"][0]["values"]) for c in made["companies"]] == [("Mirae Retail Korea", "Senior Manager", ["2023.11", "2021.10"])]
    assert [(c["name"], c["status"]) for c in made["courses"]] == [("가나과학원 데이터 과정", "수강 중")]
    shown = [call.args[0][1][1] for call in model.with_structured_output.return_value.invoke.call_args_list]
    assert any("(자리: Project Experience > 라마바 코리아 캠페인 분석)" in text for text in shown)


def test_what_is_not_written_in_the_cited_part_is_dropped():
    at = numbers()
    made, _ = run(
        schools=[school(at["cv:Education"], 1, "없는대학교", "2005-03", "2015-08", gpa="4.3"), school(999, 2, "Gana University")],
        companies=[company(at["cv:Experience"], 1, "없는회사", "2016-09")],
        courses=[{"refs": [at["cv:Professional Development"]], "same": 1, "name": "데이터 과정", "start": "", "end": "", "status": ""}])
    assert made["schools"] == [] and made["companies"] == [] and made["courses"] == []  # 기간도 수료 여부도 없는 과정은 수업 제목일 때가 많다


def test_a_client_inside_another_job_is_asked_about():
    at = numbers()
    made, _ = run(companies=[company(at["cv:Experience"], 1, "Mirae Retail Korea", "2016-09", "2023-11"), company(at["cv:Project Experience"], 2, "라마바 코리아", "2018-02", "2018-05")])
    assert [(c["name"], bool(c["check"])) for c in made["companies"]] == [("라마바 코리아", True), ("Mirae Retail Korea", False)]


def test_months_are_read_however_they_are_written():
    assert [ch._month("2018-04", text) for text in ("2018년 4월", "2018-04-16", "18.04", "Apr 2018", "2018.05", "2018.041")] == ["2018-04"] * 4 + ["", ""]
    assert ch._month("현재", "2018.04 ~ 재직 중") == "현재" and ch._month("현재", "2018.04 ~ 2019.01") == ""


def test_too_much_text_is_refused():
    with pytest.raises(ValidationError):
        ch.HistoryBody(documents=[{"id": f"d{n}", "title": "글", "text": "가" * 80_000} for n in range(4)])


TAIL = """Certificates
* 가나데이터 개발자 – 가나데이터진흥원 (2021.05.14)
* 다라분석 2급 – 다라협회 (2020.11)
* 다라분석 1급 – 다라협회 (2021.05.29)
Activities
* Campus Tour Guide (2011.03 – 2011.12)
* 라마 지역 서포터즈 (2012.09 – 2013.02)
Skills
Data Analysis
* SQL
* Python
Office
* Word"""
LIST = "자격증\n가나데이터 개발자 / 2021년 05월 15일\n보유 기술\nSQL, Python, 포토샵"


def tail(**seen):
    documents = [{"id": "cv", "title": "경력기술서", "kind": "경력기술서", "text": TAIL}, {"id": "info", "title": "이력서", "text": LIST}]
    at = {f"{row['doc_id']}:{row['where']}": n for n, row in enumerate(ch.find(ch.HistoryBody(documents=documents), queries=ch.TAIL_QUERIES), start=101)}
    model = Mock()
    model.with_structured_output.return_value.invoke.return_value = {"schools": [], "companies": [], "courses": [], "certificates": [], "activities": [], "skills": [], **{k: v(at) for k, v in seen.items()}}
    return ch.history(ch.HistoryBody(documents=documents), model)


def cert(ref, same, name, issuer="", date=""):
    return {"refs": [ref], "same": same, "name": name, "issuer": issuer, "date": date}


def test_certificates_keep_issuer_and_day_and_similar_names_stay_apart():
    made = tail(certificates=lambda at: [
        cert(at["cv:Certificates"], 1, "가나데이터 개발자", "가나데이터진흥원", "2021-05-14"), cert(at["cv:Certificates"], 1, "다라분석 2급", "다라협회", "2020-11-30"),
        cert(at["cv:Certificates"], 1, "다라분석 1급", "없는 협회", "2021-05-29"), cert(at["info:자격증"], 1, "가나데이터 개발자", "", "2021-05-15"), cert(at["info:자격증"], 9, "없는 자격증")])
    assert [(c["name"], c["issuer"], c["date"]) for c in made["certificates"]] == [
        ("가나데이터 개발자", "가나데이터진흥원", "2021-05-14"), ("다라분석 2급", "다라협회", "2020-11"), ("다라분석 1급", "", "2021-05-29")]  # 적히지 않은 날과 기관은 비운다
    assert made["certificates"][0]["differs"] == [{"field": "취득일", "values": ["2021.05.14", "2021.05.15"]}]


def test_activities_keep_their_order_and_skills_are_listed_once():
    made = tail(
        activities=lambda at: [{"refs": [at["cv:Activities"]], "same": 1, "name": "Campus Tour Guide", "start": "2011-03", "end": "2011-12"},
                               {"refs": [at["cv:Activities"]], "same": 2, "name": "라마 지역 서포터즈", "start": "2012-09", "end": "2013-02"}],
        skills=lambda at: [{"refs": [at["cv:Skills"]], "name": "Data Analysis", "items": ["SQL", "Python", "Tableau"]}, {"refs": [at["cv:Skills"]], "name": "Office", "items": ["Word"]},
                           {"refs": [at["info:보유 기술"]], "name": "", "items": ["SQL", "Python", "포토샵"]}])
    assert [(a["name"], a["start"], a["end"]) for a in made["activities"]] == [("Campus Tour Guide", "2011-03", "2011-12"), ("라마 지역 서포터즈", "2012-09", "2013-02")]
    assert [(s["name"], s["items"]) for s in made["skills"]] == [("Data Analysis", ["SQL", "Python"]), ("Office", ["Word"]), ("", ["포토샵"])]


def test_schools_survive_when_the_second_reading_fails():
    model = Mock()
    model.with_structured_output.side_effect = lambda schema: Mock(invoke=Mock(return_value={"schools": [], "companies": [], "courses": []})) if schema is ch.Seen else Mock(invoke=Mock(side_effect=RuntimeError))
    made = ch.history(ch.HistoryBody(documents=DOCS), model)
    assert made["schools"] == [] and made["certificates"] is None


def test_days_are_read_however_they_are_written():
    assert [ch._day("2021-05-14", text) for text in ("2021.05.14", "2021년 5월 14일", "21-05-14", "20210514", "2021.05", "2021년", "2020.05.14")] == ["2021-05-14"] * 4 + ["2021-05", "2021", ""]


def test_nothing_is_traced_while_two_parts_are_read_together():
    from langsmith.run_helpers import get_tracing_context
    seen = []
    model = Mock()
    reply = {"schools": [], "companies": [], "courses": [], "certificates": [], "activities": [], "skills": []}
    model.with_structured_output.return_value.invoke.side_effect = lambda _: seen.append(get_tracing_context()["enabled"]) or reply
    site_ai.run("history", ch.HistoryBody(documents=DOCS), model, 0)
    assert seen == [False, False]
