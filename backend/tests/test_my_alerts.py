"""마감·면접·바뀐 공고 알림을 내 슬랙으로(app/daily.py, app/my_alerts.py). 회사와 메일은 모두 지어낸 것이다."""
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from sqlalchemy import insert, literal, select

from app import daily, my_alerts, notify, real_postings as real, recheck
from app.alert_mails import Item, Items, notes
from app.apply_mails import Letter
from app.my_slack import links, mark
from tests.test_alert_mails import Case, case, make  # noqa: F401 - pytest가 쓰는 준비물
from tests.test_login import DARA, OTHER
from tests.test_mail_pick import HOOK, Picker, words
from tests.test_real_postings import URL, Board, job as posting
from tests.test_recheck import CHANGED, entrust, tomorrow
from tests.test_slack import KEY

ID, SECOND = "browser-0001", "browser-0002"
SITE = "https://stable-signal.vercel.app"
MAIL = {"sender": "사람인 <noreply@saramin.co.kr>", "subject": "[사람인] 스크랩한 공고가 변경되었습니다"}


def today(days=0) -> str:
    return str((datetime.now(daily.KST) + timedelta(days=days)).date())


def watch(**changes) -> dict:
    return {"name": "", "roles": ["서비스 기획"], "years": 4, "jobs": False, "deadlines": [], "interviews": [], "past": []} | changes


def due(company="가상상점", days=3, **more) -> dict:
    return {"company": company, "title": "서비스 기획자", "date": today(days), "ref": "app-1"} | more


class Mine(Picker):
    """내 슬랙을 연결한 계정(DARA). 팀 채널로 간 글은 team에 모인다."""

    def __init__(self, case):  # noqa: F811
        super().__init__(case)
        self.daily, self.team = case.client.app.state.daily, []
        self.service = case.service
        self.service.notifier = lambda settings, text: self.team.append(text)
        self.daily.fetch = lambda: ([], 0)

    def link(self):
        assert self.call("PUT", "/slack/link", json={"url": HOOK}).status_code == 200

    def save(self, id=ID, agree=True, check=True, key=None, head=None, **changes):
        headers = (head or self.case.head) | ({"X-Demo-Key": key} if key else {})
        return self.case.client.post("/alerts/watch", headers=headers, json={"id": id, "watch": watch(**changes), "agree": agree, "check": check})

    def rows(self, table):
        with self.daily.engine.connect() as db:
            return [dict(row) for row in db.execute(select(table)).mappings()]


@pytest.fixture
def me(case):  # noqa: F811
    return Mine(case)


def button(message: dict, n=0) -> tuple[str, str]:
    found = message["blocks"][-1]["elements"][n]
    return found["text"]["text"], found["url"]


# 마감·면접
def test_deadline_goes_to_my_slack_with_days_left_and_a_button(me):
    me.link()
    assert me.save(deadlines=[due()], interviews=[due("가상은행", 1, ref="")]).json() == {"ok": True}
    first, second = me.sent
    assert first["blocks"][0]["text"]["text"] == "⏰ 가상상점 지원 마감이 3일 남았어요"
    assert "*서비스 기획자*" in words(first) and "마감" in words(first) and button(first) == ("이어서 준비하기", f"{SITE}/applications/app-1")
    assert second["blocks"][0]["text"]["text"] == "🗓️ 내일은 가상은행 면접이 있어요!" and button(second) == ("면접 준비하기", f"{SITE}/applications")
    assert me.team == [] and {url for url, _ in me.posts} == {HOOK}
    me.save(deadlines=[due()])
    me.save(SECOND, deadlines=[due()])  # 다른 브라우저에서 같은 지원 건을 맡겨도
    assert len(me.sent) == 2
    listed = me.call("GET", f"/alerts?id={SECOND}").json()
    assert listed["slack"] is True and [row["kind"] for row in listed["alerts"]] == ["eve", "deadline"]


def test_nothing_is_kept_until_the_person_turns_it_on(me):
    me.link()
    assert me.save(agree=False, deadlines=[due()]).json() == {"ok": False} and me.rows(daily.watches) == [] and me.sent == []
    assert me.call("GET", "/connections").json()["my_slack"]["alerts"] is False
    me.save()
    assert me.call("GET", "/connections").json()["my_slack"]["alerts"] is True
    assert me.save(agree=False, deadlines=[due()]).json() == {"ok": True} and len(me.sent) == 1  # 켠 뒤에는 바뀐 내용만 새로 맡긴다


def test_without_my_slack_or_key_it_is_refused(me):
    assert me.save(deadlines=[due()]).status_code == 403
    assert me.save(key="wrong", deadlines=[due()]).status_code == 403


def test_my_alerts_never_reach_the_team_channel(case, me, monkeypatch):  # noqa: F811
    """시연 키가 있는 브라우저여도 내 슬랙을 연결했으면 팀 채널로 가지 않는다."""
    for name, value in (("demo_key", KEY), ("slack_enabled", True), ("slack_webhook_url", "https://hooks.slack.com/services/T/B/team")):
        monkeypatch.setattr(me.service.settings, name, value)
    assert me.save(key=KEY, agree=False, check=True, deadlines=[due()]).json() == {"ok": True}
    assert len(me.team) == 1 and me.sent == []  # 연결하기 전에는 지금처럼 팀 채널
    me.link()
    assert me.save(key=KEY, agree=False, deadlines=[due("가상은행")]).json() == {"ok": False}
    assert me.rows(daily.watches) == []  # 팀 채널로 맡겨 둔 것도 지웠다
    me.save(key=KEY, deadlines=[due("가상은행")])
    me.daily.run(force=True)
    assert len(me.team) == 1 and len(me.sent) == 1
    now = {"id": ID, "kind": "passed", "company": "가상상점", "ref": "me-1:app-7"}
    head = me.case.head | {"X-Demo-Key": KEY}
    assert me.case.client.post("/alerts/now", headers=head, json=now).json() == {"slack": "보냄"}
    assert me.case.client.post("/alerts/now", headers=head, json=now).json() == {"slack": None}
    assert len(me.team) == 1 and button(me.sent[-1]) == ("면접 준비하기", f"{SITE}/applications/app-7")


def test_a_browser_cannot_pretend_to_be_an_account(me, monkeypatch):
    monkeypatch.setattr(me.service.settings, "demo_key", KEY)
    for id in (mark(DARA), f"{mark(DARA)}:x"):
        assert me.save(id, key=KEY).status_code == 422
    me.link()
    me.save(deadlines=[due(days=30)])
    other = me.case.login("other-token")
    me.case.client.delete(f"/alerts/watch/{ID}", headers=other | {"X-Demo-Key": KEY})
    assert len(me.rows(daily.watches)) == 1
    assert me.case.client.get(f"/alerts?id={DARA}", headers=other | {"X-Demo-Key": KEY}).json()["alerts"] == []


def test_turning_off_and_disconnecting_delete_what_was_kept(me):
    me.link()
    me.save(deadlines=[due()])
    me.save(SECOND, deadlines=[due()])
    assert len(me.rows(daily.watches)) == 2
    me.call("DELETE", f"/alerts/watch/{ID}")
    assert me.rows(daily.watches) == me.rows(daily.agreed) == [] and len(me.rows(daily.alerts)) == 1
    me.save(deadlines=[due()])  # 다시 켜도 이미 보낸 소식은 또 보내지 않는다
    assert len(me.sent) == 1
    me.call("DELETE", "/slack/link")
    assert me.rows(daily.watches) == me.rows(daily.agreed) == me.rows(daily.alerts) == me.rows(links) == []


def test_a_dead_address_waits_for_a_new_one(me):
    me.link()
    me.reply = httpx.Response(404, text="no_service")
    me.save(deadlines=[due()])
    tried = len(me.posts)
    me.daily.run(force=True)
    assert len(me.posts) == tried and me.call("GET", f"/alerts?id={ID}").json()["slack"] is False  # 막힌 주소를 계속 부르지 않는다
    me.reply = httpx.Response(200, text="ok")
    me.link()
    me.daily.run(force=True)
    assert me.rows(daily.alerts)[0]["status"] == "보냄"


def test_one_person_checking_does_not_wake_the_others(me):
    me.link()
    me.save(check=False, deadlines=[due(days=30)])
    with me.daily.engine.begin() as db:
        db.execute(insert(daily.agreed).values(owner=OTHER, agreed_at="2026-01-01T00:00:00+00:00"))
        db.execute(insert(links).from_select(["owner", "box", "created_at"], select(literal(OTHER), links.c.box, links.c.created_at)))
        db.execute(insert(daily.watches).values(id=f"{mark(OTHER)}:b", body=watch(deadlines=[due()]), updated_at=datetime.now(UTC).isoformat()))
    me.save(deadlines=[due(days=30)])
    assert me.sent == []
    assert me.daily.run(force=True)["sent"] == 1


def test_new_posting_opens_the_real_page(me):
    me.link()
    now = datetime.now(UTC)
    text = "고객 데이터를 분석해 캠페인을 설계합니다.\nSQL로 데이터를 추출할 수 있는 분\n실험 결과를 근거로 의사결정을 이끈 분"
    me.daily.fetch = lambda: ([{"company": "당근", "board": "daangn", "id": "1", "title": "데이터 분석 담당자 <!channel>", "url": "https://example.com/1", "place": "SEOUL",
                                "text": text, "on": (now - timedelta(days=1)).isoformat()}], 0)
    me.service.model = me.service.model_light = None
    me.save(jobs=True, roles=["데이터 분석"])
    [message] = me.sent
    assert button(message) == ("공고 보기", "https://example.com/1") and "SEOUL" in words(message) and "<!channel>" not in words(message)


# 메일로 온 관심 공고
def changed(**more) -> Item:
    return Item(**({"kind": "바뀜", "company": "가상상점", "title": "서비스 기획자", "change": f"마감일 {today(1)} → {today(5)}", "link": 1} | more))


def mail_body(*items: Item) -> str:
    rows = "".join(f'<p><a href="https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=4900000{n}">{item.title}</a> {item.company} {item.change} {item.deadline}</p>' for n, item in enumerate(items, 1))
    return f"<p>스크랩한 공고가 변경되었습니다. 마감</p>{rows}"


def get(me, *items: Item, mail_id="m1", **more):
    me.items = list(items)
    me.mail(mail_id, **(MAIL | {"html": mail_body(*items)} | more))
    me.skip_minute()
    assert me.case.check().status_code == 200


def test_changed_posting_mail_says_what_changed_and_days_left(me):
    me.link()
    me.save()
    get(me, changed())
    [message] = me.sent
    day = datetime.fromisoformat(today(5))
    assert message["blocks"][0]["text"]["text"] == "🔔 가상상점 공고가 바뀌었어요"
    assert f"달라진 점: 마감일 {today(1)} → {today(5)}" in words(message) and f"{day.month}월 {day.day}일 마감 · 마감까지 5일 남았어요" in words(message)
    assert button(message) == ("이어서 준비하기", f"{SITE}/dashboard#mail-news")
    assert button(message, 1) == ("공고 보기", "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=49000001")
    me.skip_minute()
    me.case.check()
    assert len(me.sent) == 1  # 다시 확인해도 한 번만


def test_one_mail_is_one_message(me):
    me.link()
    me.save()
    soon = [changed(kind="마감 임박", title=f"기획자 {n}", change="", deadline="D-2", link=n) for n in range(1, 8)]
    get(me, *soon, changed(kind="추천", title="추천 공고", change="", link=8))
    [message] = me.sent
    text = words(message)
    assert "관심 공고 7개의 마감이 다가와요" in text and text.count("마감까지 2일 남았어요") == 5 and "그 밖의 2개는" in text and "추천 공고" not in text


def test_chosen_kinds_are_kept_for_mails(me):
    me.link()
    me.save(change=False)
    get(me, changed())
    assert me.sent == []
    get(me, changed(title="운영 기획자"), changed(kind="마감 임박", title="마감 공고", change="", deadline="D-1", link=2), mail_id="m2")
    [message] = me.sent
    assert "마감 공고" in words(message) and "운영 기획자" not in words(message)


def test_old_mails_and_people_who_did_not_turn_it_on_stay_quiet(me):
    me.link()
    get(me, changed(), at=datetime.now(UTC) - timedelta(minutes=1))
    assert me.sent == []  # 연결만 하고 켜지 않았다
    me.save()
    get(me, changed(title="지난 공고"), mail_id="m2", at=datetime.now(UTC) - timedelta(hours=2))
    assert me.sent == [] and len(me.rows(notes)) == 2  # 켜기 전에 온 메일. 홈에는 보인다
    get(me, changed(title="새 소식"), mail_id="m3")
    assert len(me.sent) == 1
    get(me, changed(title="<!channel> *공지*"), mail_id="m4")
    assert "<!channel>" not in words(me.sent[-1])


def test_failed_mail_alert_is_tried_again(me):
    me.link()
    me.save()
    me.reply = httpx.ReadTimeout("https://hooks.slack.com/secret")
    get(me, changed())
    assert me.rows(daily.alerts)[0]["status"] == "보내지 못함(TIMEOUT)"
    me.reply = httpx.Response(200, text="ok")
    my_alerts.tell_mails(me.daily, DARA)
    assert me.rows(daily.alerts)[0]["status"] == "보냄"


def test_turning_off_mail_reading_erases_mail_words_from_the_record(me):
    me.link()
    me.save()
    get(me, changed())
    assert "가상상점" in me.call("GET", f"/alerts?id={ID}").text
    me.call("DELETE", "/mails")
    assert me.call("GET", f"/alerts?id={ID}").json()["alerts"] == [] and "가상상점" not in str(me.rows(daily.alerts))


# 맡긴 실제 공고
@pytest.fixture
def board(me):
    me.service.real.fetch = Board(posting())
    me.service.model = None
    return me.service.real.fetch


def again(me, **more):
    return recheck.Recheck(me.service, tell=me.case.client.app.state.recheck.tell).run(tomorrow(**more))


def test_changed_real_posting_is_told_once(me, board):
    me.link()
    me.save()
    entrust(me.service, DARA)
    assert again(me)["judged"] == 0 and me.sent == []
    board.now = posting(CHANGED)
    assert again(me, days=2)["judged"] == 1
    [message] = me.sent
    assert "공고가 바뀌었어요" in message["blocks"][0]["text"]["text"] and "무엇이 바뀌었나요?" in words(message) and "A/B 테스트 경험" in words(message)
    assert button(message) == ("이어서 준비하기", f"{SITE}/inbox?tab=approvals") and button(message, 1)[0] == "공고 보기"
    assert again(me, days=3)["judged"] == 0 and len(me.sent) == 1 and me.team == []


def test_closed_posting_is_told_and_choices_are_respected(me, board):
    me.link()
    me.save()
    entrust(me.service, DARA)
    board.now = real.Gone("123")
    again(me)
    assert "마감됐어요" in me.sent[0]["blocks"][0]["text"]["text"]
    me.save(change=False)
    board.now = posting()
    again(me, days=2)
    assert len(me.sent) == 1


def test_broken_slack_does_not_break_the_judgment(me, board, monkeypatch):
    me.link()
    me.save()
    entrust(me.service, DARA)
    board.now = posting(CHANGED)
    monkeypatch.setattr(me.daily, "tell", lambda *args: 1 / 0)
    assert again(me)["failed"] == 0


def test_change_lines():
    changes = [{"kind": "우대 추가", "before": None, "after": "영어"}, {"kind": "우대 → 필수", "before": "SQL", "after": "SQL 경험"},
               {"kind": "마감 바뀜", "before": "2026-12-31 23:59", "after": "상시 (공고에 마감일이 없고, 지금 올라와 있음)"}, {"kind": "필수 요건 바뀜", "before": "2년", "after": "3년"},
               {"kind": "필수 삭제", "before": "Python", "after": None}]
    assert notify.change_lines(changes) == ["마감: 12월 31일 → 상시채용", "우대에서 필수로: SQL 경험", "필수 요건: 2년 → 3년", "빠진 필수 요건: Python", "새 우대 요건: 영어"]


# 시그 레이더 › 내 알림
def test_radar_lists_everything_sent_to_my_slack_newest_first(me):
    """매일 아침 소식, 메일에서 고른 공고, 지원 결과·면접 메일, 예약 알림이 한 목록에 모인다. 다른 계정에는 보이지 않는다."""
    from tests.test_apply_mails import INTERVIEW, LETTER, SENDER, SUBJECT

    me.on()
    me.mail()
    me.check()
    me.save(deadlines=[due()])
    pick, deadline = me.sent
    pairs = {Letter: lambda messages: LETTER, Items: me.read}
    me.service.model.with_structured_output.side_effect = lambda schema: type("Writer", (), {"invoke": staticmethod(pairs.get(schema, me.compare))})
    assert me.call("PUT", "/mails/apply").status_code == 200
    me.skip_minute()
    me.case.gmail.put("a1", sender=SENDER, subject=SUBJECT, plain=INTERVIEW, at=datetime.now(UTC) + timedelta(seconds=5))
    me.check()
    at = datetime.now(UTC) + timedelta(hours=1)
    me.call("POST", "/reminders", json={"title": "가상상점 제출", "at": at.isoformat(), "channels": ["slack"]})
    me.call("POST", "/reminders", json={"title": "아직 오지 않은 알림", "at": (at + timedelta(days=1)).isoformat(), "channels": ["slack"]})
    me.case.client.app.state.reminders.run(at + timedelta(minutes=1))

    got = me.call("GET", f"/alerts?id={ID}").json()["alerts"]
    kinds = {row["kind"]: row for row in got}
    assert len(got) == 4 and got[0]["kind"] == "reminder" and {row["status"] for row in got} == {"보냄"}
    assert [row["created_at"] for row in got] == sorted((row["created_at"] for row in got), key=datetime.fromisoformat, reverse=True)
    assert kinds["pick"]["text"] == "📬 링크드인 메일 속 공고 4개 중 1개를 골랐어요\n가상상점 · 서비스 기획자" and kinds["pick"]["detail"]["url"] == button(pick)[1].removeprefix(SITE)
    assert "가상상점 지원 마감이 3일 남았어요" in kinds["deadline"]["text"] and "가상상점" in words(deadline)
    assert "가상전자 면접 안내가 왔어요" in kinds["apply"]["text"] and "남았어요" not in kinds["apply"]["text"] and kinds["apply"]["detail"]["title"] == "메일 보기"
    assert kinds["reminder"]["text"] == "🔔 가상상점 제출"
    for place in (me.picks, me.case.client.app.state.apply, me.case.client.app.state.reminders):
        assert place.sent(OTHER, 40) == []


def test_passed_message_does_not_claim_work_that_was_not_done(me):
    """로그인한 사람의 면접 준비 자료는 저절로 만들지 않는다 (12/28 다라)."""
    me.link()
    me.save()
    assert me.call("POST", "/alerts/now", json={"id": ID, "kind": "passed", "company": "가상상점", "ref": "me-1:app-7"}).json() == {"slack": "보냄"}
    assert "만들어 뒀" not in str(me.sent[-1]) and "예상 질문으로 연습" in str(me.sent[-1])
