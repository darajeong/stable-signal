"""맡긴 실제 공고를 매일 아침 스스로 다시 읽기(app/recheck.py). 바깥 사이트와 모델은 부르지 않는다."""
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import real_postings as real, recheck
from app import store as st
from app.main import create_app
from tests.test_real_postings import LINES, SOURCE, URL, Board, job

ME, FRIEND = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"
CAREER = "## 지표 관리\n\nSQL 분석으로 매출 지표를 만들고 관리했습니다.\n\nPython 활용 경험으로 자동화했습니다.\n\nA/B 테스트 경험이 있습니다."
CHANGED = [*LINES[:5], "A/B 테스트 경험", *LINES[6:]]


class Counting(Board):
    def __init__(self, now):
        super().__init__(now)
        self.asked = []

    def __call__(self, source):
        self.asked.append(source.job_id)
        return super().__call__(source)


@pytest.fixture
def board(service):
    service.real.fetch = Counting(job())
    return service.real.fetch


@pytest.fixture
def check(service):
    return recheck.Recheck(service)


def tomorrow(hour=9, days=1) -> datetime:
    """내일(한국 시간) hour시"""
    return (datetime.now(recheck.KST) + timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0)


def entrust(service, account=ME, url=URL) -> tuple[str, dict]:
    """로그인한 사람이 버튼으로 공고를 맡긴다."""
    session = service.store.account_session(account)
    service.store.save_career(account, "resume", "경력기술서", CAREER)
    row = service.add_real(session, account, url)
    return session, service.execute(service.start(session, account, row["event_id"])["id"])


def versions(service, session, account=ME):
    return [(run["version"], run["status"]) for run in service.store.runs(session, account)]


def test_unchanged_posting_is_read_once_a_day_and_stays_quiet(service, board, check):
    session, run = entrust(service)
    assert run["status"] == st.PENDING
    board.asked.clear()
    assert check.morning(tomorrow(7)) and board.asked == []  # 8시 전에는 하지 않는다
    assert check.morning(tomorrow(8)) and check.morning(tomorrow(9)) and len(board.asked) == 1
    assert recheck.Recheck(service).morning(tomorrow(10)) and len(board.asked) == 1  # 서버가 다시 켜져도 같은 날은 한 번
    assert versions(service, session) == [(1, st.PENDING)]
    assert service.store.real_checked([SOURCE.job_id])[SOURCE.job_id] == tomorrow(8).isoformat(timespec="seconds")
    assert check.morning(tomorrow(8, days=2)) and len(board.asked) == 2  # 다음 날 다시


def test_changed_posting_is_judged_without_a_click(service, board, check):
    session, first = entrust(service)
    used = service.store.session(session)["runs_used"]
    board.now = job(CHANGED)
    assert check.morning(tomorrow())
    new, old = service.store.runs(session, ME)
    assert (new["version"], new["status"]) == (2, st.PENDING) and "A/B 테스트 경험" in str(new["result"]["changes"])
    assert old["id"] == first["id"] and old["status"] == st.INVALID  # 옛 공고로 쓴 수정안은 보낼 수 없다
    assert service.store.outbox(session, ME) == []  # 스스로 보내지는 않는다
    assert service.store.session(session)["runs_used"] == used  # 체험 횟수는 그대로
    assert check.run(tomorrow(11))["judged"] == 0


def test_account_without_career_still_hears_what_changed(service, board, check):
    """12/23부터 화면이 경력을 서버에 넣지 않는다. 맞춰 볼 수는 없어도 실패하지 않고, 바뀐 점은 알린다."""
    session = service.store.account_session(ME)
    row = service.add_real(session, ME, URL)
    first = service.execute(service.start(session, ME, row["event_id"])["id"])
    assert (first["status"], first["result"]["decision"]["reason_code"]) == (st.DONE, "NO_CAREER") and "changes" not in first["result"]
    board.now = job(CHANGED)
    assert check.morning(tomorrow())
    new = service.store.runs(session, ME)[0]
    assert (new["version"], new["status"]) == (2, st.DONE) and "A/B 테스트 경험" in str(new["result"]["changes"])
    board.now = real.Gone("123")
    assert check.morning(tomorrow(days=2))
    assert service.store.runs(session, ME)[0]["result"]["decision"]["reason_code"] == "POSTING_CLOSED"


def test_closed_posting_drops_the_waiting_draft(service, board, check):
    session, _ = entrust(service)
    board.now = real.Gone("123")
    assert check.morning(tomorrow())
    new, old = service.store.runs(session, ME)
    assert new["result"]["decision"]["reason_code"] == "POSTING_CLOSED" and old["status"] == st.INVALID


def test_shared_posting_is_read_once_and_judged_for_each_person(service, board, check):
    mine, _ = entrust(service)
    theirs, _ = entrust(service, FRIEND)
    board.asked.clear()
    board.now = job(CHANGED)
    count = check.run(tomorrow())
    assert len(board.asked) == 1 and (count["read"], count["changed"], count["judged"]) == (1, 1, 2)
    assert versions(service, mine)[0][0] == versions(service, theirs, FRIEND)[0][0] == 2


def test_person_who_did_not_press_still_hears_about_it(service, board, check):
    """다른 사람이 낮에 버튼을 눌러 새 버전이 먼저 생겨도, 누르지 않은 사람 몫은 아침에 챙긴다."""
    mine, _ = entrust(service)
    entrust(service, FRIEND)
    board.now = job(CHANGED)
    entrust(service, FRIEND)
    count = check.run(tomorrow())
    assert (count["changed"], count["judged"]) == (0, 1) and versions(service, mine)[0] == (2, st.PENDING)


def test_guests_and_old_postings_are_left_alone(service, board, check):
    guest = service.store.create_session()
    row = service.add_real(guest, "U1", URL)
    service.execute(service.start(guest, "U1", row["event_id"])["id"])
    board.asked.clear()
    assert check.run(tomorrow())["read"] == 0
    entrust(service)
    board.asked.clear()
    assert check.run(tomorrow(days=recheck.WATCH_DAYS + 2))["read"] == 0 and board.asked == []


def test_unreadable_posting_is_tried_again_but_not_all_day(service, board, check):
    session, _ = entrust(service)
    before = service.store.real_checked([SOURCE.job_id])
    board.now = TimeoutError()
    assert [check.morning(tomorrow(hour)) for hour in range(8, 14)] == [False] * recheck.ROUNDS + [True] * (6 - recheck.ROUNDS)
    assert versions(service, session) == [(1, st.PENDING)] and service.store.real_checked([SOURCE.job_id]) == before
    board.now = job(CHANGED)
    assert check.morning(tomorrow(days=2)) and versions(service, session)[0] == (2, st.PENDING)


def test_failed_judgment_is_tried_once_more(service, board, check, monkeypatch):
    session, _ = entrust(service)
    board.now = job(CHANGED)
    monkeypatch.setattr(service, "_run_graph", lambda *a, **k: 1 / 0)
    assert [check.morning(tomorrow(hour)) for hour in (8, 9, 10)] == [False, False, True]
    assert versions(service, session)[:2] == [(2, st.FAILED)] * 2 and versions(service, session)[2][0] == 1


def test_daily_limit_leaves_the_rest_for_tomorrow(service, board, check, monkeypatch):
    monkeypatch.setattr(recheck, "MAX_RUNS", 1)
    mine, _ = entrust(service)
    theirs, _ = entrust(service, FRIEND)
    board.now = job(CHANGED)
    newest = lambda: (versions(service, mine)[0][0], versions(service, theirs, FRIEND)[0][0])
    assert check.morning(tomorrow()) and newest() == (2, 1)
    assert check.morning(tomorrow(days=2)) and newest() == (2, 2)


def test_state_shows_when_it_was_read(settings):
    with TestClient(create_app(settings)) as client:
        assert client.app.state.recheck.thread.is_alive()
        client.app.state.service.real.fetch = Board(job())
        client.headers["Authorization"] = f"Bearer {client.post('/sessions').json()['session_id']}"
        client.post("/postings/real", json={"user_id": "U1", "url": URL})
        row = client.get("/state", params={"user_id": "U1"}).json()["real_postings"][0]
        assert row["closed"] is False and datetime.fromisoformat(row["checked_at"]) <= datetime.now(UTC)
        client.app.state.service.real.fetch = Board(real.Gone("123"))
        client.post("/postings/real", json={"user_id": "U1", "url": URL})
        assert client.get("/state", params={"user_id": "U1"}).json()["real_postings"][0]["closed"] is True
