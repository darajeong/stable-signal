"""지원한 회사가 보낸 메일 읽기(app/apply_mails.py). 메일과 회사, 사람은 모두 지어낸 것이다."""
import json
from datetime import UTC, date, datetime, timedelta

import httpx
import pytest
from sqlalchemy import select

from app import alert_mails, apply_mails, my_slack
from app.alert_mails import Items, hide
from app.apply_mails import Letter, conceal, day_of, headline, lines, message, newest, note, passed, shown, titled
from tests.naver_server import ID, PASSWORD, NaverServer
from tests.test_alert_mails import case, make  # noqa: F401 - pytest가 쓰는 준비물
from tests.test_delete_account import dump

HOOK = "https://hooks.slack.com/services/T000/B000/testonly00"
SOON = (datetime.now(alert_mails.KST) + timedelta(days=5)).date()
WHEN = f"{SOON.month}/{SOON.day}({'월화수목금토일'[SOON.weekday()]}) 14:00~14:40"
INTERVIEW = f"""안녕하세요, 홍길동님.
가상전자 채용팀입니다. 서비스 기획 직무 1차 면접을 안내드립니다.
일시: {WHEN}
방법: Zoom 화상 면접
접속 링크: https://zoom.example.com/j/123456789?pwd=secretpwd
회의 ID: 123 4567 8901
암호: qwer12
준비물: 신분증, 포트폴리오
문의: 이가상 매니저 02-123-4567, 010-1234-5678, hr@gasang.example
본 메일은 발신전용으로 회신되지 않습니다."""
LETTER = Letter(kind="면접", company="가상전자", role="서비스 기획", when=WHEN, place="Zoom 화상 면접", bring=["신분증", "포트폴리오"], due="")
SUBJECT = "[가상전자] 1차 면접 안내"
SENDER = "가상전자 채용팀 <recruit@gasang.example>"


# 제목으로 고르기
@pytest.mark.parametrize("subject", [
    "[가상전자] 전형결과 안내", "가상은행 신입 채용 서류전형 결과가 발표되었습니다", "[가상상점] 1차 면접 안내(9/27 금 13:30)", "RE: 면접 일정 확인 요청드립니다", "가상물류 입사지원서 작성 안내 (~2/24(월) 8:00)",
    "[가상전자] 최종 합격 및 입사 안내", "포지션 제안드립니다", "Interview invitation - Gasang", "Your application to Gasang", "가상전자 채용 절차 안내"])
def test_mail_about_an_application_is_opened(subject):
    assert titled(subject)


@pytest.mark.parametrize("subject", [
    "(광고) 서류 합격하면 100만 원!", "[광고] 면접 준비는 이렇게", "이 회사에서 홍길동님을 원하고 있어요!", "면접 특강 신청하세요", "건강검진 결과 안내", "대출 심사 결과 안내", "카드 명세서가 도착했습니다", "장학금 지원 결과 안내",
    "오늘 저녁 뭐 먹지?", "AD) 합격 자소서 모음"])
def test_other_mail_is_not_opened(subject):
    assert not titled(subject)


# 본문 다듬기
def test_the_old_mail_below_is_cut():
    text = "네, 1/8(목) 14:00에 뵙겠습니다.\n감사합니다.\n-----Original Message-----\nFrom: 홍길동\n12/30(화) 10:00은 어떠신가요?"
    assert newest("RE: 면접 일정", text) == "네, 1/8(목) 14:00에 뵙겠습니다.\n감사합니다."
    assert "12/30" not in newest("RE: 면접", "확인했습니다.\n2026년 12월 20일 (일) 오후 3:00, 가상전자 <(이메일)>님이 작성:\n12/30(화) 10:00")
    assert "12/30" not in newest("RE: Interview", "See you then.\nOn Mon, Dec 21, 2026 at 3:00 PM Gasang <(이메일)> wrote:\n12/30")


def test_a_forwarded_mail_is_read():
    text = "---------- Forwarded message ---------\n보낸사람: 가상전자\n날짜: 2026년 12월 20일\n제목: 면접 안내\n받는사람: 나\n면접은 1/8(목) 14:00입니다."
    assert newest("Fwd: 면접 안내", text) == "면접은 1/8(목) 14:00입니다."
    assert newest("RE: 면접 안내", text) == ""


def test_private_things_never_reach_the_ai():
    sent = conceal(hide(INTERVIEW))
    for secret in ("홍길동", "이가상", "02-123-4567", "010-1234-5678", "hr@gasang", "zoom.example.com", "secretpwd", "123 4567 8901", "qwer12"):
        assert secret not in sent
    assert "Zoom 화상 면접" in sent and WHEN in sent
    assert conceal("연봉 5,000만원, 사이닝 보너스 300만 원") == "연봉 (금액), 사이닝 보너스 (금액)"
    assert conceal("문의 +82-10-1234-5678 / 1588-1234 / 0212345678") == "문의 (전화번호) / (전화번호) / (전화번호)"
    assert conceal("가상상점 채용팀 이가온입니다.") == "가상상점 채용팀 (이름)입니다." and conceal(hide("나가상 지원자님")) == "(이름) 회원님"
    assert conceal("김가상 드림") == "(이름) 드림" and conceal("박가상 수석님") == "박가상 수석님"  # '수석님'은 hide가 먼저 '회원님'으로 바꾼다
    assert conceal(hide("박가상 수석님 안녕하세요")) == "(이름) 회원님 안녕하세요"


@pytest.mark.parametrize("text", ["브랜드 매니저 1/8 원격 면접, 3층 회의실", "마케팅 매니저", "채용팀 대리", "신규 프로젝트 2건", "2026-01-08 14:00", "1월 8일(목) 14:00~15:00", "신입 사원 채용", "인사팀 드림", "가상상점 채용팀 서류 담당자입니다", "나라 장터", "나의 일정"])
def test_ordinary_words_are_left_alone(text):
    assert conceal(text) == text


@pytest.mark.parametrize(("text", "expected"), [
    ("1/8(목) 14:00~14:40", "2026-01-08"), ("'26.1.8(목) 13:30", "2026-01-08"), ("1.8(목) 15:00~15:30", "2026-01-08"), ("2026년 1월 8일 목요일 오후 2시", "2026-01-08"),
    ("Jan 8, 2026 10:00am-10:45am (GMT+09:00) Seoul", "2026-01-08"), ("8 January 2026", "2026-01-08"),
    ("1/8(금) 14:00", None), ("추후 안내", None), ("", None)])
def test_day_in_a_mail(text, expected):
    got = day_of(text, date(2025, 12, 28))
    assert (got.isoformat() if got else None) == expected


def test_a_due_range_ends_on_its_last_day():
    received = date(2025, 12, 28)
    assert day_of("1/5(월) ~ 1/7(수) 18:00", received, last=True) == date(2026, 1, 7)
    assert day_of("1/5(월) 09:00~18:00", received, last=True) == date(2026, 1, 5)
    assert day_of("~1/7(수) 8:00", received, last=True) == date(2026, 1, 7)


# 읽기
class Reader:
    """읽을 메일마다 정해 둔 답을 준다."""

    def __init__(self, case):  # noqa: F811
        self.case, self.answer, self.asked, self.posts, self.reply = case, LETTER, [], [], httpx.Response(200, text="ok")
        self.apply = case.client.app.state.apply
        self.apply.slack.http = httpx.Client(transport=httpx.MockTransport(self.hook))
        case.service.model.with_structured_output.side_effect = lambda schema: type("Writer", (), {
            "invoke": staticmethod(self.other if schema is Items else self.read)})
        case.connect()

    def other(self, messages):
        return Items(items=[])

    def read(self, messages):
        self.asked.append(messages[1][1])
        if isinstance(self.answer, Exception):
            raise self.answer
        return self.answer

    def hook(self, request):
        self.posts.append(json.loads(request.content))
        return self.reply

    def call(self, method, path, **more):
        return self.case.client.request(method, path, headers=self.case.head, **more)

    def on(self, slack=True):
        if slack:
            assert self.call("PUT", "/slack/link", json={"url": HOOK}).status_code == 200
            self.posts.clear()
        got = self.call("PUT", "/mails/apply")
        assert got.status_code == 200, got.text
        return got.json()

    def put(self, mail_id="a1", subject=SUBJECT, text=INTERVIEW, sender=SENDER, at=None):
        self.case.gmail.put(mail_id, sender=sender, subject=subject, plain=text, at=at or datetime.now(UTC))

    def check(self):
        self.apply.service.store.engine  # noqa: B018
        self.case.mails.fresh.add(self.case.mails.picks and next(iter(self.apply.owners()), ""))
        return self.case.check().json()["apply"]

    def said(self):
        return "\n".join(json.dumps(post, ensure_ascii=False) for post in self.posts)


@pytest.fixture
def me(case):  # noqa: F811
    return Reader(case)


def test_nothing_is_looked_at_until_it_is_turned_on(me):
    me.put()
    me.case.check()
    assert me.asked == [] and "a1" not in me.case.gmail.opened()
    assert me.case.listed()["apply"] | {"slack": None} == {"ready": True, "on": False, "items": [], "slack": None}


def test_interview_mail_goes_to_my_slack_once(me):
    assert me.on()["checking"] is True
    me.put()
    got = me.check()
    row = got["items"][0]
    assert {k: row[k] for k in ("kind", "company", "role", "when", "when_day", "place", "bring", "online", "slack")} == {
        "kind": "면접", "company": "가상전자", "role": "서비스 기획", "when": WHEN, "when_day": SOON.isoformat(), "place": "Zoom 화상 면접", "bring": ["신분증", "포트폴리오"], "online": True, "slack": "보냄"}
    assert len(me.posts) == 1
    said = me.said()
    assert "가상전자 면접 안내가 왔어요" in said and f"일시: {WHEN.replace("~", "∼")} · 5일 남았어요" in said and "준비할 것: 신분증, 포트폴리오" in said and "링크와 비밀번호는 메일에서" in said
    assert "zoom.example" not in said and "secretpwd" not in said and "qwer12" not in said
    me.check()
    assert len(me.posts) == 1 and len(me.asked) == 1
    kept = dump(me.apply.engine)
    assert "가상전자" not in kept and "신분증" not in kept and SUBJECT not in kept  # 잠가서 저장한다


def test_a_result_says_only_that_it_is_out(me):
    me.on()
    me.answer = Letter(kind="결과", company="가상은행", role="최종 합격자", when="1/8(목)", place="본사", bring=["신분증"], due="1/9(금)")
    me.put(subject="[가상은행] 최종 합격을 축하드립니다", text="가상은행입니다. 최종 합격자 발표 결과, 합격하셨습니다. 1/8(목) 본사 신분증 1/9(금)", sender="recruit@bank.example")
    row = me.check()["items"][0]
    assert (row["when"], row["place"], row["bring"], row["due"], row["role"]) == ("", "", [], "", "")
    said = me.said()
    assert "가상은행 지원 결과가 나왔어요" in said and "합격" not in said and "축하" not in said


def test_words_not_in_the_mail_are_dropped(me):
    me.on()
    me.answer = LETTER.model_copy(update={"company": "다른회사", "when": "1/9(금) 10:00", "place": "부산", "bring": ["신분증", "노트북"]})
    me.put()
    row = me.check()["items"][0]
    assert (row["company"], row["when"], row["place"], row["bring"]) == ("", "", "", ["신분증"])
    assert "🗓️ 면접 안내가 왔어요" in me.said() and "일시는 메일에서 확인해 주세요" in me.said()


def test_ads_and_plain_mail_stay_closed(me):
    me.on()
    me.put("ad", subject="(광고) 서류 합격하면 100만 원!")
    me.put("want", subject="이 회사에서 홍길동님을 원하고 있어요!")
    me.put("bank", subject="카드 명세서가 도착했습니다")
    me.answer = Letter(kind="기타", company="")
    me.put("news", subject="합격 자기소개서 모음집", text="이번 주 합격 자기소개서")
    assert me.check()["items"] == [] and me.posts == []
    assert me.case.gmail.opened() == ["news"]
    me.check()
    assert me.case.gmail.opened() == ["news"]  # 챙길 것이 없던 메일도 다시 열지 않는다


def test_my_own_reply_is_skipped(me, monkeypatch):
    me.on()
    me.put("mine", subject="RE: 면접 일정 확인")
    real = type(me.case.gmail).__call__

    def labelled(self, request):
        got = real(self, request)
        body = json.loads(got.content)
        return httpx.Response(200, json=body | {"labelIds": ["SENT"]}) if request.url.path.endswith("/mine") else got
    monkeypatch.setattr(type(me.case.gmail), "__call__", labelled)
    assert me.check()["items"] == [] and me.asked == []


def test_mail_from_before_is_shown_but_not_sent(me):
    me.put("old", at=datetime.now(UTC) - timedelta(days=1))
    me.on()
    assert [row["slack"] for row in me.check()["items"]] == [None] and me.posts == []


def test_a_past_interview_is_gone(me):
    me.on()
    me.answer = LETTER.model_copy(update={"when": "1/2 10:00"})
    me.put(text=INTERVIEW.replace(WHEN, "1/2 10:00"))
    me.check()
    row = shown(LETTER.model_dump() | {"online": False, "when": "1/8(목) 14:00", "due": "1/6(화)"}, "2025-12-28T00:00:00+00:00")
    assert [passed(row, date(2026, 1, day)) for day in (6, 8, 9)] == [False, False, True]
    assert "일시: 1/8(목) 14:00 · 내일이에요" in lines(row, date(2026, 1, 7)) and "답장 기한: 1/6(화) · 오늘이에요" in lines(row, date(2026, 1, 6))


def test_a_mail_that_fails_is_read_again_and_then_left(me):
    me.on()
    me.answer = RuntimeError("비밀 내용")
    me.put()
    for _ in range(5):
        me.check()
    assert len(me.asked) == 3 and me.case.listed()["error"] is None


def test_turning_off_erases_everything(me):
    me.on()
    me.put()
    me.check()
    assert me.call("DELETE", "/mails/apply").json() == {"ok": True}
    with me.apply.engine.connect() as db:
        assert not db.execute(select(apply_mails.mails)).all() and not db.execute(select(apply_mails.readers)).all()
    assert me.case.listed()["on"] is True  # 채용 사이트 소식은 그대로다


def test_leaving_the_mailbox_turns_it_off(me):
    me.on()
    me.put()
    me.check()
    me.call("DELETE", "/mails")
    with me.apply.engine.connect() as db:
        assert not db.execute(select(apply_mails.mails)).all() and not db.execute(select(apply_mails.readers)).all()
    assert me.call("PUT", "/mails/apply").status_code == 409


def test_it_is_checked_often(me):
    me.on()
    me.put()
    later = me.case.later(1, 12)
    me.case.mails.rounds(later)
    me.put("a2", at=later)
    me.case.mails.rounds(later + timedelta(minutes=11))
    assert "a2" in me.case.gmail.opened()


def test_naver_shows_only_sender_and_subject_first(case, monkeypatch):  # noqa: F811
    server = NaverServer()
    try:
        case.service.naver.dial = server.dial
        me = Reader(case)
        assert me.call("PUT", "/mails/naver", json={"name": ID, "password": PASSWORD}).status_code == 200
        server.said.clear()
        case.mails.fresh.add(next(iter(case.service.naver.owners())))
        me.case.check()
        assert not server.heard("FROM SUBJECT")  # 켜지 않은 사람의 제목은 보지 않는다
        server.put(sender=SENDER, subject=SUBJECT, plain=INTERVIEW)
        server.put(sender="친구 <friend@sample.example>", subject="주말에 뭐 해?", plain="비밀 이야기")
        me.on()
        got = me.check()
        assert [row["company"] for row in got["items"]] == ["가상전자"]
        assert got["items"][0]["mail"] == "https://mail.naver.com/"
        assert len(server.heard("BODY.PEEK[]")) == 1  # 친구 메일의 본문은 열지 않는다
    finally:
        server.close()


# 시험 알림
def test_sample_alert_looks_like_the_real_one(me):
    assert me.call("POST", "/slack/test").status_code == 409
    me.call("PUT", "/slack/link", json={"url": HOOK})
    me.posts.clear()
    assert me.call("POST", "/slack/test").json() == {"ok": True}
    said = me.said()
    for words in ("시험 알림이에요", "링크드인 메일 속 공고 5개 중 1개를 골랐어요", "왜 이 공고예요?", "지원 전에 확인하세요", "나머지 4개는요?", "이 공고로 지원 준비하기", "다른 공고 보기"):
        assert words in said
    assert "/jobs/mail?pick=sample" in said and "/jobs?reco=1" in said  # 진짜와 같은 화면을 연다
    me.reply = httpx.Response(500)
    assert me.call("POST", "/slack/test").status_code == 502


def test_every_kind_has_its_own_words():
    base = shown(LETTER.model_dump() | {"online": False, "company": "가상전자", "when": "", "place": "", "bring": [], "due": ""}, "2026-12-28T00:00:00+00:00")
    for kind in apply_mails.HEADS:
        row = base | {"kind": kind}
        assert headline(row).startswith(apply_mails.HEADS[kind][0]) and note(row)
        assert message(row, "https://mail.naver.com/", "https://site.example", date(2026, 12, 28))["blocks"][-1]["elements"][0]["text"]["text"] == "네이버 메일 열기"
    assert my_slack.safe("<!channel>") not in headline(base)
