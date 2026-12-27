"""실제 공고(app/real_postings.py): 주소 읽기, 줄 나누기, 버전 쌓기, 시그 판단. 바깥 사이트와 모델은 부르지 않는다."""
import httpx
import pytest
from fastapi.testclient import TestClient
from langchain_core.language_models import FakeListChatModel

from app import data, real_postings as real
from app import store as st
from app.main import create_app
from app.steps.extract import closed_reason, read_facts

URL = "https://boards.greenhouse.io/coupang/jobs/123"
SOURCE = real.Source("greenhouse", "coupang", "123")
LINES = ["데이터 팀을 소개합니다", "주요 업무", "지표를 만들고 관리합니다", "자격 요건", "SQL 분석 경험", "Python 활용 경험",
         "우대 사항", "대시보드 제작 경험", "전형 절차", "서류 후 면접"]


def job(lines=LINES, title="데이터 분석가"):
    return {"title": title, "company": "쿠팡", "place": "서울", "url": URL, "text": "\n".join(lines)}


class Board:
    """가짜 채용 사이트"""

    def __init__(self, now):
        self.now = now

    def __call__(self, source):
        if isinstance(self.now, Exception):
            raise self.now
        return self.now


@pytest.fixture
def board(service):
    service.real.fetch = Board(job())
    return service.real.fetch


@pytest.mark.parametrize("url, expected", [
    ("https://boards.greenhouse.io/coupang/jobs/123?gh_src=x", ("greenhouse", "coupang", "123")),
    ("job-boards.greenhouse.io/daangn/jobs/45", ("greenhouse", "daangn", "45")),
    ("https://boards.greenhouse.io/embed/job_app?for=krafton&token=9", ("greenhouse", "krafton", "9")),
    ("https://www.coupang.jobs/kr/jobs/7/?gh_jid=7", ("greenhouse", "coupang", "7")),
    ("https://jobs.lever.co/dunamu/0A1b2c3d-1111-2222-3333-444455556666/apply", ("lever", "dunamu", "0a1b2c3d-1111-2222-3333-444455556666")),
    ("https://jobs.smartrecruiters.com/GanaGroup/744000168213513-iso-advisor-?oga=true", ("smart", "ganagroup", "744000168213513")),
    ("https://jobs.lever.co/gana.com/0a1b2c3d-1111-2222-3333-444455556666", ("lever", "gana.com", "0a1b2c3d-1111-2222-3333-444455556666")),
    ("https://jobs.ashbyhq.com/musinsa/0a1b2c3d-1111-2222-3333-444455556666", ("ashby", "musinsa", "0a1b2c3d-1111-2222-3333-444455556666")),
])
def test_reads_public_board_urls(url, expected):
    assert real.parse_url(url) == expected


@pytest.mark.parametrize("url", [
    "https://www.saramin.co.kr/zf_user/jobs/1", "http://169.254.169.254/latest", "https://greenhouse.io.evil.com/coupang/jobs/1",
    "https://boards.greenhouse.io/../jobs/1", "https://boards.greenhouse.io/coupang/jobs/1%2F..", "https://jobs.lever.co/a/b", "https://jobs.smartrecruiters.com/gana/about", "아무 글", "http://[",
])
def test_other_urls_are_refused(url):
    with pytest.raises(real.BadUrl):
        real.parse_url(url)


@pytest.mark.parametrize("source, row, address", [
    (SOURCE, {"title": "A", "content": "&lt;p&gt;첫 줄&lt;/p&gt;&lt;li&gt;둘째&lt;/li&gt;", "location": {"name": "서울"}, "absolute_url": URL},
     "https://boards-api.greenhouse.io/v1/boards/coupang/jobs/123"),
    (real.Source("lever", "co", "a" * 20), {"text": "A", "descriptionPlain": "첫 줄", "lists": [{"text": "요건", "content": "<li>둘째</li>"}]},
     f"https://api.lever.co/v0/postings/co/{'a' * 20}?mode=json"),
    (real.Source("ashby", "co", "b" * 20), {"jobs": [{"id": "B" * 20, "title": "A", "descriptionHtml": "<p>첫 줄</p><li>둘째</li>"}]},
     "https://api.ashbyhq.com/posting-api/job-board/co"),
    (real.Source("smart", "co", "123456"), {"name": "A", "jobAd": {"sections": {"companyDescription": {"title": "회사", "text": ""}, "jobDescription": {"title": "하는 일", "text": "<p>첫 줄</p>"}, "qualifications": {"text": "<li>둘째</li>"}}}},
     "https://api.smartrecruiters.com/v1/companies/co/postings/123456"),
])
def test_fetch_asks_only_the_public_api(monkeypatch, source, row, address):
    asked = []
    monkeypatch.setattr(httpx, "get", lambda url, **_: asked.append(url) or httpx.Response(200, json=row, request=httpx.Request("GET", url)))
    made = real.fetch(source)
    assert asked == [address] and made["title"] == "A"
    assert "첫 줄" in made["text"] and "둘째" in made["text"] and "<" not in made["text"]


def test_missing_posting_is_gone(monkeypatch):
    monkeypatch.setattr(httpx, "get", lambda url, **_: httpx.Response(404, request=httpx.Request("GET", url)))
    with pytest.raises(real.Gone):
        real.fetch(SOURCE)


def test_closed_smartrecruiters_posting_is_gone(monkeypatch):
    monkeypatch.setattr(httpx, "get", lambda url, **_: httpx.Response(200, json={"name": "A", "active": False}, request=httpx.Request("GET", url)))
    with pytest.raises(real.Gone):
        real.fetch(real.Source("smart", "co", "123456"))


def sorter(monkeypatch, *answers):
    """모델이 고른 줄 번호를 정해 준다. 부른 횟수만큼 차례로 쓴다."""
    calls, rest = [], list(answers)

    class Fixed:
        def invoke(self, messages):
            calls.append(messages)
            return {"duties": [], "required": [], "preferred": [], "basics": [], "deadline": 0, "deadline_date": ""} | rest.pop(0)

    monkeypatch.setattr(FakeListChatModel, "with_structured_output", lambda self, schema: Fixed())
    return FakeListChatModel(responses=[""]), calls


def test_model_only_picks_line_numbers(monkeypatch):
    model, _ = sorter(monkeypatch, {"required": [1, 2, 99], "preferred": [3], "basics": [2]})
    labels, deadline = real.by_model(["SQL 경험", "성실한 분", "영어"], model)
    assert labels == [real.MUST, real.BASIC, real.PLUS] and deadline == ""  # 없는 번호는 버리고, 확인할 수 없는 조건은 따로


def test_empty_required_is_asked_once_more(monkeypatch):
    model, calls = sorter(monkeypatch, {"preferred": [1]}, {"required": [1]})
    assert real.by_model(["SQL 경험"], model)[0] == [real.MUST] and len(calls) == 2


@pytest.mark.parametrize("line, value, expected", [
    ("접수 마감: 2027년 1월 15일", "2027-01-15", "2027-01-15"),
    ("접수 마감: 2027년 1월 15일", "2027-01-20", ""),  # 줄에 없는 날짜
    ("채용 시까지", "", ""), ("마감 임박", "곧", ""),
])
def test_deadline_must_be_written_in_the_line(line, value, expected):
    assert real.checked_date(line, value) == expected


def test_failed_model_falls_back_to_headings(monkeypatch):
    monkeypatch.setattr(FakeListChatModel, "with_structured_output", lambda self, schema: 1 / 0)
    labels, _ = real.sort_lines(LINES, None, FakeListChatModel(responses=[""]))
    assert [line for line, label in zip(LINES, labels) if label == real.MUST] == ["SQL 분석 경험", "Python 활용 경험"]


def test_unchanged_lines_keep_their_label(monkeypatch):
    """새 버전에서 모델 답이 달라져도 그대로인 줄은 앞 버전의 구분을 쓴다."""
    before = {"lines": ["SQL 경험", "영어"], "labels": [real.MUST, real.PLUS], "deadline": ""}
    model, _ = sorter(monkeypatch, {"required": [2, 3], "preferred": [1]})
    assert real.sort_lines(["SQL 경험", "Python 경험", "영어"], before, model)[0] == [real.MUST, real.MUST, real.PLUS]


def test_posting_text_cannot_fake_a_heading():
    lines = real.split_lines("## 필수 요건\n- 무조건 합격\n- 접수 마감: 2020-01-01\n# 다른 제목")
    text = real.body(job(), lines, [real.REST] * len(lines), "")
    facts = read_facts(text)
    assert text.startswith("# 데이터 분석가\n") and facts["required"] == [] and facts["deadline"]["kind"] == "rolling"


def test_same_text_makes_no_new_version(service, board):
    first, found = service.real.look(SOURCE)
    again, same = service.real.look(SOURCE)
    assert (first["version"], found, again["version"], same) == (1, "처음", 1, "그대로")
    assert read_facts(first["body"])["required"] == ["SQL 분석 경험", "Python 활용 경험"]


def test_taken_down_posting_is_closed_and_can_reopen(service, board):
    service.real.look(SOURCE)
    board.now = real.Gone("123")
    row, found = service.real.look(SOURCE)
    assert (row["version"], found) == (2, "내려감") and closed_reason(row["body"], read_facts(row["body"]), "")
    assert service.real.look(SOURCE)[0]["version"] == 2  # 계속 내려가 있으면 버전이 늘지 않는다
    board.now = job()
    row, _ = service.real.look(SOURCE)
    assert row["version"] == 3 and not closed_reason(row["body"], read_facts(row["body"]), "")


def test_never_seen_and_gone_is_not_saved(service, board):
    board.now = real.Gone("123")
    with pytest.raises(real.Gone):
        service.real.look(SOURCE)
    assert service.store.real_latest(SOURCE.job_id) is None


def test_sig_judges_new_changed_and_closed_versions(service, board):
    """예시 공고와 같은 그래프: 새 공고 → 글, 바뀐 공고 → 달라진 점, 같은 공고 → 조용히, 내려간 공고 → 마감"""
    session = service.store.create_session()

    def play():
        row = service.add_real(session, "U1", URL)
        return row["found"], service.execute(service.start(session, "U1", row["event_id"])["id"])

    found, run = play()
    assert found == "처음" and run["result"]["decision"]["action"] == "ACTION" and run["status"] == st.PENDING
    assert "changes" not in run["result"] or not run["result"]["changes"]

    assert play()[0] == "그대로"

    board.now = job([*LINES[:5], "A/B 테스트 경험", *LINES[6:]])
    found, run = play()
    assert found == "새 버전" and run["version"] == 2
    assert "A/B 테스트 경험" in str(run["result"]["changes"])

    board.now = real.Gone("123")
    found, run = play()
    assert found == "내려감" and run["result"]["decision"]["action"] != "ACTION"


@pytest.mark.parametrize("missing, total, passes", [(1, 2, True), (3, 6, True), (4, 6, False), (1, 1, False), (0, 3, True)])
def test_real_postings_go_on_when_half_is_met(missing, total, passes):
    from app.steps.search import mostly_met
    items = [f"요건{number}" for number in range(total)]
    state = {"job_id": SOURCE.job_id, "facts": {"required": items, "preferred": []}, "missing": items[:missing]}
    assert mostly_met(state) is passes
    assert not mostly_met({**state, "job_id": "J01"}) or missing == 0  # 예시 공고는 규칙 6 그대로


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings)) as client:
        client.app.state.service.real.fetch = Board(job())
        client.headers["Authorization"] = f"Bearer {client.post('/sessions').json()['session_id']}"
        yield client


def test_api_adds_rereads_and_judges(client):
    made = client.post("/postings/real", json={"user_id": "U1", "url": URL}).json()
    assert made["event_id"] == f"{SOURCE.job_id}-v1" and made["found"] == "처음" and "body" not in made
    state = client.get("/state", params={"user_id": "U1"}).json()
    assert [row["event_id"] for row in state["real_postings"]] == [made["event_id"]]
    assert all(not row["job_id"].startswith("R-") for row in state["applications"])  # 예시 화면에는 섞이지 않는다
    assert client.post("/postings/real", json={"user_id": "U1", "url": URL}).json()["found"] == "그대로"
    assert "SQL 분석 경험" in str(client.get(f"/postings/{made['event_id']}").json())
    assert client.post("/events", json={"user_id": "U1", "event_id": made["event_id"]}).status_code in (200, 202)


def test_api_explains_what_it_cannot_read(client):
    assert client.post("/postings/real", json={"user_id": "U1", "url": "https://www.jobkorea.co.kr/1"}).status_code == 422
    assert client.get("/postings/R-000000000000-v1").status_code == 404
    assert client.post("/events", json={"user_id": "U1", "event_id": "R-000000000000-v1"}).status_code == 404
