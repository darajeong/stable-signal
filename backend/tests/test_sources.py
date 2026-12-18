"""서버가 만드는 출처 절 (다라 12/18, 형준 리뷰: 인용=본문의 출처 전부, 참고=찾았지만 안 쓴 것, 대괄호 없음)."""
from langchain_core.messages import AIMessage

from app import data
from app.steps.sources import REF, sources_section, strip_sources, with_sources
from tests.conftest import play, prepare
from tests.test_agent import call, run_with
from tests.test_eve import passed

TITLES = {row["ref"]: row["title"] for row in data.career("U1")}


def section(body: str) -> str:
    head, sources = body.split("\n\n## 출처\n")
    return sources


def test_cited_and_referenced_are_split_without_brackets():
    body = "SQL로 주문 데이터를 추출했다. [U1/P-03#2]"
    text = sources_section(body, "U1", ["U1/P-03#2", "U1/P-01#2", "U1/P-01#2", "없는/출처#1"])
    assert text.splitlines() == [
        "## 출처",
        f"- [인용] U1/P-03#2 · {TITLES['U1/P-03#2']}",
        f"- [참고] U1/P-01#2 · {TITLES['U1/P-01#2']}",  # 겹친 것은 한 번, 경력 자료에 없는 이름은 뺀다
    ]
    assert REF.findall(text) == []  # 출처를 세는 곳이 [참고]를 인용으로 세지 않는다


def test_resume_source_is_cited_even_if_not_searched():
    """에이전트는 /input/resume.md의 출처도 그대로 쓴다. 검색에 없어도 본문에 있으면 [인용]."""
    text = sources_section("장바구니 화면을 개선했다. [U1/resume#1]", "U1", [])
    assert f"- [인용] U1/resume#1 · {TITLES['U1/resume#1']}" in text


def test_no_evidence_is_one_line():
    assert sources_section("근거 없는 문장", "U1", []).splitlines() == ["## 출처", "- 근거로 쓴 경력 자료가 없어요."]


def test_model_written_sources_are_replaced_before_check(settings):
    """모델이 출처 절에만 적은 가짜 출처 때문에 HOLD가 나지 않고, 서버 출처 절로 바뀐다."""
    run = run_with(
        settings,
        call("search_my_career", query="SQL"),
        call("write_file", file_path="/result.md",
             content="SQL로 주문 데이터를 추출했다. [U1/P-03#2]\n\n## 출처\n- [U1/P-99#9] 지어낸 문서\n"),
        AIMessage("완료"),
    )
    assert run["status"] == "승인 대기"
    body = run["result"]["draft"]["body"]
    assert "P-99" not in body and body.count("## 출처") == 1
    assert f"- [인용] U1/P-03#2 · {TITLES['U1/P-03#2']}" in section(body)
    assert "- [참고] " in section(body)  # search_my_career와 그래프 검색으로 찾았지만 안 쓴 문단


def test_body_without_sources_still_holds(settings):
    run = run_with(settings, call("write_file", file_path="/result.md", content="출처 없는 문장\n\n## 출처\n- [U1/P-03#2]"), AIMessage("완료"))
    assert run["result"]["decision"]["action"] == "HOLD"


def test_template_market_and_briefing_get_sources(service):
    template = play(service, prepare(service, "U1", "JOB-001", "작성 중", [1]), "U1", "JOB-001-v2")
    market = play(service, service.store.create_session(), "U1", "MARKET-001")
    session = service.store.create_session()
    passed(service, session, "JOB-001")
    eve = play(service, session, "U1", "U1-JOB-001-eve")
    for run in (template, market, eve):
        body = run["result"]["draft"]["body"]
        assert body.count("\n## 출처\n") == 1, run["event_id"]
        assert section(body).startswith("- [인용] ") or section(body).startswith("- 근거로 쓴"), run["event_id"]


def test_strip_keeps_following_sections():
    assert strip_sources("본문\n\n## 출처\n- a\n\n## 다음\n내용") == "본문\n\n## 다음\n내용"
    assert with_sources("본문 [U1/P-03#2]", "U1").count("## 출처") == 1


def test_disclosure_points_cite_disclosure_paragraphs(service):
    """사건 4: 경력 근거가 없어도 공시 근거는 [인용]에 보인다."""
    run = play(service, service.store.create_session(), "U1", "DIS-D-001")
    sources = section(run["result"]["draft"]["body"])
    assert "- [인용] disclosures/D-001_related#" in sources and " · 공시 문단" in sources


def test_strip_stops_at_same_level_heading():
    """형준 #70 리뷰: 질문마다 '### 출처'를 달아도 다음 질문은 지워지지 않는다."""
    body = "## 예상 질문\n### 질문 1\n답 [U1/P-03#2]\n### 출처\n- U1/P-03#2\n### 질문 2\n답 [U1/P-05#2]"
    assert strip_sources(body) == "## 예상 질문\n### 질문 1\n답 [U1/P-03#2]\n### 질문 2\n답 [U1/P-05#2]"
    assert strip_sources("본문\n## 출처\n- a\n### 하위\n- b\n## 다음\n내용") == "본문\n## 다음\n내용"  # 작은 제목은 출처 절과 함께 지운다
