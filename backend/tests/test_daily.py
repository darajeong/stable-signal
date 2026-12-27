"""매일 아침 자동 알림(app/daily.py): 날짜와 실제 공고 목록을 보고 같은 소식은 한 번만 보낸다."""
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app import daily
from app.main import create_app
from tests.test_slack import KEY, make_settings

NOW = datetime(2026, 12, 23, 0, 7, tzinfo=UTC)  # 한국 09:07
ID = "browser-0001"
TEXT = "우리는 고객 데이터를 분석해 CRM 캠페인을 설계합니다.\nSQL로 직접 데이터를 추출할 수 있는 분\n실험 결과를 근거로 의사결정을 이끈 분"


def job(company="당근", board="daangn", id="1", title="데이터 분석 담당자 (계약직)", days=1, place="SEOUL", text=TEXT):
    return {"company": company, "board": board, "id": id, "title": title, "url": f"https://example.com/{id}", "place": place, "text": text,
            "on": (NOW - timedelta(days=days)).isoformat()}


def watch(**changes):
    return {"name": "다라", "roles": ["데이터 분석"], "years": 5, "jobs": True, "deadlines": [], "interviews": [], "past": []} | changes


class Case:
    def __init__(self, client):
        self.client, self.sent, self.jobs, self.missed, self.error, self.reads = client, [], [], 0, None, 0
        self.service, self.daily = client.app.state.service, client.app.state.daily
        self.service.notifier = lambda settings, text: self.error or self.sent.append(text)
        self.daily.fetch = self.fetch
        self.guest = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        self.head = self.guest | {"X-Demo-Key": KEY}

    def fetch(self):
        self.reads += 1
        return self.jobs, self.missed

    def save(self, id=ID, **changes):
        self.daily.save(id, daily.Watch.model_validate(watch(**changes)))

    def model(self, *answers):
        self.service.model, self.service.model_light = MagicMock(), None
        self.service.model.with_structured_output.return_value.invoke.side_effect = list(answers)


@pytest.fixture
def case(tmp_path):
    with TestClient(create_app(make_settings(tmp_path))) as client:
        yield Case(client)


def test_deadline_and_interview_by_real_date(case):
    item = lambda company, day: {"company": company, "title": "공고", "date": day}  # noqa: E731
    case.save(deadlines=[item("무신사", "2026-12-26"), item("토스", "2026-12-23"), item("LG전자", "2026-12-25"), item("네이버", "2026-12-22")],
              interviews=[item("카카오", "2026-12-24"), item("쿠팡", "2026-12-23"), item("당근", "2026-12-25")])
    assert case.daily.run(NOW)["sent"] == 3
    assert case.sent == [
        "무신사 지원 마감이 3일 남았어요\n빠진 서류가 없는지 함께 확인해 볼까요?",
        "오늘은 토스 지원 마감일이에요\n빠진 서류가 없는지 함께 확인해 볼까요?",
        "내일은 카카오 면접이 있어요!\n예상 질문도 정리해 뒀어요. 응원할게요!",
    ]
    assert case.daily.run(NOW + timedelta(hours=3))["sent"] == 0  # 같은 날 또 불러도
    assert case.daily.run(NOW + timedelta(days=1))["sent"] == 2  # 다음 날: LG전자 1일 전, 당근 면접 전날
    assert case.sent[-2:] == ["LG전자 지원 마감이 1일 남았어요\n빠진 서류가 없는지 함께 확인해 볼까요?",
                              "내일은 당근 면접이 있어요!\n예상 질문도 정리해 뒀어요. 응원할게요!"]


def test_two_browsers_of_one_person_get_one_message(case):
    for id in (ID, "browser-0002"):
        case.save(id, deadlines=[{"company": "무신사", "title": "공고", "date": "2026-12-26"}])
    assert case.daily.run(NOW)["sent"] == 1 and len(case.daily.listed("browser-0002")) == 1


def test_early_morning_waits(case):
    case.save(deadlines=[{"company": "무신사", "title": "공고", "date": "2026-12-26"}])
    assert case.daily.run(NOW - timedelta(hours=3)) == {"ok": True, "reason": "too_early"} and case.sent == []


def test_new_posting_once_a_day(case):
    case.save()
    case.jobs = [job(id="1"), job(id="2", days=2), job(id="old", days=31), job(id="us", place="San Mateo"), job(id="x", title="법무 담당자")]
    case.daily.run(NOW)
    assert case.sent == ["다라 님, 이런 곳을 찾고 계셨죠?\n당근에서 데이터 분석 담당자를 모집해요."]
    case.daily.run(NOW + timedelta(hours=1))
    assert len(case.sent) == 1 and case.reads == 1
    case.daily.run(NOW + timedelta(days=1))
    assert len(case.sent) == 2
    case.daily.run(NOW + timedelta(days=2))
    assert len(case.sent) == 2
    assert {row["detail"]["url"] for row in case.daily.listed(ID)} == {"https://example.com/1", "https://example.com/2"}


def test_only_chosen_kinds_and_days(case):
    case.save(days=[7], new=False, deadlines=[{"company": "무신사", "title": "공고", "date": "2026-12-30"}, {"company": "토스", "title": "공고", "date": "2026-12-26"}])
    case.jobs = [job()]
    assert case.daily.run(NOW)["sent"] == 1 and case.sent[0].startswith("무신사 지원 마감이 7일 남았어요")
    case.save(id="browser-0003", name="지훈", retry=False, past=[{"company": "당근마켓", "title": "공고", "reason": "실험 설계 경험 부족"}])
    assert case.daily.run(NOW)["sent"] == 0  # 재도전을 끄면 떨어진 회사의 공고를 '새 공고'로도 알리지 않는다


def test_server_checks_by_itself_once_a_morning(case):
    case.save()
    assert case.daily.morning(datetime(2026, 12, 22, 22, 30, tzinfo=UTC)) and case.reads == 0  # 한국 07:30
    case.missed = len(daily.BOARDS)
    assert case.daily.morning(NOW) is False
    case.missed, case.jobs = 0, [job()]
    assert case.daily.morning(NOW + timedelta(minutes=30)) and len(case.sent) == 1
    assert case.daily.morning(NOW + timedelta(hours=2)) and case.reads == 2  # 마친 날은 다시 읽지 않는다


def test_retry_is_told_only_with_a_checked_strategy(case):
    past = [{"company": "쿠팡", "title": "CRM", "reason": "SQL 근거 설명이 부족했음"}]
    case.save(past=past)
    case.jobs = [job("쿠팡", "coupang", "9", "[쿠팡] CRM 데이터 분석가 (5년 이상)")]
    points = [{"quote": line, "prepare": "분석 과정을 말로 설명하는 연습을 해요."} for line in TEXT.split("\n")]
    made_up = [{"quote": "공고에 없는 문장입니다", "prepare": "준비해요."}] * 3
    bad, good = {"summary": "근거부터 말해요.", "points": made_up}, {"summary": "근거부터 말해요.", "points": points}
    case.model({"number": 1}, bad, bad)
    assert case.daily.run(NOW)["failed"] == 1 and case.sent == []  # 근거 없는 전략이면 알리지 않고
    case.model({"number": 1}, good)
    case.daily.run(NOW + timedelta(hours=1))  # 다음 확인 때 다시 만든다
    assert case.sent == ["쿠팡에서 새로운 채용 공고가 나왔어요\n지난 경험을 살린 재도전 전략을 준비했어요."]
    assert case.daily.listed(ID)[0]["detail"]["strategy"]["points"] == points


def test_model_can_say_nothing_fits(case):
    case.save()
    case.jobs = [job()]
    case.model({"number": 0})
    assert case.daily.run(NOW)["sent"] == 0


def test_failed_slack_is_sent_next_time(case):
    case.save(deadlines=[{"company": "무신사", "title": "공고", "date": "2026-12-26"}])
    case.error = "timeout"
    assert case.daily.run(NOW)["ok"] is False
    case.error = None
    assert case.daily.run(NOW + timedelta(hours=1))["sent"] == 1 and len(case.sent) == 1


def test_all_boards_down_is_tried_again(case):
    case.save()
    case.missed = len(daily.BOARDS)
    assert case.daily.run(NOW)["ok"] is False
    case.missed, case.jobs = 0, [job()]
    assert case.daily.run(NOW + timedelta(hours=1))["sent"] == 1


def test_forgotten_browser_is_removed(case):
    case.save(deadlines=[{"company": "무신사", "title": "공고", "date": "2027-03-01"}])
    assert case.daily.run(datetime.now(UTC) + timedelta(days=40), force=True)["watches"] == 0


def test_now_messages_once_per_application(case):
    send = lambda kind, ref: case.client.post("/alerts/now", headers=case.head, json={  # noqa: E731
        "id": ID, "name": "다라", "kind": kind, "company": "무신사", "ref": ref}).json()["slack"]
    assert send("passed", "w1:app1") == "보냄" and send("passed", "w1:app1") is None and send("ready", "w1:ap1") == "보냄"
    assert case.sent == ["무신사 서류 합격을 축하해요!\n면접 준비 자료도 미리 만들어 뒀어요.",
                         "무신사 지원서가 완성됐어요\n승인한 내용으로 제출하면 돼요. 응원할게요!"]


def test_key_is_needed_except_for_the_schedule(case):
    body = {"id": ID, "watch": watch()}
    assert case.client.post("/alerts/watch", json=body, headers=case.guest).status_code == 403
    assert case.client.get("/alerts", params={"id": ID}, headers=case.guest).status_code == 403
    assert case.client.delete(f"/alerts/watch/{ID}", headers=case.guest).status_code == 403
    assert case.client.post("/alerts/now", json={"id": ID, "kind": "ready", "company": "무신사", "ref": "a"}, headers=case.guest).status_code == 403
    assert case.client.get("/alerts", params={"id": ID}, headers={"X-Demo-Key": KEY}).status_code == 401
    assert case.client.post("/alerts/run").status_code == 200
    today = datetime.now(daily.KST).date()
    soon = [{"company": "무신사", "title": "공고", "date": str(today)}]
    assert case.client.post("/alerts/watch", json={"id": ID, "watch": watch(deadlines=soon), "check": True}, headers=case.head).json() == {"ok": True}
    assert len(case.sent) == 1 and len(case.client.get("/alerts", params={"id": ID}, headers=case.head).json()["alerts"]) == 1
    assert case.client.post("/alerts/run").json()["reason"] in ("just_ran", "too_early")
    case.client.delete(f"/alerts/watch/{ID}", headers=case.head)
    assert case.daily.run(NOW, force=True)["watches"] == 0


@pytest.mark.parametrize("title,name", [
    ("[쿠팡] 중/소형 셀러 광고 영업 담당자 (Ads SMB Sales) (2년 이상)", "중/소형 셀러 광고 영업 담당자"),
    ("[쿠팡풀필먼트서비스] 재무기획 담당자 (Capex) - 10년이상", "재무기획 담당자"),
    ("Operations Manager - 서비스 운영", "Operations Manager - 서비스 운영"), ("데이터 분석가 채용", "데이터 분석가"),
])
def test_job_name(title, name):
    assert daily.job_name(title) == name


def test_posting_that_needs_more_years_is_skipped(case):
    case.save()
    case.jobs = [job(id="1", title="데이터 분석 리드", text="10년 이상의 경력"),
                 job(id="2", days=2, title="데이터 분석 담당자", text="3년 이상의 경력, 10년 이상이면 우대")]
    case.daily.run(NOW)
    assert case.sent == ["다라 님, 이런 곳을 찾고 계셨죠?\n당근에서 데이터 분석 담당자를 모집해요."]


@pytest.mark.parametrize("text,years,skip", [("경력 7년 이상", 6, True), ("5+ years of experience", 6, False), ("8 or more years", 6, True), ("경력 무관", 1, False), ("10년 이상", None, False)])
def test_too_senior(text, years, skip):
    assert daily.too_senior(text, years) is skip


def test_plain_text_of_posting():
    assert daily.plain("&lt;p&gt;첫 줄&amp;nbsp;입니다&lt;/p&gt;&lt;ul&gt;&lt;li&gt;둘째&lt;/li&gt;&lt;/ul&gt;") == "첫 줄 입니다\n둘째"
