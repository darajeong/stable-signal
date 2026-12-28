"""채용 사이트 알림 메일 읽기(app/alert_mails.py). 메일은 모두 지어낸 것이다."""
import base64
import json
from email import message_from_bytes
from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest.mock import MagicMock

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select, update

from app import alert_mails, auth, google_link
from app.alert_mails import Item, Items
from app.main import create_app
from tests.test_delete_account import dump
from tests.test_login import DARA, OTHER
from tests.test_slack import make_settings

BACK = "http://localhost:3000/settings/google"
VIEW = "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=49000001"
CHANGED = """<html><head><style>.x{color:red}</style><title>숨은 제목</title></head><body>
<p>안형준님, 스크랩한 공고가 변경되었습니다.</p>
<table><tr><td>㈜크래프톤</td><td><a href="https://click.saramin.co.kr/t?u=https%3A%2F%2Fwww.saramin.co.kr%2Fzf_user%2Fjobs%2Frelay%2Fview%3Frec_idx%3D49000001%26token%3Dprivate-token">데이터 분석가 (경력)</a></td></tr>
<tr><td>변경 내용: 마감일 12/31 → 1/10</td></tr></table>
<a href="https://www.saramin.co.kr/unsubscribe?mail=me@example.com">수신 거부</a> 문의 010-1234-5678</body></html>"""
GOOD = Item(kind="바뀜", company="㈜크래프톤", title="데이터 분석가 (경력)", change="마감일 12/31 → 1/10", link=1)


def b64(text: str, charset="utf-8") -> str:
    return base64.urlsafe_b64encode(text.encode(charset)).decode().rstrip("=")


class Gmail:
    """가짜 구글: 로그인 열쇠와 메일함."""

    def __init__(self):
        self.mails, self.calls, self.fail = {}, [], None
        self.email, self.scope = "me@example.com", f"openid {google_link.GMAIL} {google_link.CALENDAR} {google_link.READ}"

    def put(self, mail_id, sender="사람인 <noreply@saramin.co.kr>", subject="[사람인] 스크랩한 공고가 변경되었습니다", html=CHANGED, at=None, plain=None):
        part = {"mimeType": "text/plain", "body": {"data": b64(plain)}} if plain else {"mimeType": "text/html", "body": {"data": b64(html)}}
        self.mails[mail_id] = (sender, subject, part, at or datetime.now(UTC))

    def __call__(self, request: httpx.Request) -> httpx.Response:
        path, query = request.url.path, dict(request.url.params)
        if path == "/token":
            part = b64(json.dumps({"email": self.email}))
            return httpx.Response(200, json={"access_token": "access", "refresh_token": "refresh-secret", "id_token": f"a.{part}.c", "scope": self.scope})
        if "/messages" not in path:
            return httpx.Response(200, json={})
        self.calls.append((path.rsplit("/", 1)[1], query.get("format"), query))
        if self.fail:
            return httpx.Response(self.fail, json={"error": "secret-detail"})
        if path.endswith("/messages"):
            return httpx.Response(200, json={"messages": [{"id": mail_id} for mail_id in self.mails]} if self.mails else {"resultSizeEstimate": 0})
        sender, subject, part, at = self.mails[path.rsplit("/", 1)[1]]
        payload = {"headers": [{"name": "From", "value": sender}, {"name": "Subject", "value": subject}]}
        if query["format"] == "full":
            payload |= {"mimeType": "multipart/alternative", "parts": [part]}
        return httpx.Response(200, json={"internalDate": str(int(at.timestamp() * 1000)), "payload": payload})

    def opened(self):
        return [mail_id for mail_id, shape, _ in self.calls if shape == "full"]


class Case:
    def __init__(self, client):
        self.client, self.gmail, self.answers, self.seen = client, Gmail(), [GOOD], []
        self.service, self.mails = client.app.state.service, client.app.state.mails
        self.service.google.http = httpx.Client(transport=httpx.MockTransport(self.gmail))
        self.service.model = MagicMock()
        self.service.model.with_structured_output.return_value.invoke = self.answer
        self.mails.read_board = lambda board: [
            {"title": "[크래프톤] 데이터 분석가", "url": "https://job-boards.greenhouse.io/krafton/jobs/1"},
            {"title": "게임 디자이너", "url": "https://job-boards.greenhouse.io/krafton/jobs/2"}]
        self.head = self.login()

    def answer(self, messages):
        self.seen.append(messages[1][1])
        if isinstance(self.answers, Exception):
            raise self.answers
        return Items(items=self.answers)

    def login(self, token="dara-token"):
        return {"Authorization": f"Bearer {self.client.post('/sessions/account', json={'access_token': token}).json()['session_id']}"}

    def connect(self, head=None):
        return self.client.post("/google/connect", json={"code": "code", "redirect_uri": BACK}, headers=head or self.head)

    def check(self):
        return self.client.post("/mails/check", headers=self.head)

    def listed(self):
        return self.client.get("/mails", headers=self.head).json()

    def later(self, days=1, hour=9):
        """days일 뒤 한국 시각 hour시"""
        return (datetime.now(google_link.KST) + timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0)


@pytest.fixture
def make(tmp_path, monkeypatch):
    monkeypatch.delenv("RENDER_EXTERNAL_URL", raising=False)
    monkeypatch.setattr(auth, "verify", lambda settings, token, timeout=5.0: {"id": DARA if token == "dara-token" else OTHER, "email": ""})
    opened = []

    def build(**changes):
        client = TestClient(create_app(make_settings(tmp_path, **({"google_client_id": "id", "google_client_secret": "secret", "google_mail_read": True, "supabase_url": "https://x.supabase.co", "supabase_publishable_key": "k"} | changes))))
        client.__enter__()
        opened.append(client)
        return Case(client)
    yield build
    for client in opened:
        client.__exit__(None, None, None)


@pytest.fixture
def case(make):
    return make()


def test_changed_posting_mail_becomes_one_line_of_news(case):
    assert case.connect().json()["mail"] is True
    case.gmail.put("m1")
    got = case.check().json()
    assert got["error"] is None and got["checked_at"]
    assert [{k: item[k] for k in ("kind", "company", "title", "change", "link", "source", "mail")} for item in got["items"]] == [{
        "kind": "바뀜", "company": "㈜크래프톤", "title": "데이터 분석가 (경력)", "change": "마감일 12/31 → 1/10", "link": VIEW,
        "source": "사람인", "mail": "https://mail.google.com/mail/?authuser=me%40example.com#all/m1"}]
    assert got["items"][0]["found"] == {"url": "https://job-boards.greenhouse.io/krafton/jobs/1", "title": "[크래프톤] 데이터 분석가"}
    asked = case.gmail.calls[0][2]["q"]
    assert asked.startswith("from:(saramin.co.kr OR jobkorea.co.kr OR wantedlab.com OR ") and " OR jobalerts-noreply@linkedin.com OR " in asked and ") after:" in asked
    assert " linkedin.com" not in asked  # 링크드인은 채용 알림을 보내는 주소만 찾는다
    assert case.listed()["items"] == got["items"]


def test_only_mail_from_the_job_sites_is_opened(case):
    case.connect()
    case.gmail.put("bank", sender="은행 <a@bank.example>")
    case.gmail.put("fake", sender='"noreply@saramin.co.kr" <x@evil.example>')
    case.gmail.put("alike", sender="사람인 <x@notsaramin.co.kr>")
    case.gmail.put("ad", subject="(광고) 이번 주 추천 공고")
    case.gmail.put("sub", sender="잡코리아 <alarm@mail.jobkorea.co.kr>")
    case.gmail.put("dm", sender="LinkedIn <messages-noreply@linkedin.com>", subject="새 메시지가 있습니다")
    case.gmail.put("alert", sender="LinkedIn 채용공고 알림 <jobalerts-noreply@linkedin.com>")
    case.gmail.put("wanted", sender="원티드 <hello@wantedlab.com>")
    case.gmail.put("alike2", sender="원티드 <hello@notwantedlab.com>")
    case.check()
    assert sorted(case.gmail.opened()) == ["ad", "alert", "sub", "wanted"]  # 광고 메일에도 진짜 추천 공고가 있다
    assert len(case.seen) == 4
    assert {item["source"] for item in case.listed()["items"]} <= {"사람인", "잡코리아", "링크드인", "원티드"}


@pytest.mark.parametrize(("address", "want"), [
    ("noreply@saramin.co.kr", "사람인"), ("a@mail.jobkorea.co.kr", "잡코리아"), ("a@wantedlab.com", "원티드"), ("a@em.wanted.co.kr", "원티드"),
    ("a@mail.incruit.com", "인크루트"), ("a@rememberapp.co.kr", "리멤버"), ("a@dramancompany.com", "리멤버"), ("a@jobplanet.co.kr", "잡플래닛"),
    ("JobAlerts-noreply@LinkedIn.com", "링크드인"), ("catch_careerinfor@jinhak.com", "캐치"), ("a@mail.catch.co.kr", "캐치"), ("news@jinhak.com", None), ("messages-noreply@linkedin.com", None), ("jobalerts-noreply@linkedin.com.evil.example", None),
    ("a@evilincruit.com", None), ("a@gmail.com", None), ("", None),
])
def test_sender_is_a_known_job_site(address, want):
    site = alert_mails.sender_of(address)
    assert (site and site.name) == want


def test_news_from_a_site_without_a_link_rule_opens_the_mail(case):
    case.connect()
    case.gmail.put("jp", sender="잡플래닛 <noreply@jobplanet.co.kr>", subject="북마크한 공고 마감 안내",
                   html="<p>크래프톤 <a href='https://www.jobplanet.co.kr/job/search?posting_ids%5B%5D=1300001'>데이터 분석가</a> 공고가 곧 마감돼요. D-2</p>")
    case.answers = [Item(kind="마감 임박", company="크래프톤", title="데이터 분석가", change="D-2", link=1)]
    (item,) = case.check().json()["items"]
    assert (item["source"], item["title"], item["link"]) == ("잡플래닛", "데이터 분석가", None)
    assert item["mail"].endswith("/jp") and item["found"]


def test_nothing_private_is_stored_or_sent_to_the_model(case):
    case.connect()
    case.gmail.put("m1")
    case.check()
    saved = dump(case.service.store.engine)
    for word in ("private-token", "수신 거부", "스크랩한 공고가", "010-1234", "안형준"):
        assert word not in saved
    assert "refresh-secret" not in saved
    for word in ("안형준", "010-1234-5678", "me@example.com", "private-token", "숨은 제목", "color:red"):
        assert word not in case.seen[0]
    assert "[링크1]" in case.seen[0] and "회원님" in case.seen[0]


def test_what_is_not_in_the_mail_is_dropped(case):
    case.connect()
    case.gmail.put("m1")
    case.answers = [
        GOOD.model_copy(update={"title": "백엔드 개발자"}),  # 메일에 없는 공고
        GOOD.model_copy(update={"kind": "기타"}),  # 추천·광고
        GOOD.model_copy(update={"company": "없는 회사", "change": "연봉이 올랐어요", "link": 9}),
    ]
    items = case.check().json()["items"]
    assert [(i["title"], i["company"], i["change"], i["link"], i["found"]) for i in items] == [("데이터 분석가 (경력)", "", "", None, None)]


def test_kind_needs_its_word_in_the_mail(case):
    case.connect()
    case.gmail.put("m1", subject="오늘의 소식", html="<p>크래프톤 데이터 분석가</p>")
    case.answers = [Item(kind=kind, company="크래프톤", title="데이터 분석가", change="", link=0) for kind in ("바뀜", "마감 임박")]
    assert case.check().json()["items"] == []


def test_read_mails_are_not_opened_again(case):
    case.connect()
    case.gmail.put("m1")
    now = datetime.now(UTC)
    case.mails.check(DARA, now)
    case.gmail.put("m2", subject="[사람인] 스크랩한 공고 마감 안내")
    case.gmail.calls.clear()
    case.mails.check(DARA, now + timedelta(days=1))
    assert case.gmail.opened() == ["m2"]
    since = int(case.gmail.calls[0][2]["q"].rsplit(":", 1)[1])
    assert since == int((now - timedelta(hours=1)).timestamp())
    assert len(case.listed()["items"]) == 1  # 같은 공고의 같은 소식은 하나로 보인다


def test_too_many_mails_are_read_little_by_little(case, monkeypatch):
    monkeypatch.setattr(alert_mails, "MAX_OPENED", 2)
    case.connect()
    for n in range(3):
        case.gmail.put(f"m{n}")
    now = datetime.now(UTC)
    case.mails.check(DARA, now)
    assert "아직 못 읽은" in case.listed()["error"] and len(case.gmail.opened()) == 2
    case.mails.check(DARA, now + timedelta(minutes=5))
    assert case.listed()["error"] is None and sorted(case.gmail.opened()) == ["m0", "m1", "m2"]


def test_failures_are_told_without_details_and_tried_again(case):
    case.connect()
    case.gmail.put("m1")
    case.gmail.fail, now = 403, datetime.now(UTC)
    case.mails.check(DARA, now)
    assert case.listed()["error"] == "구글이 거절했어요(HTTP 403)."
    case.gmail.fail, case.answers = None, RuntimeError("메일 내용")
    case.mails.check(DARA, now + timedelta(minutes=5))
    assert case.listed()["items"] == [] and "아직 못 읽은" in case.listed()["error"]
    case.answers = [GOOD]
    case.mails.check(DARA, now + timedelta(minutes=10))
    assert case.listed()["error"] is None and len(case.listed()["items"]) == 1


def test_opening_the_home_reads_new_mails(case):
    """화면에는 읽어 둔 것을 바로 주고, 새 메일은 뒤에서 읽는다. 10분 안에 다시 열면 또 읽지 않는다."""
    assert "checking" not in case.listed()  # 켜지 않은 사람의 메일은 찾지 않는다
    case.connect()
    case.gmail.put("m1")
    first = case.listed()
    assert first["checking"] is True and first["mails"] == first["items"] == [] and first["read"] == 0
    second = case.listed()
    assert second["checking"] is False and len(second["items"]) == second["read"] == 1 and case.gmail.opened() == ["m1"]
    case.gmail.put("m2")
    count = len(case.gmail.calls)
    assert case.listed()["checking"] is False and len(case.gmail.calls) == count
    with case.service.store.engine.begin() as db:
        db.execute(update(alert_mails.checks).values(checked_at=(datetime.now(UTC) - timedelta(minutes=10)).isoformat()))
    assert case.listed()["checking"] is True and case.gmail.opened() == ["m1", "m2"]


def test_postings_are_grouped_by_mail_and_deadlines_become_dates(case):
    case.connect()
    case.answers = [
        Item(kind="추천", company="가상상점", title="데이터 분석가 (경력)", change="", link=0, deadline="12/31"),
        Item(kind="추천", company="가상상점", title="데이터 분석가 (경력)", change="", link=0),  # 같은 메일에 두 번 나온 공고
        GOOD]
    case.gmail.put("m1", html=CHANGED.replace("㈜크래프톤", "㈜크래프톤 가상상점"))
    case.gmail.put("bank", sender="은행 <a@bank.example>")
    case.check()
    got = case.listed()
    (mail,) = got["mails"]
    assert [(row["title"], row["deadline"], row["day"][5:]) for row in mail["postings"]] == [("데이터 분석가 (경력)", "12월 31일 마감", "12-31")]
    assert [item["kind"] for item in got["items"]] == ["바뀜"]
    assert (got["read"], got["email"]) == (1, "me@example.com")  # 채용 사이트가 아닌 메일은 세지 않는다


def test_mails_read_the_old_way_are_read_again_once(case):
    case.connect()
    case.gmail.put("m1")
    now = datetime.now(UTC)
    with case.service.store.engine.begin() as db:  # 추천 공고를 버리던 때에 읽은 메일
        db.execute(insert(alert_mails.notes).values(owner=DARA, mail_id="m1", source="사람인", received_at=now.isoformat(), items=[]))
        db.execute(insert(alert_mails.checks).values(owner=DARA, checked_at=(now - timedelta(hours=5)).isoformat(), read_until=now.isoformat(), error=None))
    case.answers = [GOOD.model_copy(update={"kind": "추천"})]
    case.listed()
    assert len(case.listed()["mails"]) == 1 and case.gmail.opened() == ["m1"]
    case.answers = []
    case.gmail.put("m2")
    for minutes in (20, 40):
        case.mails.check(DARA, now + timedelta(minutes=minutes))
    assert case.gmail.opened() == ["m1", "m2"]  # 공고가 없던 메일도 이제는 다시 열지 않는다


def test_morning_checks_once_a_day_after_eight(case):
    case.connect()
    case.gmail.put("m1")
    case.mails.rounds(case.later(hour=7))
    assert not case.gmail.calls
    case.mails.rounds(case.later(hour=8))
    count = len(case.gmail.calls)
    assert case.gmail.opened() == ["m1"]
    case.mails.rounds(case.later(hour=15))
    assert len(case.gmail.calls) == count
    case.mails.rounds(case.later(days=2))
    assert len(case.gmail.calls) == count + 1  # 목록만 다시 보고, 읽은 메일은 열지 않는다


def test_check_button_waits_a_minute(case):
    assert case.check().status_code == 409
    case.connect()
    assert case.check().status_code == 200
    assert case.check().status_code == 429


def test_reading_is_off_until_the_person_turns_it_on(case):
    start = lambda head, mail: case.client.post("/google/start", json={"redirect_uri": BACK, "state": "s" * 20, "mail": mail}, headers=head)  # noqa: E731
    assert "gmail.readonly" not in start(case.head, False).json()["url"]
    assert "gmail.readonly" in start(case.head, True).json()["url"]
    guest = {"Authorization": f"Bearer {case.client.post('/sessions').json()['session_id']}"}
    assert start(guest, True).status_code == 403
    assert case.client.get("/mails", headers=guest).status_code == case.client.post("/mails/check", headers=guest).status_code == 403
    assert case.connect(guest).json()["mail"] is False  # 게스트에게는 권한이 와도 쓰지 않는다
    case.gmail.scope = f"openid {google_link.GMAIL}"  # 동의 화면에서 메일 읽기를 체크하지 않았다
    assert case.connect().json()["mail"] is False
    assert case.listed() == {"ready": True, "on": False, "sites": ["사람인", "잡코리아", "원티드", "인크루트", "리멤버", "잡플래닛", "링크드인", "캐치"], "checked_at": None, "error": None, "items": [],
                             "boxes": {name: {"ready": True, "on": False, "email": None, "error": None} for name in ("gmail", "naver")},
                             "pick": {"ready": True, "on": False, "saved_at": None, "working": False, "picks": [], "quiet": [], "empty": 0, "slack": False},
                             "apply": {"ready": True, "on": False, "items": [], "slack": False}}


def test_server_switch(make):
    case = make(google_mail_read=False)
    assert case.connect().json() | {"email": ""} == {"ready": True, "email": "", "gmail": True, "calendar": True, "mail_ready": False, "mail": False}
    assert case.client.post("/google/start", json={"redirect_uri": BACK, "state": "s" * 20, "mail": True}, headers=case.head).status_code == 503
    case.mails.rounds(case.later())
    assert case.listed()["boxes"]["gmail"]["ready"] is False and case.listed()["on"] is False and not case.gmail.calls


def rows(case) -> int:
    with case.service.store.engine.connect() as db:
        return len(db.execute(select(alert_mails.notes)).all()) + len(db.execute(select(alert_mails.checks)).all())


@pytest.mark.parametrize("how", ["stop", "disconnect", "other mailbox", "account"])
def test_turning_off_removes_what_was_read(case, how):
    case.connect()
    case.gmail.put("m1")
    case.check()
    assert rows(case) == 2
    if how == "stop":
        case.client.delete("/mails", headers=case.head)
        links = case.client.get("/connections", headers=case.head).json()["google"]
        assert (links["mail"], links["gmail"], links["calendar"]) == (False, True, True)
    elif how == "disconnect":
        case.client.delete("/google", headers=case.head)
    elif how == "other mailbox":
        case.gmail.email = "other@example.com"
        case.connect()
    else:
        case.client.delete("/account", headers=case.head)
    assert rows(case) == 0


def test_turning_off_while_reading_leaves_nothing(case):
    case.connect()
    case.gmail.put("m1")
    answer = case.answer

    def off(messages):
        case.client.delete("/mails", headers=case.head)
        return answer(messages)
    case.service.model.with_structured_output.return_value.invoke = off
    case.mails.check(DARA)
    assert rows(case) == 0


def test_other_people_see_only_their_own(case):
    case.connect()
    case.gmail.put("m1")
    case.check()
    other = case.login("other-token")
    assert case.client.get("/mails", headers=other).json()["items"] == []


@pytest.mark.parametrize(("link", "want"), [
    ("https://www.saramin.co.kr/zf_user/jobs/relay/view?view_type=list&rec_idx=49000001&token=secret", VIEW),
    ("http://m.saramin.co.kr/job-search/view?rec_idx=49000001", VIEW),
    ("https://www.jobkorea.co.kr/Recruit/GI_Read/46000002?Oem_Code=C1", "https://www.jobkorea.co.kr/Recruit/GI_Read/46000002"),
    ("https://click.jobkorea.co.kr/r?to=https%253A%252F%252Fm.jobkorea.co.kr%252FRecruit%252FGI_Read%252F46000002", "https://www.jobkorea.co.kr/Recruit/GI_Read/46000002"),
    ("https://www.wanted.co.kr/wd/389001?utm_source=email", "https://www.wanted.co.kr/wd/389001"),
    ("https://click.wantedlab.com/r?u=https%3A%2F%2Fwww.wanted.co.kr%2Fwd%2F389001%3Ftoken%3Dsecret", "https://www.wanted.co.kr/wd/389001"),
    ("https://m.incruit.com/jobdb_info/jobpost.asp?src=mail&job=2609220009999", "https://job.incruit.com/jobdb_info/jobpost.asp?job=2609220009999"),
    ("https://career.rememberapp.co.kr/job/posting/335001?from=mail", "https://career.rememberapp.co.kr/job/posting/335001"),
    ("https://www.linkedin.com/comm/jobs/view/4012345678/?trackingId=secret&midToken=secret", "https://www.linkedin.com/jobs/view/4012345678"),
    ("https://kr.linkedin.com/jobs/view/data-analyst-at-sample-4012345678", "https://www.linkedin.com/jobs/view/4012345678"),
    ("https://m.catch.co.kr/NCS/RecruitInfoDetails/571858?utm=mail", "https://www.catch.co.kr/NCS/RecruitInfoDetails/571858"),
    ("https://www.linkedin.com/in/someone-4012345678", None), ("https://www.wanted.co.kr/company/389001", None),
    ("https://www.jobplanet.co.kr/job/search?posting_ids%5B%5D=1300001", None), ("https://evil.example/wd/389001", None),
    ("https://evil.example/?rec_idx=49000001", None), ("https://saramin.co.kr.evil.example/?rec_idx=49000001", None),
    ("https://www.saramin.co.kr/zf_user/member", None), ("javascript:alert(1)", None), ("http://[", None),
])
def test_posting_url_is_rebuilt_from_the_number(link, want):
    assert alert_mails.posting_url(link) == want


def test_names_in_english_mails_are_hidden():
    text = alert_mails.hide("Hi Hyeongjun,\nData Analyst\nThis email was intended for Hyeongjun Ahn (Data Analyst at Sample)\n안형준(데이터 분석가)님에게 발송된 메일입니다.")
    assert text == "Hi 회원님,\nData Analyst\n(받는 사람)\n(받는 사람)"


def test_privacy_page_names_every_site():
    page = (Path(__file__).parents[2] / "src/app/(marketing)/privacy/page.tsx").read_text(encoding="utf-8")
    assert f'MAIL_SITES = "{"·".join(site.name for site in alert_mails.SITES)}"' in page


def test_korean_encoding_and_plain_mail():
    part = {"mimeType": "text/html", "headers": [{"name": "Content-Type", "value": 'text/html; charset="euc-kr"'}], "body": {"data": b64("<p>공고 변경</p>", "euc-kr")}}
    assert alert_mails.read_text(part) == ("공고 변경", [])
    assert alert_mails.read_text({"mimeType": "text/plain", "body": {"data": b64("마감  안내\n\n홍길동 회원님")}}) == ("마감 안내\n회원님", [])


def test_without_a_model_only_clear_mails_count():
    text, links = alert_mails.read_text({"mimeType": "text/html", "body": {"data": b64(CHANGED)}})
    (item,) = alert_mails.choose("[사람인] 스크랩한 공고가 변경되었습니다", text, links, None, 0)
    assert (item["kind"], item["title"], item["link"]) == ("바뀜", "데이터 분석가 (경력)", VIEW)
    assert alert_mails.choose("이번 주 추천 공고", text, links, None, 0) == []


def test_same_job_needs_one_clear_match():
    jobs = [{"title": "[쿠팡] 데이터 분석가 (Ads) - 3년이상", "url": "a"}, {"title": "백엔드 개발자", "url": "b"}, {"title": "백엔드 개발자", "url": "c"}]
    assert alert_mails.same_job("데이터 분석가 채용", jobs) == {"url": "a", "title": "[쿠팡] 데이터 분석가 (Ads) - 3년이상"}
    assert alert_mails.same_job("백엔드 개발자", jobs) is None and alert_mails.same_job("디자이너", jobs) is None
    assert alert_mails.board_of("(주)쿠팡")[2] == "coupang" and alert_mails.board_of("KRAFTON")[2] == "krafton" and alert_mails.board_of("") is None


def test_a_mail_goes_out_only_from_my_own_gmail(case):  # 지원 상세에서 '내 Gmail로 보내기' (12/28 다라)
    sent, box = [], case.gmail

    def google(request):
        if request.url.path.endswith("/messages/send"):
            sent.append(json.loads(request.content)["raw"])
            return httpx.Response(200, json={"id": "m1"})
        return box(request)

    case.service.google.http = httpx.Client(transport=httpx.MockTransport(google))
    mail = {"to": "hr@example.com", "subject": "[면접 일정 확인]\n김시그", "body": "참석하겠습니다."}
    send = lambda head=None, **more: case.client.post("/google/send", json=mail | more, headers=head or case.head)  # noqa: E731
    guest = {"Authorization": f"Bearer {case.client.post('/sessions').json()['session_id']}"}
    assert send(guest).status_code == 403 and send().status_code == 409 and sent == []
    case.connect()
    assert send().json() == {"ok": True}
    got = message_from_bytes(base64.urlsafe_b64decode(sent[0]))
    assert got["To"] == "hr@example.com" and got.get_payload(decode=True).decode().strip() == "참석하겠습니다."
    assert [send(to=bad).status_code for bad in ("hr@example.com, x@example.com", "a@b.com\nBcc: x@example.com", "주소")] == [422, 422, 422]
    assert [send().status_code for _ in range(20)][-2:] == [200, 429] and len(sent) == 20
