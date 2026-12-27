"""네이버 메일 읽기(app/naver_mail.py)와 두 메일함을 함께 읽는 일(app/alert_mails.py)."""
import logging
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app import alert_mails, naver_mail
from app.alert_mails import Item
from tests.naver_server import ID, KOREAN, PASSWORD, NaverServer, ago
from tests.test_alert_mails import CHANGED, GOOD, VIEW, case, make, rows  # noqa: F401 - pytest가 쓰는 준비물
from tests.test_delete_account import dump
from tests.test_login import DARA


@pytest.fixture
def naver(case):  # noqa: F811
    server = NaverServer()
    case.mails.naver.dial = server.dial
    yield server
    server.close()


def link(case, name=ID, password=PASSWORD, head=None):  # noqa: F811
    return case.client.put("/mails/naver", json={"name": name, "password": password}, headers=head or case.head)


def later(case):  # noqa: F811
    """누를 때마다 2분씩 지난 것처럼 해서 '지금 확인'을 누른다."""
    case.minutes = getattr(case, "minutes", 0) + 2
    case.mails.check(DARA, datetime.now(UTC) + timedelta(minutes=case.minutes), by_hand=True)
    return case.listed()


def test_connecting_reads_naver_right_away(case, naver):  # noqa: F811
    naver.put(html=CHANGED, at=ago(hours=2))
    made = link(case).json()
    assert made["on"] is made["checking"] is True and made["boxes"]["naver"] == {"ready": True, "on": True, "email": f"{ID}@naver.com", "error": None}
    got = case.listed()
    assert got["error"] is None and got["email"] == f"{ID}@naver.com" and got["read"] == 1
    assert [(i["kind"], i["company"], i["title"], i["change"], i["link"], i["source"], i["mail"]) for i in got["items"]] == [
        ("바뀜", "㈜크래프톤", "데이터 분석가 (경력)", "마감일 12/31 → 1/10", VIEW, "사람인", "https://mail.naver.com/")]
    assert "010-1234-5678" not in case.seen[0] and "안형준" not in case.seen[0]
    assert not case.gmail.calls  # Gmail은 켜지 않았다


def test_only_senders_are_looked_at_and_nothing_is_changed(case, naver):  # noqa: F811
    ours = naver.put(html=CHANGED)
    friend = naver.put(sender="친구 <friend@example.com>", subject="비밀 이야기")
    naver.put(sender="사람인 <saramin@evil.example>", subject="가짜")
    old = naver.put(at=ago(days=9))
    naver.put(folder='"Sent Messages"'), naver.put(folder='"Junk"'), naver.put(folder='"Deleted Messages"')
    link(case)
    fetched = naver.heard("UID FETCH")
    assert [line for line in fetched if "SUBJECT" in line] == [f"UID FETCH {ours} (UID RFC822.SIZE BODY.PEEK[HEADER.FIELDS (SUBJECT MESSAGE-ID)])"]
    assert [line for line in fetched if "PEEK[]" in line] == [f"UID FETCH {ours} (UID BODY.PEEK[])"]
    assert all("PEEK" in line for line in fetched) and friend and old
    assert naver.heard("EXAMINE") and not naver.heard("SELECT") and not naver.heard("STORE") and not naver.heard("EXPUNGE") and not naver.heard("MOVE")
    assert {line.split(" ", 1)[1] for line in naver.heard("EXAMINE")} == {'"INBOX"', KOREAN}
    assert len(case.seen) == 1


@pytest.mark.parametrize("uid_last", [False, True])
def test_mails_in_other_folders_and_old_korean_letters(case, naver, uid_last):  # noqa: F811
    naver.uid_last = uid_last
    naver.put(html=CHANGED, folder=KOREAN, charset="euc-kr", subject="[사람인] 스크랩한 공고가 변경되었습니다")
    naver.put(html=CHANGED, name="<same@sample.example>"), naver.put(html=CHANGED, name="<same@sample.example>", folder=KOREAN)  # 같은 메일이 두 곳에
    link(case)
    assert case.listed()["read"] == 2 and len(case.seen) == 2
    assert all("스크랩한 공고가 변경되었습니다" in text and "데이터 분석가 (경력)" in text for text in case.seen)


def test_the_same_mail_is_not_read_twice(case, naver):  # noqa: F811
    naver.put(html=CHANGED)
    link(case)
    later(case)
    assert len(case.seen) == 1
    naver.put(html=CHANGED, at=datetime.now(UTC) + timedelta(seconds=90))
    assert later(case)["read"] == 2 and len(case.seen) == 2


@pytest.mark.parametrize(("name", "password", "why"), [
    ("sample_user@gmail.com", PASSWORD, "네이버 아이디"), ("한글아이디", PASSWORD, "네이버 아이디"), ('a" NOOP', PASSWORD, "네이버 아이디"),
    (ID, "my-Secret!23", "평소 쓰는 비밀번호 말고"), (ID, "short", "평소 쓰는 비밀번호 말고"), (ID, "WRONGWRONG12", "IMAP 설정"), ("someone_else", PASSWORD, "IMAP 설정")])
def test_wrong_input_is_not_saved(case, naver, caplog, name, password, why):  # noqa: F811
    caplog.set_level(logging.DEBUG)
    got = link(case, name, password)
    assert got.status_code == 422 and why in got.json()["detail"]
    assert case.listed()["on"] is False
    assert password not in caplog.text and password not in got.text
    assert bool(naver.said) is (why == "IMAP 설정")  # 모양이 다르면 네이버에 묻지 않는다


def test_spaces_and_the_full_address_are_fine(case, naver):  # noqa: F811
    assert link(case, f" {ID.upper()}@naver.com ", "ABCD 1234-EFGH").status_code == 200


def test_the_password_is_locked_and_never_shown(case, naver, caplog):  # noqa: F811
    caplog.set_level(logging.DEBUG)
    naver.put(html=CHANGED)
    made = link(case)
    assert PASSWORD not in made.text + case.client.get("/mails", headers=case.head).text + caplog.text
    assert PASSWORD not in dump(case.service.store.engine)


def test_naver_trouble_is_not_a_wrong_password(case, naver):  # noqa: F811
    naver.refuse = "[UNAVAILABLE]"
    assert "잠시 뒤" in link(case).json()["detail"]
    naver.refuse = None
    case.mails.naver.dial = lambda: (_ for _ in ()).throw(TimeoutError())
    assert "잠시 뒤" in link(case).json()["detail"]


def test_guessing_passwords_is_stopped(case, naver):  # noqa: F811
    codes = [link(case, password=f"WRONGWRONG{n:02d}").status_code for n in range(11)]
    assert codes == [422] * 10 + [429] and len(naver.heard("LOGIN")) == 10


def test_guests_cannot_connect(case, naver):  # noqa: F811
    guest = {"Authorization": f"Bearer {case.client.post('/sessions').json()['session_id']}"}
    assert link(case, head=guest).status_code == 403 and not naver.said


def test_a_refused_password_is_not_tried_again_all_day(case, naver):  # noqa: F811
    link(case)
    naver.refuse = "[AUTHENTICATIONFAILED]"
    now, before = datetime.now(UTC), len(naver.heard("LOGIN"))
    logins = lambda: len(naver.heard("LOGIN")) - before  # noqa: E731
    case.mails.check(DARA, now + timedelta(minutes=2))
    assert logins() == 1
    for minutes in (20, 40, 600):
        case.mails.check(DARA, now + timedelta(minutes=minutes))
    got = case.listed()
    assert logins() == 1 and "다시 연결해 주세요" in got["error"] and got["boxes"]["naver"]["error"] == got["error"]
    case.mails.check(DARA, now + timedelta(minutes=700), by_hand=True)  # 본인이 누르면 바로 해 본다
    assert logins() == 2
    naver.refuse = None
    case.mails.check(DARA, now + timedelta(minutes=700) + timedelta(days=1, minutes=1))
    assert logins() == 3 and case.listed()["error"] is None and case.listed()["boxes"]["naver"]["error"] is None


def test_a_cut_line_is_told_and_read_next_time(case, naver):  # noqa: F811
    link(case)
    naver.put(html=CHANGED)
    for word in ("LIST", "UID SEARCH", "PEEK[]"):
        naver.cut = word
        got = later(case)
        assert "연결이 끊겼어요" in got["error"] and got["items"] == [] and got["boxes"]["naver"]["error"] is None
    naver.cut = None
    assert later(case)["read"] == 1


def test_one_closed_folder_does_not_stop_the_rest(case, naver):  # noqa: F811
    naver.locked = {KOREAN}
    naver.put(html=CHANGED)
    link(case)
    assert case.listed()["read"] == 1 and case.listed()["error"] is None


# Gmail과 네이버를 함께
def test_both_mailboxes_are_read_together(case, naver):  # noqa: F811
    case.connect()
    case.gmail.put("m1", at=ago(hours=1))
    naver.put(html=CHANGED, at=ago(hours=3))
    case.answers = [GOOD, Item(kind="추천", company="", title="데이터 분석가 (경력)", change="", link=1)]
    link(case)
    got = case.listed()
    assert got["read"] == 2 and got["email"] == f"me@example.com, {ID}@naver.com"
    assert [mail["mail"] for mail in got["mails"]] == ["https://mail.google.com/mail/?authuser=me%40example.com#all/m1", "https://mail.naver.com/"]


def test_turning_gmail_on_right_after_naver_does_not_wait(case, naver):  # noqa: F811
    link(case)
    case.connect()
    case.gmail.put("m1")
    assert case.client.post("/mails/check", headers=case.head).json()["read"] == 1
    assert case.client.post("/mails/check", headers=case.head).status_code == 429  # 그다음부터는 1분을 기다린다


def test_trouble_in_one_mailbox_does_not_stop_the_other(case, naver):  # noqa: F811
    case.connect()
    link(case)
    case.gmail.fail = 500
    naver.put(html=CHANGED)
    got = later(case)
    assert got["read"] == 1 and got["error"] == "구글이 거절했어요(HTTP 500)."
    case.gmail.fail, naver.refuse = None, "[AUTHENTICATIONFAILED]"
    case.gmail.put("m1")
    got = later(case)
    assert got["read"] == 2 and "네이버" in got["error"]
    case.client.delete("/mails/naver", headers=case.head)
    assert case.listed()["error"] is None  # 끊은 메일함의 오류는 남지 않는다


@pytest.mark.parametrize(("path", "left"), [("/mails/naver", "gmail"), ("/mails", "naver"), ("/google", "naver")])
def test_leaving_one_mailbox_keeps_the_other(case, naver, path, left):  # noqa: F811
    case.connect()
    case.gmail.put("m1")
    naver.put(html=CHANGED)
    link(case)
    assert rows(case) == 3
    assert case.client.delete(path, headers=case.head).json() == {"ok": True, "on": True}
    got = case.listed()
    assert got["on"] and got["read"] == 1 and {name for name, box in got["boxes"].items() if box["on"]} == {left}
    with case.service.store.engine.connect() as db:
        assert [mail_id.startswith(naver_mail.MARK) for mail_id in db.execute(select(alert_mails.notes.c.mail_id)).scalars()] == [left == "naver"]
    other = "/mails/naver" if left == "naver" else "/mails"
    assert case.client.delete(other, headers=case.head).json() == {"ok": True, "on": False}
    assert rows(case) == 0 and case.listed()["on"] is False


def test_leaving_while_reading_leaves_nothing(case, naver):  # noqa: F811
    link(case)
    naver.put(html=CHANGED)
    answer = case.answer

    def off(messages):
        case.client.delete("/mails/naver", headers=case.head)
        return answer(messages)
    case.service.model.with_structured_output.return_value.invoke = off
    case.mails.check(DARA, datetime.now(UTC) + timedelta(minutes=2))
    assert rows(case) == 0


def test_another_naver_id_starts_over(case, naver, monkeypatch):  # noqa: F811
    naver.put(html=CHANGED)
    link(case)
    assert case.listed()["read"] == 1
    monkeypatch.setattr("tests.naver_server.ID", "second_user")
    naver.folders['"INBOX"'][1].clear()
    assert link(case, "second_user").status_code == 200
    assert case.listed()["read"] == 0 and case.listed()["email"] == "second_user@naver.com"


def test_every_morning_naver_only_people_are_read_too(case, naver):  # noqa: F811
    link(case)
    naver.put(html=CHANGED, at=case.later(hour=7))
    case.mails.rounds(case.later())
    assert len(case.seen) == 1


def test_deleting_the_account_removes_the_password(case, naver):  # noqa: F811
    link(case)
    case.client.delete("/account", headers=case.head)
    with case.service.store.engine.connect() as db:
        assert not db.execute(select(naver_mail.links)).all()


def test_folder_names_are_read_in_korean():
    assert naver_mail.folder_name('"&vPSwuA- 1"') == "보낸 1" and naver_mail.folder_name("A &- B") == "A & B" and naver_mail.folder_name("INBOX") == "INBOX"
