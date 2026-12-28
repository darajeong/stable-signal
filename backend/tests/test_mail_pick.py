"""메일 속 공고에서 하나 고르기(app/mail_pick.py)와 내 슬랙(app/my_slack.py). 메일과 경력은 모두 지어낸 것이다."""
import json
from datetime import UTC, date, datetime, timedelta

import httpx
import pytest
from sqlalchemy import delete, insert, select, update

from app import alert_mails, mail_pick, my_slack
from app.alert_mails import Item, Items, checks, notes
from app.mail_pick import Comparison, Judged, Reason
from tests.test_alert_mails import Case, case, make  # noqa: F401 - pytest가 쓰는 준비물
from tests.test_delete_account import dump
from tests.test_login import DARA

HOOK = "https://hooks.slack.com/services/T000/B000/testonly00"
LINKEDIN = "LinkedIn 채용공고 알림 <jobalerts-noreply@linkedin.com>"
SUBJECT = "가상상점에서 서비스 기획자 채용중"
HTML = """<p>홍길동님, “서비스 기획” 알림을 참고하여 안내해 드립니다.</p>
<p><a href="https://www.linkedin.com/comm/jobs/view/4000000001/">서비스 기획자</a></p><p>가상상점 · 서울(재택대면혼합근무)</p>
<p><a href="https://www.linkedin.com/comm/jobs/view/4000000002/">해외 영업 담당자</a></p><p>가상무역 · 서울</p>
<p><a href="https://www.linkedin.com/comm/jobs/view/4000000003/">서비스 기획 리드</a></p><p>가상은행 · 서울 · 경력 10년 이상</p>
<p><a href="https://www.linkedin.com/comm/jobs/view/4000000004/">물류 기획</a></p><p>가상물류 · 부산</p>"""
ITEMS = [
    Item(kind="새 공고", company="가상상점", title="서비스 기획자", change="", link=1, place="서울(재택대면혼합근무)"),
    Item(kind="새 공고", company="가상무역", title="해외 영업 담당자", change="", link=2, place="서울"),
    Item(kind="새 공고", company="가상은행", title="서비스 기획 리드", change="", link=3, place="서울", career="경력 10년 이상"),
    Item(kind="추천", company="가상물류", title="물류 기획", change="", link=4, place="부산"),
]
PROFILE = {"roles": ["서비스 기획"], "years": 4, "places": ["서울"], "styles": [], "skills": ["Figma"],
           "experiences": [{"title": "멤버십 앱 개편", "text": "가입 화면을 다시 기획해 이탈을 30% 줄였다. 문의 010-1234-5678"}, {"title": "사내 교육", "text": "신입 교육 자료를 만들었다."}]}
BEST = Comparison(
    postings=[Judged(number=1, fit="맞음", why="하는 일이 희망 직무와 같아요."), Judged(number=2, fit="안 맞음", why="영업 직무예요.")], best=1, role="서비스 기획",
    reasons=[Reason(experience=1, text="가입 화면을 다시 기획해 이탈을 30% 줄인 경험이 있어요.")], checks=[], none="")
NONE = Comparison(postings=[Judged(number=1, fit="애매함", why="하는 일을 알 수 없어요."), Judged(number=2, fit="안 맞음", why="영업 직무예요.")],
                  best=0, role="", reasons=[], checks=[], none="기획 일로 확인되는 공고가 없었어요.")


class Picker:
    """메일에서 공고를 뽑는 답(items)과 비교하는 답(answers)을 따로 정한다."""

    def __init__(self, case):  # noqa: F811
        self.case, self.items, self.answers, self.asked = case, ITEMS, [BEST], []
        self.picks, self.slack = case.client.app.state.picks, case.client.app.state.slack
        self.posts, self.reply = [], httpx.Response(200, text="ok")
        self.slack.http = httpx.Client(transport=httpx.MockTransport(self.hook))
        case.service.model.with_structured_output.side_effect = lambda schema: type("Writer", (), {
            "invoke": staticmethod(self.read if schema is Items else self.compare)})
        case.connect()

    def read(self, messages):
        return Items(items=self.items)

    def compare(self, messages):
        self.asked.append(messages[1][1])
        answer = self.answers[min(len(self.asked), len(self.answers)) - 1]
        if isinstance(answer, Exception):
            raise answer
        return answer

    def hook(self, request):
        self.posts.append((str(request.url), json.loads(request.content)))
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply

    def call(self, method, path, **more):
        return self.case.client.request(method, path, headers=self.case.head, **more)

    def on(self, slack=True, **changes):
        if slack:
            assert self.call("PUT", "/slack/link", json={"url": HOOK}).status_code == 200
        got = self.call("PUT", "/mails/profile?first=true", json=PROFILE | changes)
        self.skip_minute()
        return got

    def skip_minute(self):
        """처음 켜면 메일을 한 번 확인한다. 시험에서는 다음 확인까지 1분을 기다리지 않는다."""
        with self.picks.engine.begin() as db:
            db.execute(delete(checks))

    def mail(self, mail_id="m1", **more):
        self.case.gmail.put(mail_id, **({"sender": LINKEDIN, "subject": SUBJECT, "html": HTML, "at": datetime.now(UTC) + timedelta(seconds=2)} | more))

    def check(self):
        assert self.case.check().status_code == 200
        return self.listed()

    def listed(self):
        return self.call("GET", "/mails").json()["pick"]

    @property
    def sent(self):
        return [body for _, body in self.posts if "blocks" in body]


@pytest.fixture
def p(case):  # noqa: F811
    return Picker(case)


def words(message: dict) -> str:
    return "\n".join(block["text"]["text"] for block in message["blocks"] if "text" in block)


def test_one_mail_becomes_one_slack_message_with_reasons(p):
    p.on()
    p.mail()
    got = p.check()
    (row,) = got["picks"]
    assert (row["source"], row["total"], row["best"]["company"], row["best"]["title"], row["slack"]) == ("링크드인", 4, "가상상점", "서비스 기획자", "보냄")
    assert [r["from"] for r in row["reasons"]] == [None, "멤버십 앱 개편"]
    assert [(o["company"], o["why"]) for o in row["others"]] == [
        ("가상무역", "영업 직무예요."), ("가상은행", "경력 10년 이상을 찾아요."), ("가상물류", "희망 지역이 아니에요(부산).")]
    (message,) = p.sent
    text = words(message)
    assert text.startswith("📬 링크드인 메일 속 공고 4개 중 1개를 골랐어요\n*가상상점 · 서비스 기획자*\n서울(재택대면혼합근무)")
    for part in ("왜 이 공고예요?", "'서비스 기획'에 맞는 일이에요.", "30% 줄인 경험이 있어요. (멤버십 앱 개편)", "마감일이 메일에 없어요", "나머지 3개는요?", "가상무역 · 해외 영업 담당자: 영업 직무예요."):
        assert part in text
    buttons = message["blocks"][-1]["elements"]
    assert [b["text"]["text"] for b in buttons] == ["이 공고로 지원 준비하기", "다른 공고 보기"]
    assert buttons[0]["url"] == f"https://stable-signal.vercel.app/jobs/mail?pick={row['id']}" and "m1" not in buttons[0]["url"]
    assert buttons[1]["url"] == "https://stable-signal.vercel.app/jobs?reco=1"
    assert p.call("GET", f"/mails/picks/{row['id']}").json() == row
    p.picks.run(DARA)
    assert len(p.sent) == 1 and len(p.asked) == 1  # 같은 메일은 한 번만


def test_conditions_are_checked_by_code_before_asking(p):
    p.on(slack=False)
    p.mail()
    p.check()
    (asked,) = p.asked
    assert "1. 가상상점" in asked and "2. 가상무역" in asked and "가상은행" not in asked and "가상물류" not in asked
    assert "총 경력: 4년" in asked and "010-1234" not in asked and "홍길동" not in asked


def test_nothing_fits_means_silence_with_a_reason(p):
    p.answers = [NONE]
    p.on()
    p.mail()
    got = p.check()
    assert got["picks"] == [] and p.sent == []
    (row,) = got["quiet"]
    assert (row["decision"], row["why"], row["slack"], row["best"]) == ("조용히", "기획 일로 확인되는 공고가 없었어요.", None, None)
    assert len(row["others"]) == 4


def test_all_ruled_out_by_code_is_silent_without_asking(p):
    p.on(years=1, places=["제주"])
    p.mail()
    (row,) = p.check()["quiet"]
    assert p.asked == [] and p.sent == [] and "4개가 모두" in row["why"]


@pytest.mark.parametrize("bad", [
    BEST.model_copy(update={"best": 3}),  # 코드가 뺀 공고
    BEST.model_copy(update={"best": 2}),  # '안 맞음'이라고 한 공고
    BEST.model_copy(update={"role": "없는 직무", "reasons": [Reason(experience=9, text="없는 경험이에요.")]}),
    BEST.model_copy(update={"role": "", "reasons": [Reason(experience=1, text="매출을 250억 늘렸어요.")]}),  # 경력에 없는 숫자
    BEST.model_copy(update={"role": "", "reasons": [Reason(experience=1, text="합격 가능성이 높아요.")]}),
])
def test_a_pick_without_a_checked_reason_is_not_sent(p, bad):
    p.answers = [bad]
    p.on()
    p.mail()
    got = p.check()
    assert got["picks"] == [] and p.sent == [] and len(got["quiet"]) == 1
    assert len(p.asked) == 2 and "주의: 아래 문제를 고쳐" in p.asked[1]


def test_a_wrong_answer_is_written_once_more(p):
    p.answers = [BEST.model_copy(update={"best": 3}), BEST]
    p.on()
    p.mail()
    assert p.check()["picks"][0]["best"]["title"] == "서비스 기획자" and len(p.sent) == 1


def test_the_same_posting_is_told_once(p):
    p.answers = [BEST, BEST, NONE]
    p.on()
    p.mail("m1")
    p.mail("m2", at=datetime.now(UTC) + timedelta(seconds=5))
    got = p.check()
    assert len(got["picks"]) == len(got["quiet"]) == len(p.sent) == 1
    assert "이미 알려 드린 공고예요." in [other["why"] for other in got["quiet"][0]["others"]]


def test_single_posting_mail(p):
    p.items = [ITEMS[0].model_copy(update={"career": "경력 1년-3년", "deadline": "마감일 27.01.31", "duties": "앱 기획"})]
    p.answers = [BEST.model_copy(update={"postings": BEST.postings[:1], "checks": ["1.5년 계약직이에요."]})]
    p.on()
    p.mail(sender="원티드 <a@mail.wantedlab.com>", html="<p>가상상점</p><p>서비스 기획자</p><p>서울(재택대면혼합근무) 경력 1년-3년 마감일 27.01.31 앱 기획</p>")
    p.check()
    (message,) = p.sent
    text = words(message)
    assert text.startswith("📬 원티드에서 온 공고, 이 점이 맞아요") and "*맞는 점*" in text and "나머지" not in text
    assert "1월 31일 마감" in text and "경력 1∼3년을 찾는 공고예요. 내 경력은 4년이에요." in text
    assert "1.5년 계약직" not in text  # 메일에 없는 숫자
    assert [b["text"]["text"] for b in message["blocks"][-1]["elements"]] == ["이 공고로 지원 준비하기", "다른 공고 보기"]  # 공고가 하나뿐인 메일도 공고 검색으로 갈 수 있다


def test_ad_mails_are_read_but_events_leave_nothing(p):
    p.on()
    p.mail("ad", sender="잡코리아 <smartAI@jobkorea.co.kr>", subject="(광고) AI추천 레터가 도착했어요")
    assert len(p.check()["picks"]) == 1
    p.items = [Item(kind="기타", company="원티드", title="합격 축하금", change="", link=0)]
    p.case.gmail.put("event", sender="원티드 <news@newsletter.wantedlab.com>", subject="(광고) 합격 축하금", html="<p>원티드 합격 축하금</p>", at=datetime.now(UTC) + timedelta(seconds=2))
    p.case.mails.check(DARA, datetime.now(UTC) + timedelta(minutes=5))
    p.picks.run(DARA)
    got = p.listed()
    assert len(got["picks"]) == len(p.sent) == 1 and got["quiet"] == [] and got["empty"] == 1


def test_without_picking_every_posting_in_the_mail_is_shown(p):
    """고르기를 켜지 않아도 메일 속 공고는 추천까지 모두 보인다. 저장한 공고의 소식(items)에는 추천을 섞지 않는다."""
    p.mail()
    p.case.check()
    got = p.call("GET", "/mails").json()
    (mail,) = got["mails"]
    assert (mail["source"], mail["mail"], got["read"]) == ("링크드인", "https://mail.google.com/mail/?authuser=me%40example.com#all/m1", 1)
    assert [(row["company"], row["title"], row["place"]) for row in mail["postings"]] == [(item.company, item.title, item.place) for item in ITEMS]
    assert mail["postings"][0] == {"company": "가상상점", "title": "서비스 기획자", "place": "서울(재택대면혼합근무)", "career": "", "deadline": "", "day": None,
                                   "link": "https://www.linkedin.com/jobs/view/4000000001", "found": None}
    assert [item["company"] for item in got["items"]] == ["가상상점", "가상무역", "가상은행"]
    assert got["pick"] | {"ready": True} == {"ready": True, "on": False, "saved_at": None, "working": False, "picks": [], "quiet": [], "empty": 0, "slack": False} and p.asked == []


def test_turning_it_on_sends_only_the_latest_pick(p):
    p.mail(at=datetime.now(UTC) - timedelta(days=2))
    p.case.check()
    p.on(slack=False)  # 켜자마자 이미 읽어 둔 메일부터 비교한다
    (row,) = p.listed()["picks"]
    assert row["slack"] is None
    with p.picks.engine.begin() as db:  # 그보다 먼저 온 메일에서 고른 것
        kept = dict(db.execute(select(mail_pick.picks)).mappings().one())
        db.execute(insert(mail_pick.picks).values(**kept | {"id": "older", "mail_id": "m0", "received_at": (datetime.now(UTC) - timedelta(days=3)).isoformat()}))
    p.call("PUT", "/slack/link", json={"url": HOOK})
    owner, now = kept["owner"], datetime.now(UTC)
    p.picks.run(owner, now)
    assert p.sent == []  # 켜기 전에 온 메일을 한꺼번에 보내지 않는다
    p.picks.run(owner, now, before=lambda owner: None)
    p.picks.run(owner, now, before=lambda owner: None)
    assert len(p.sent) == 1 and {x["id"]: x["slack"] for x in p.listed()["picks"]} == {row["id"]: "보냄", "older": None}
    assert p.call("POST", f"/mails/picks/{row['id']}/slack").json() == {"slack": "보냄"} and len(p.sent) == 1


def test_failed_slack_is_told_and_can_be_sent_again(p):
    p.on()
    p.reply = httpx.Response(404, text="no_service")
    p.mail()
    (row,) = p.check()["picks"]
    assert row["slack"] == "보내지 못함(HTTP_404)"
    link = p.call("GET", "/connections").json()["my_slack"]
    assert link["on"] and "다시 연결" in link["error"]
    p.reply = httpx.Response(200, text="ok")
    p.call("PUT", "/slack/link", json={"url": HOOK})
    assert p.call("GET", "/connections").json()["my_slack"]["error"] is None
    assert p.call("POST", f"/mails/picks/{row['id']}/slack").json()["slack"] == "보냄"


def test_without_slack_only_the_home_shows_it(p):
    p.on(slack=False)
    p.mail()
    (row,) = p.check()["picks"]
    assert row["slack"] is None and p.posts == []
    assert p.call("POST", f"/mails/picks/{row['id']}/slack").status_code == 409


def test_model_trouble_is_tried_three_times(p):
    p.answers = [RuntimeError("경력 내용")]
    p.on()
    p.mail()
    assert p.check()["quiet"] == []
    p.picks.run(DARA)
    p.picks.run(DARA)
    (row,) = p.listed()["quiet"]
    assert (row["decision"], row["why"]) == ("실패", "비교하지 못했어요.") and p.sent == []


def test_a_day_has_a_limit(p, monkeypatch):
    monkeypatch.setattr(mail_pick, "MAX_A_DAY", 1)
    p.on()
    p.mail("m1")
    p.mail("m2")
    assert len(p.check()["picks"]) == 1 and len(p.asked) == 1


def test_old_mails_do_not_use_up_the_limit_for_new_ones(p, monkeypatch):
    """12/28: 켜기 전 메일 40통이 하루 몫을 다 써서, 그날 온 메일은 읽고도 비교하지 않았다."""
    monkeypatch.setattr(mail_pick, "MAX_A_DAY", 1)
    p.answers = [BEST, BEST, BEST]
    for n in (3, 2):
        p.mail(f"old{n}", at=datetime.now(UTC) - timedelta(days=n))
    p.case.check()
    p.on()
    assert len(p.asked) == 1  # 지난 메일은 하루 몫(1통)까지만
    p.mail("new")
    p.check()
    p.picks.run(DARA)
    with p.picks.engine.connect() as db:
        done = set(db.execute(select(mail_pick.picks.c.mail_id)).scalars())
    assert "new" in done and len(done) == 2


def test_career_is_locked_and_removed_when_turned_off(p):
    p.on()
    p.mail()
    p.check()
    saved = dump(p.case.service.store.engine)
    for word in ("멤버십 앱 개편을", "이탈을 30% 줄였다", "사내 교육", "010-1234", "hooks.slack.com", "testonly00", "안내해 드립니다"):
        assert word not in saved
    assert p.call("DELETE", "/mails/profile").json() == {"ok": True}
    got = p.call("GET", "/mails").json()
    assert got["on"] and got["pick"]["on"] is False and got["pick"]["picks"] == []
    with p.case.service.store.engine.connect() as db:
        assert not db.execute(select(mail_pick.profiles)).all() and not db.execute(select(mail_pick.picks)).all()


@pytest.mark.parametrize("path", ["/mails", "/google"])
def test_turning_off_mail_reading_removes_the_career_too(p, path):
    p.on()
    p.call("DELETE", path)
    with p.case.service.store.engine.connect() as db:
        assert not db.execute(select(mail_pick.profiles)).all()


def test_turning_off_while_comparing_leaves_nothing(p):
    p.on()
    p.mail()
    compare = p.compare

    def off(messages):
        p.call("DELETE", "/mails/profile")
        return compare(messages)
    p.compare = off
    p.check()
    assert p.sent == [] and p.listed()["on"] is False
    with p.case.service.store.engine.connect() as db:
        assert not db.execute(select(mail_pick.picks)).all()


def test_who_can_turn_it_on(p):
    guest = {"Authorization": f"Bearer {p.case.client.post('/sessions').json()['session_id']}"}
    put = lambda head, query="?first=true", body=PROFILE: p.case.client.put(f"/mails/profile{query}", json=body, headers=head).status_code  # noqa: E731
    assert put(guest) == 403
    assert put(p.case.head, "") == 409  # 동의하고 켜기 전에는 새 내용도 받지 않는다
    assert put(p.case.head, body={"roles": [], "experiences": []}) == 422
    assert put(p.case.head) == 200 and put(p.case.head, "") == 200
    other = p.case.login("other-token")
    assert put(other) == 409  # 메일 읽기를 켜지 않은 계정
    p.skip_minute()
    p.mail()
    (row,) = p.check()["picks"]
    assert p.case.client.get(f"/mails/picks/{row['id']}", headers=other).status_code == 404
    assert p.case.client.put("/slack/link", json={"url": HOOK}, headers=guest).status_code == 403


@pytest.mark.parametrize("url", [
    "http://hooks.slack.com/services/T000/B000/testonly00", "https://hooks.slack.com.evil.example/services/T000/B000/testonly00",
    "https://evil.example/https://hooks.slack.com/services/T000/B000/testonly00", "https://hooks.slack.com/triggers/T000/1/testonly00",
    "https://hooks.slack.com/services/T000/B000/testonly00?x=1", "https://hooks.slack.com/services/T000/B000/../../testonly00", "xoxb-1",
])
def test_only_slack_webhooks_are_called(p, url):
    answer = p.call("PUT", "/slack/link", json={"url": url})
    assert answer.status_code == 422 and url not in answer.json()["detail"] and p.posts == []


def test_an_address_slack_refuses_is_not_saved(p):
    for reply in (httpx.Response(403, text="invalid_token"), httpx.ConnectError("https://hooks.slack.com/secret"), httpx.Response(302, headers={"location": "http://localhost"})):
        p.reply = reply
        answer = p.call("PUT", "/slack/link", json={"url": f" {HOOK}\n"})
        assert answer.status_code == 422 and "hooks" not in answer.json()["detail"]
    assert p.call("GET", "/connections").json()["my_slack"]["on"] is False


def test_booked_reminders_go_to_my_slack(p):
    team = []
    p.case.service.notifier = lambda settings, text: team.append(text)
    at = datetime.now(UTC) + timedelta(hours=1)
    book = lambda: p.call("POST", "/reminders", json={"title": "가상상점 <!channel> 제출", "at": at.isoformat(), "channels": ["slack"]})  # noqa: E731
    assert book().status_code == 403
    p.call("PUT", "/slack/link", json={"url": HOOK})
    assert p.call("GET", "/connections").json()["slack"] is True and book().status_code == 200
    p.case.client.app.state.reminders.run(at + timedelta(minutes=1))
    assert team == [] and p.posts[-1][0] == HOOK and "&lt;!channel&gt;" in p.posts[-1][1]["text"]
    assert p.call("DELETE", "/slack/link").json() == {"ok": True} and p.call("GET", "/connections").json()["slack"] is False


def test_server_checks_by_itself_through_the_day(p):
    p.on()
    p.mail()
    later = lambda hour, minute=0: p.case.later(hour=hour).replace(minute=minute)  # noqa: E731
    p.case.mails.rounds(later(7))
    assert p.asked == []
    p.case.mails.rounds(later(9))
    assert len(p.asked) == len(p.sent) == 1
    count = len(p.case.gmail.calls)
    p.case.mails.rounds(later(9, 5))
    assert len(p.case.gmail.calls) == count
    p.case.mails.rounds(later(9, 10))
    assert len(p.case.gmail.calls) == count + 1
    p.case.mails.rounds(later(23, 30))
    assert len(p.case.gmail.calls) == count + 1  # 밤에는 울리지 않는다


@pytest.mark.parametrize(("career", "title", "want"), [
    ("경력 3년-8년", "디자이너", (3, 8)), ("경력 3~10년", "", (3, 10)), ("경력5년↑", "", (5, None)), ("", "디자이너 (3년이상)", (3, None)), ("5+ years", "", (5, None)),
    ("신입·경력 3년 이상", "", (0, None)), ("경력무관", "", None), ("", "Media Professional (Contractor 1.5 years)", None), ("", "", None),
])
def test_asked_years(career, title, want):
    assert mail_pick.asked_years({"career": career, "title": title}) == want


@pytest.mark.parametrize(("text", "want"), [
    ("D-6", date(2027, 1, 2)), ("마감 14일전", date(2027, 1, 10)), ("마감일 27.01.31", date(2027, 1, 31)), ("2027-02-01", date(2027, 2, 1)), ("~01/05(화)", date(2027, 1, 5)), ("12월 30일", date(2026, 12, 30)),
    ("오늘 마감", date(2026, 12, 27)), ("D-DAY", date(2026, 12, 27)), ("상시채용", None), ("13/45", None), ("", None),
])
def test_last_day(text, want):
    assert alert_mails.last_day(text, date(2026, 12, 27)) == want


def test_regions():
    assert mail_pick.regions("서울(대면근무)") == {"서울"} and mail_pick.regions("Seoul, South Korea") == {"서울"}
    assert mail_pick.regions("경기 광주시") == {"경기"} and mail_pick.regions("광주 서구") == {"전남광주"} and mail_pick.regions("대한민국") == set()


def test_mail_words_cannot_call_everyone():
    assert my_slack.safe("<!channel> *굵게* 3~5년") == "&lt;!channel&gt; 굵게 3∼5년"


def test_turning_on_reads_recent_mails_again(p):
    """예전 방식으로 읽어 둔 메일에는 추천 공고와 지역이 없다. 켜자마자 결과가 보이게 최근 것만 다시 읽는다."""
    p.mail("old")
    p.mail("empty")
    p.mail("fine")
    now = datetime.now(UTC).isoformat()
    before = {"kind": "새 공고", "company": "가상상점", "title": "서비스 기획자", "change": "", "link": None, "found": None}
    with p.picks.engine.begin() as db:
        for mail_id, items in (("old", [before]), ("empty", []), ("fine", [before | {"place": "서울", "career": "", "deadline": "", "duties": ""}])):
            db.execute(insert(notes).values(owner=DARA, mail_id=mail_id, source="링크드인", received_at=now, items=items))
        db.execute(insert(notes).values(owner=DARA, mail_id="shop", source="", received_at=now, items=[]))  # 채용 사이트가 아닌 메일
        db.execute(insert(checks).values(owner=DARA, checked_at=(datetime.now(UTC) - timedelta(minutes=5)).isoformat(), read_until=now, error=None))
    p.answers = [NONE]
    assert p.on(slack=False).json()["pick"]["working"] is True
    assert sorted(p.case.gmail.opened()) == ["empty", "old"]
    got = p.listed()
    assert got["working"] is False and sorted(row["mail"].rsplit("/", 1)[1] for row in got["quiet"]) == ["empty", "fine", "old"]
    p.case.gmail.calls.clear()
    p.on(slack=False)  # 이미 켜져 있으면 다시 읽지 않는다
    assert p.case.gmail.calls == []


def test_a_message_being_sent_is_not_sent_twice(p):
    p.on()
    p.mail()
    (row,) = p.check()["picks"]
    path = f"/mails/picks/{row['id']}/slack"
    with p.picks.engine.begin() as db:
        db.execute(update(mail_pick.picks).values(slack="보내는 중"))
    assert p.call("POST", path).json() == {"slack": "보내는 중"} and len(p.sent) == 1
    with p.picks.engine.begin() as db:  # 보내다가 서버가 꺼졌다
        db.execute(update(mail_pick.picks).values(created_at=(datetime.now(UTC) - timedelta(minutes=5)).isoformat()))
    assert p.call("POST", path).json() == {"slack": "보냄"} and len(p.sent) == 2
