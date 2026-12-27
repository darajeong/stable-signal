"""내 노션 읽기(app/my_notion.py). 페이지 내용은 모두 지어낸 것이고 진짜 노션은 부르지 않는다."""
import json

import httpx
import pytest

from app import my_notion
from tests.test_alert_mails import case, make  # noqa: F401 - pytest가 쓰는 준비물
from tests.test_delete_account import dump

TOKEN = "ntn_testonly" + "a" * 40
PAGE, BASE, SOURCE, ROW, CHILD, SHUT, DEEP = ("%032x" % n for n in range(1, 8))


def titled(name, **cells):
    return {"object": "page", "properties": {"이름": {"type": "title", "title": [{"plain_text": name}]}, **cells}}


class Fake:
    """허락한 페이지 하나(그 아래 페이지 하나)와 데이터베이스 하나가 있는 노션."""

    def __init__(self):
        self.calls, self.busy, self.dead = [], 0, False

    def __call__(self, request):
        path = request.url.path.removeprefix("/v1")
        self.calls.append((request.url.host, request.method, path))
        if self.dead or request.headers["authorization"] != f"Bearer {TOKEN}":
            return httpx.Response(401, json={})
        if self.busy:
            self.busy -= 1
            return httpx.Response(429, headers={"Retry-After": "1"}, json={})
        found = {
            "/users/me": {"bot": {"workspace_name": "가상 노션"}},
            f"/pages/{PAGE}": titled("포트폴리오"),
            f"/pages/{PAGE}/markdown": {"markdown": f'# 소개\n<page url="https://www.notion.so/{CHILD}">해지 방어</page>\n<page url="https://www.notion.so/{SHUT}">비밀</page>\n![그림](https://files.example/x?key=1)'},
            f"/pages/{CHILD}": titled("해지 방어"),
            f"/pages/{CHILD}/markdown": {"markdown": f'<table><tr><td>성과</td><td>해지율 12% → 8%</td></tr></table>\n<page url="https://www.notion.so/{DEEP}" icon="x">고객 분류 기준</page>\n<page url="https://www.notion.so/{PAGE}">처음으로</page>'},
            f"/pages/{DEEP}/markdown": {"markdown": f'세 무리로 나눔\n<database url="https://www.notion.so/{BASE}">프로젝트 모음</database>'},
            f"/databases/{BASE}": {"title": [{"plain_text": "프로젝트 모음"}], "data_sources": [{"id": SOURCE}]},
            f"/data_sources/{SOURCE}/query": {"results": [{**titled("정산 자동화", 기간={"type": "date", "date": {"start": "2023-03", "end": "2023-08"}}, 담당={"type": "people", "people": [{"name": "홍길동"}]}), "id": ROW}], "has_more": True},
            f"/pages/{ROW}/markdown": {"markdown": "정산 시간 70% 단축"},
        }.get(path)
        return httpx.Response(200, json=found) if found else httpx.Response(404, json={})


@pytest.fixture
def notion(case):  # noqa: F811
    fake, mine = Fake(), case.client.app.state.notion
    mine.http, mine.sleep = httpx.Client(transport=httpx.MockTransport(fake)), lambda _: None
    fake.call = lambda method, path, **more: case.client.request(method, path, headers=case.head, **more)
    fake.read = lambda url: fake.call("POST", "/notion/read", json={"url": url}).json()
    fake.case = case
    return fake


def test_token_is_locked_and_never_shown(notion):
    assert notion.read(f"https://www.notion.so/{PAGE}")["code"] == "off"
    assert notion.call("PUT", "/notion/link", json={"token": "ntn_wrong" + "b" * 40}).status_code == 422
    assert notion.call("GET", "/notion/link").json() == {"ready": True, "on": False, "name": None}
    made = notion.call("PUT", "/notion/link", json={"token": f" {TOKEN} "})
    assert made.json() == {"ready": True, "on": True, "name": "가상 노션"}
    assert TOKEN not in str(dump(notion.case.service.store.engine))
    notion.call("DELETE", "/notion/link")
    assert notion.call("GET", "/notion/link").json()["on"] is False


def test_page_comes_with_every_page_below(notion):
    notion.call("PUT", "/notion/link", json={"token": TOKEN})
    notion.busy = 1  # 바쁘다고 하면 기다렸다가 다시 부른다
    got = notion.read(f"https://app.notion.com/p/My-page-{PAGE}?v={SHUT}")
    assert (got["title"], [p["title"] for p in got["pages"]], got["more"]) == ("포트폴리오", ["포트폴리오", "해지 방어", "고객 분류 기준", "정산 자동화"], True)  # 데이터베이스에 줄이 더 있다
    assert got["pages"][1]["text"].splitlines()[0] == "성과 | 해지율 12% → 8%"
    assert "files.example" not in str(got) and {host for host, *_ in notion.calls} == {"api.notion.com"}


def test_database_rows_become_pages_without_people(notion):
    notion.call("PUT", "/notion/link", json={"token": TOKEN})
    got = notion.read(f"https://app.notion.com/p/{BASE}?v={SHUT}")
    assert got["title"] == "프로젝트 모음" and got["more"] is True
    assert got["pages"] == [{"title": "정산 자동화", "text": "기간: 2023-03 ~ 2023-08\n정산 시간 70% 단축"}]


def test_reading_stops_at_the_limit_and_says_so(notion, monkeypatch):
    notion.call("PUT", "/notion/link", json={"token": TOKEN})
    monkeypatch.setattr(my_notion, "MAX_PAGES", 2)
    got = notion.read(f"https://www.notion.so/{PAGE}")
    assert ([p["title"] for p in got["pages"]], got["more"]) == (["포트폴리오", "해지 방어"], True)
    monkeypatch.setattr(my_notion, "MAX_PAGES", 60)
    monkeypatch.setattr(my_notion, "MAX_DEPTH", 1)
    got = notion.read(f"https://www.notion.so/{PAGE}")
    assert ([p["title"] for p in got["pages"]], got["more"]) == (["포트폴리오", "해지 방어"], True)


def test_closed_page_and_ended_token_say_what_to_do(notion):
    notion.call("PUT", "/notion/link", json={"token": TOKEN})
    assert notion.read(f"https://www.notion.so/{SHUT}")["code"] == "closed"
    assert notion.read("https://example.com/" + PAGE)["code"] == "url"
    notion.dead = True
    assert notion.read(f"https://www.notion.so/{PAGE}")["code"] == "token"


def test_guest_cannot_connect(notion):
    guest = notion.case.client.post("/sessions").json()["session_id"]
    assert notion.case.client.put("/notion/link", json={"token": TOKEN}, headers={"Authorization": f"Bearer {guest}"}).status_code == 403


@pytest.mark.parametrize(("url", "found"), [
    (f"https://www.notion.so/team/{PAGE[:8]}-{PAGE[8:12]}-{PAGE[12:16]}-{PAGE[16:20]}-{PAGE[20:]}", PAGE), (f"https://me.notion.site/x-{PAGE}", PAGE),
    (f"https://www.notion.so/{BASE}?v={SHUT}&p={ROW}&pm=s", ROW), (f"http://www.notion.so/{PAGE}", None), (f"https://notion.so.evil.com/{PAGE}", None), ("https://www.notion.so/", None)])
def test_page_id(url, found):
    assert my_notion.page_id(url) == found


def test_career_document_becomes_a_new_page(notion):
    sent = []

    def answer(request):
        path, body = request.url.path.removeprefix("/v1"), json.loads(request.content or b"{}")
        sent.append((request.method, path, body))
        if path == "/search":
            return httpx.Response(200, json={"results": [
                {**titled("커리어"), "id": f"{PAGE[:8]}-{PAGE[8:]}", "parent": {"type": "workspace"}},
                {**titled("줄"), "id": ROW, "parent": {"type": "data_source_id"}}, {**titled("지운 글"), "id": SHUT, "parent": {"type": "workspace"}, "in_trash": True}]})
        if path == "/pages":
            return httpx.Response(200, json={"id": CHILD, "url": "https://www.notion.so/new"})
        return httpx.Response(notion.append, json={"bot": {"workspace_name": "가상 노션"}})

    write = lambda lines: notion.call("POST", "/notion/write", json={"parent": PAGE, "title": "경력기술서", "lines": lines}).json()  # noqa: E731
    lines = [{"tag": "h2", "text": "Education"}, {"tag": "p", "text": " "}, *[{"tag": "li", "text": "가" * 2500}] * 120]
    assert write(lines)["code"] == "off"
    notion.append = 200
    notion.call("PUT", "/notion/link", json={"token": TOKEN})
    notion.case.client.app.state.notion.http = httpx.Client(transport=httpx.MockTransport(answer))
    assert notion.call("GET", "/notion/pages").json() == {"ok": True, "pages": [{"id": PAGE, "title": "커리어"}]}
    sent.clear()
    assert write(lines) == {"ok": True, "url": "https://www.notion.so/new", "more": False}
    assert [(method, path, len(body["children"])) for method, path, body in sent] == [("POST", "/pages", 100), ("PATCH", f"/blocks/{CHILD}/children", 21)]  # 빈 줄은 뺀다
    first = sent[0][2]
    assert first["parent"]["page_id"] == PAGE and first["children"][0]["type"] == "heading_2"
    assert [len(part["text"]["content"]) for part in first["children"][1]["bulleted_list_item"]["rich_text"]] == [2000, 500]
    notion.append = 404
    assert write(lines) == {"ok": True, "url": "https://www.notion.so/new", "more": True}  # 만든 페이지를 알려 준다


@pytest.mark.parametrize("status, code", [(403, "write"), (404, "closed"), (400, "failed"), (401, "token")])
def test_writing_says_what_is_missing(notion, status, code):
    notion.call("PUT", "/notion/link", json={"token": TOKEN})
    notion.case.client.app.state.notion.http = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(status, json={})))
    made = notion.call("POST", "/notion/write", json={"parent": PAGE, "title": "경력기술서", "lines": [{"tag": "p", "text": "글"}]}).json()
    assert (made["ok"], made["code"]) == (False, code)
    assert notion.call("POST", "/notion/write", json={"parent": "../users", "title": "경력기술서", "lines": [{"tag": "p", "text": "글"}]}).status_code == 422
