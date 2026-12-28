"""화면의 AI 기능(app/site_ai.py): 근거 없는 제안과 자료에 없는 숫자는 서버가 거른다. 모델이 없거나 실패하면 화면이 기본 결과로 돌아갈 수 있게 알린다."""
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from app import site_ai
from app.config import Settings
from app.main import create_app

POSTING = {"company": "LG전자", "title": "TVOD 제휴 마케팅", "responsibilities": ["공동 프로모션 기획", "매출 분석"], "required": ["협상 경험"], "preferred": ["영어 가능자"]}
DOCS = [{"id": "p-ott", "title": "OTT 제휴", "text": "한 일: 제공사 6곳과 할인 조건을 협상했다.\n성과: TVOD 매출 38% 증가"}]
BLOCKS = [{"id": "b0", "tag": "h1", "text": "이력서"}, {"id": "b1", "tag": "p", "text": "협업한 마케터입니다."}, {"id": "b2", "tag": "li", "text": "담당 역할: 협상"}]


def fake(*answers):
    model = Mock()
    model.with_structured_output.return_value.invoke.side_effect = list(answers)
    return model


def run(task, body, *answers):
    return site_ai.run(task, site_ai.TASKS[task][0].model_validate(body), fake(*answers), 0)


def edit(line, after, refs, kind="변경"):
    return {"type": kind, "line": line, "after": after, "reason": "이유", "requirement": 1, "focus": 1, "refs": refs}


def review(*edits):
    return {"focus": [{"label": "협상", "requirement": 1, "status": "약함", "note": "말만 있어요.", "refs": [101]}], "edits": list(edits), "order": [101, 999]}


def test_resume_drops_unbacked_edits():
    answer = review(edit(2, "제공사 6곳과 협상했습니다.", [101]), edit(3, "매출 90% 증가", [102]), edit(3, "협상", []), edit(1, "새 이름", [101]), edit(9, "없는 줄", [101]))
    made = run("resume", {"posting": POSTING, "documents": DOCS, "blocks": BLOCKS}, answer, answer, {"unsupported": []})
    assert [(e["block"], e["quote"], e["focus"]) for e in made["edits"]] == [("b1", "협상 경험", 0)]
    assert made["order"] == ["p-ott"] and made["focus"][0]["must"]


def test_resume_drops_edits_the_checker_doubts():
    made = run("resume", {"posting": POSTING, "documents": DOCS, "blocks": BLOCKS}, review(edit(2, "팀을 이끌며 협상했습니다.", [101])), {"unsupported": ["팀을 이끌며"]})
    assert made["edits"] == []


def test_cover_letter_is_rewritten_once_and_reports_what_is_left():
    good = "제공사 6곳과 협상했습니다. " * 8
    made = run("cover", {"posting": POSTING, "documents": DOCS, "question": "협업 경험", "limit": 200}, {"answer": "매출을 90% 높였습니다."}, {"answer": good}, {"unsupported": []})
    assert made["answer"] == good.strip() and made["unverified"] == []


def test_read_keeps_only_what_is_written():
    empty = {"org": "", "start": "", "end": "", "purpose": "", "problem": "", "process": "", "role": ""}
    project = {**empty, "name": "해지 방어", "org": "없는회사", "start": "2024-03", "end": "2031-01", "outcomes": ["50% 감소", "SQL 분석을 통해  해지율 감소.", "해지율 12% → 8%"], "quantitative": ["12% → 8%", "90% 증가"], "tools": ["SQL", "Tableau"], "same": 2,
               "roles": [{"kind": "문제 해결", "text": "해지 고객을 SQL로 분석."}, {"kind": "생산성 향상", "text": "작업 시간 90% 단축"}], "knowledge": ["데이터 분석", "데이터 분석"]}
    profile = {"totalYears": 9, "currentCompany": "", "currentRole": "마케터", "skills": ["SQL"], "certificates": ["PMP"], "languages": [], "awards": [], "strengths": []}
    made = run("read", {"name": "이력서", "text": "직무: 마케터\n경력 4년\n해지 방어 2024.03\nSQL로 분석. 해지율 12% → 8%\n가나대학교 경영학과 학사 2016.02 졸업\n데이터 분석 수업에서 가설 검정을 배움", "known": ["챗봇", "해지 막기"]}, {"kind": "이력서", "projects": [project], "profile": profile})
    p = made["projects"][0]
    assert (p["org"], p["start"], p["end"], p["outcome"], p["quantitative"], p["tools"]) == ("", "2024-03", "", "SQL 분석을 통해 해지율 감소\n해지율 12% → 8%", ["12% → 8%"], ["SQL"])
    assert (p["same"], p["roles"], p["knowledge"]) == (1, [{"kind": "문제 해결", "text": "해지 고객을 SQL로 분석"}], ["데이터 분석"])
    assert made["kind"] == "이력서" and made["profile"] == {**profile, "totalYears": 0, "certificates": []}


SHEET = {"name": "해지 방어 캠페인", "outcomes": [{"how": "고객 분류와 혜택 발송을 통해", "result": "해지율 12%에서 8%로 감소"}, {"how": "SQL 분류로", "result": "매출 45% 증가"}],
         "roles": [{"kind": "문제 해결", "text": "해지 위험 고객 분류"}, {"kind": "의사소통", "text": "임원 보고 주도"}], "tools": ["SQL", "Tableau"], "knowledge": ["고객 세분화"], "kpi": "해지율", "fit": "높음",
         "fit_note": "해지율을 다뤘어요.", "questions": [{"about": "지표", "question": "숫자가 있나요?"}, {"about": "협업", "question": "누구와 했나요?"}, {"about": "배경", "question": "왜 시작했나요?"}],
         "tips": [{"kind": "개인 기여도", "text": "직접 정한 일을 적어 보세요."}]}
OWN = {"name": "해지 방어", "process": "SQL로 해지 위험 고객을 분류하고 혜택을 발송", "outcome": "해지율 12% → 8%", "quantitative": ["해지율 12% → 8%"]}


def test_sheet_keeps_facts_and_asks_only_what_is_missing():
    doubt = {"unsupported": ["임원 보고 주도"]}
    notes = [{"about": "배경", "question": "왜 시작했나요?", "answer": "해지가 늘어서요"}]
    made = run("sheet", {"project": OWN, "target": "CRM 마케터", "kpis": ["해지율"], "notes": notes}, SHEET, doubt, SHEET, doubt)
    assert (made["outcome"], made["result"]) == ("고객 분류와 혜택 발송을 통해 해지율 12%에서 8%로 감소", "해지율 12%에서 8%로 감소")  # 자료에 없는 45%는 버린다
    assert [r["text"] for r in made["roles"]] == ["해지 위험 고객 분류"]  # 자료에 없다고 나온 역할은 버린다
    assert made["tools"] == ["SQL"] and made["kpi"] == "해지율"
    assert [q["about"] for q in made["questions"]] == ["협업"]  # 숫자는 이미 있고 배경은 답했다


def test_sheet_does_not_invent_numbers():
    wrong, fine = {**SHEET, "outcomes": SHEET["outcomes"][1:], "name": "매출 45% 올리기"}, {"unsupported": []}
    made = run("sheet", {"project": OWN}, wrong, fine, wrong, fine)
    assert (made["name"], made["outcome"], made["result"], made["fit"], made["kpi"]) == ("해지 방어", "해지율 12% → 8%", "", "보통", "")


def test_sheet_keeps_every_result_apart():
    fine, one = {"unsupported": []}, {**SHEET, "outcomes": [{"how": "혜택 발송으로", "result": "해지율 12%에서 8%로 감소 및 상담 시간 단축"}]}
    two = {**SHEET, "outcomes": [{"how": "혜택 발송으로", "result": "해지율 12%에서 8%로 감소"}, {"how": "고객 분류로", "result": "상담 시간 단축"}]}
    made = run("sheet", {"project": {**OWN, "outcome": "해지율 12% → 8%\n상담 시간 단축"}}, one, fine, two, fine)
    assert made["outcome"].splitlines() == ["혜택 발송으로 해지율 12%에서 8%로 감소", "고객 분류로 상담 시간 단축"]


def test_read_keeps_certificates_written_another_way():
    profile = {"totalYears": 0, "currentCompany": "", "currentRole": "", "skills": [], "certificates": ["ADsP (2023.06)", "PMP (2023.06)"], "languages": ["OPIc IH (2024.01)", "OPIc AL (2020.01)"],
               "awards": ["데이터 과정 수료 (2025.08)"], "strengths": []}
    text = "ADsP 2023.06\nOPIc IH 2024.01\n데이터 과정 수료 2025.08"
    made = run("read", {"name": "학력", "text": text}, {"kind": "이력서", "projects": [], "profile": profile})["profile"]
    assert (made["certificates"], made["languages"], made["awards"]) == (["ADsP (2023.06)"], ["OPIc IH (2024.01)"], ["데이터 과정 수료 (2025.08)"])


def test_read_keeps_strengths_as_written():
    profile = {"totalYears": 0, "currentCompany": "", "currentRole": "", "skills": [], "certificates": [], "languages": [], "awards": [], "strengths": ["협업: 디자이너와 일정 조율", "리더십: 직원 300명 총괄"]}
    made = run("read", {"name": "이력서", "text": "Strengths\n* 협업: 디자이너와 일정 조율"}, {"kind": "이력서", "projects": [], "profile": profile})["profile"]
    assert made["strengths"] == profile["strengths"][:1]


def test_tools_leave_out_addresses_files_and_small_things():
    names = ["Next.js", ".NET", "127.0.0.1", "127.0.0.1:8000", "https://a.io", "main.py", ".env", "3.12.1", "npm", "Data Tables", "JSON", "SQL", "sql", "Power BI", "Figma"]
    assert site_ai._tools(names, " ".join(names[:-1]), 10) == ["Next.js", ".NET", "SQL", "Power BI"]


def test_kpi_needs_a_job():
    answer = {"kpis": [{"name": "전환율", "why": "구매를 봐요.", "posted": True}, {"name": "전환율", "why": "또", "posted": True}]}
    assert run("kpi", {"target_role": "마케터"}, answer)["kpis"] == [{"name": "전환율", "why": "구매를 봐요.", "posted": False}]
    with pytest.raises(ValueError):
        run("kpi", {"target_role": " "}, answer)


def test_match_keeps_only_my_projects_and_real_quotes():
    mine = [{"id": "p-ott", "name": "OTT 제휴", "text": "제공사 6곳과 할인 조건을 협상"}, {"id": "p-blog", "name": "블로그", "text": "여행 글 작성"}]
    answer = {"points": [{"label": "협상", "quote": "(필수) 협상 경험", "projects": [1, 9]}, {"label": "영어", "quote": "토익 900점 이상", "projects": []}],
              "kpis": ["매출", "매출", "제휴 건수"], "picks": [{"number": 1, "why": "협상을 해 봤어요."}, {"number": 1, "why": "또"}, {"number": 7, "why": "없는 번호"}]}
    made = run("match", {"posting": POSTING, "projects": mine}, answer)
    assert made["points"] == [{"label": "협상", "quote": "협상 경험", "projects": ["p-ott"]}, {"label": "영어", "quote": "", "projects": []}]
    assert (made["picks"], made["kpis"]) == ([{"id": "p-ott", "why": "협상을 해 봤어요."}], ["매출", "제휴 건수"])


def test_sheet_puts_numbers_from_the_document_into_results():
    fine = {"unsupported": []}
    project = {"name": "해지 방어", "process": "해지 위험 고객을 분류", "outcome": "해지율 감소"}
    plain = {**SHEET, "outcomes": [{"how": "고객 분류를 통해", "result": "해지율 감소"}], "roles": SHEET["roles"][:1]}
    numbered = {**plain, "outcomes": [{"how": "고객 분류를 통해", "result": "해지율 12%에서 8%로 감소"}]}
    # 자료 원문에 있는 숫자를 빠뜨리면 한 번 더 쓰게 하고, 원문에 있는 숫자는 지어낸 것으로 보지 않는다
    made = run("sheet", {"project": project, "source": "해지 방어\n해지율 12%에서 8%로 감소"}, plain, fine, numbered, fine)
    assert made["outcome"] == "고객 분류를 통해 해지율 12%에서 8%로 감소"
    # 원문이 없으면 그 숫자는 버리고, 숫자가 없는 자료는 다시 쓰게 하지 않는다
    assert run("sheet", {"project": project}, plain, fine)["outcome"] == "고객 분류를 통해 해지율 감소"
    assert "12" not in run("sheet", {"project": project}, numbered, fine, numbered, fine)["outcome"]


def test_sheet_keeps_figures_shown_before_polishing():
    fine = {"unsupported": []}
    project = {"name": "해지 방어", "process": "해지 위험 고객을 분류", "outcome": "해지율 12%에서 8%로 감소"}
    source = "해지 방어\n해지율 12%에서 8%로 감소\n혜택 비용 18% 절감\n상담 3,000건 처리"
    plain = {**SHEET, "outcomes": SHEET["outcomes"][:1], "roles": [{"kind": "문제 해결", "text": "고객 분류 기준 설계; 상담 자료 정리"}]}
    before = "해지율 12%에서 8%로 감소\n혜택 비용 18% 절감\n가입자 77% 증가\n상담 3,000건을 처리했다."
    # 두 번 써도 빠진 숫자는 전 문장을 그대로 남긴다. 자료에 없는 77%와 '~했다'로 끝나는 글은 옮기지 않는다
    made = run("sheet", {"project": project, "source": source, "before": before}, plain, fine, plain, fine)
    assert made["outcome"].splitlines() == ["고객 분류와 혜택 발송을 통해 해지율 12%에서 8%로 감소", "혜택 비용 18% 절감"]
    assert [r["text"] for r in made["roles"]] == ["고객 분류 기준 설계, 상담 자료 정리"]
    # 줄여 달라는 부탁에는 되돌려 넣지 않는다
    assert "18%" not in run("sheet", {"project": project, "source": source, "before": before, "ask": "한 줄로 줄여 줘", "now": before}, plain, fine)["outcome"]


def test_amounts_read_the_same_value_written_another_way():
    assert site_ai._amounts("9천 명, 3,200만원, 1.4만 명, 5%") == site_ai._amounts("9,000명, 3200만 원, 14,000명, 5%")
    assert site_ai._keep_figures("가입 9,000명 달성", ["가입 9천 명", "비용 21% 절감"]) == "가입 9,000명 달성\n비용 21% 절감"
    # AI가 확 줄여 써도 여섯 줄까지는 되살린다
    lines = [f"지표{n} {n}% 개선" for n in range(11, 19)]
    assert site_ai._keep_figures(lines[0], lines).splitlines() == lines[:6]


def test_figures_skip_dates_names_and_goals():
    assert site_ai._figures("2024년 3월 ~ 2024.05, GA4로 분석\n목표: 구독자 1만명\n목표 대비 120% 달성\n제휴사 24곳, 매출 3,200만원") == ["120%", "24곳", "3,200만원"]


def test_sheet_can_be_asked_to_shorten_or_add_my_own_fact():
    fine = {"unsupported": []}
    one = {**SHEET, "outcomes": [{"how": "혜택 발송으로", "result": "해지율 12%에서 8%로, 재구매 15% 증가"}]}
    made = run("sheet", {"project": {**OWN, "outcome": "해지율 12% → 8%\n상담 시간 단축"}, "ask": "한 줄로 줄이고 재구매 15% 늘어난 것도 넣어 줘", "now": "해지율 감소"}, one, fine)
    assert made["outcome"] == "혜택 발송으로 해지율 12%에서 8%로, 재구매 15% 증가"  # 내가 적은 숫자는 사실로 보고, 줄여 달라면 줄인다


def test_feedback_total_is_added_by_code():
    made = run("feedback", {"question": "협상 경험은?", "answer": "했습니다."}, {"relevance": 99, "structure": -3, "evidence": 5, "clarity": 5, "feedback": ["짧아요."], "followUp": "왜요?"})
    assert made["score"] == 35


def test_today_keeps_every_item_and_puts_due_first():
    items = [{"kind": "검토", "title": "LG전자 수정안"}, {"kind": "일정", "when": "오늘 23:59", "title": "쿠팡 과제", "due": True}, {"kind": "마감", "when": "D-2", "title": "네이버"}]
    body = {"date": "2026-12-24", "items": items}
    assert run("today", body, {"order": [2, 9, 1], "line": "쿠팡 과제가 오늘까지예요."}) == {"ai": True, "order": [1, 0, 2], "line": "쿠팡 과제가 오늘까지예요."}
    wrong = {"order": [1], "line": "LG전자부터 보세요."}
    assert run("today", body, wrong, wrong) == {"ai": True, "order": [1, 0, 2], "line": ""}  # 급한 일을 뒤로 미루면 한마디는 버린다
    invented = {"order": [2, 1, 3], "line": "쿠팡 과제는 90분이면 끝나요."}
    assert run("today", body, invented, invented)["line"] == ""


def need(name, *numbers, **more):
    return {"name": name, "numbers": list(numbers), "why": "제휴 조건을 맞출 때 써요.", "prepare": "협상한 사례를 적어 두세요.", "start": "제휴 사례를 하나 정리해 보세요.", **more}


ABOUT = dict.fromkeys(("industry", "form", "services", "customers", "team", "terms", "steps"), "")


def analysis(**more):
    work = {"name": "제휴 행사 열기", "numbers": [1, 2], "scene": "예를 들어 새 영화가 나오면 할인 행사를 짜요.", "result": "행사 계획안"}
    return {"overview": "제휴 자리예요.", "why": "이유", "works": [work], "must": [need("협상 경험", 1)], "plus": [need("영어", 2)], "short": ["제휴 협상", "영어"],
            "about": {**ABOUT}, "competencies": [], "skills": [], "tools": [], **more}


def test_posting_essentials_point_back_to_the_posting():
    made = run("posting", {"posting": POSTING}, analysis(overview="제휴 자리예요 [101]."))
    assert "[101]" not in made["overview"] and [w["numbers"] for w in made["works"]] == [[0, 1]]
    assert made["tasks"] == ["예를 들어 새 영화가 나오면 할인 행사를 짜요."] * 2  # 예전 화면이 쓰는 모양
    assert ([n["numbers"] for n in made["must"]], [n["numbers"] for n in made["plus"]]) == ([[0]], [[1]])
    assert made["must"][0]["prepare"] == "협상한 사례를 적어 두세요."


def test_posting_must_holds_only_required_ones():
    """우대 요건만 묶은 것은 '꼭 준비할 것'에서 내리고, 없는 번호는 버린다"""
    body = {"posting": {**POSTING, "required": ["협상 경험", "SQL"]}}
    odd = analysis(must=[need("영어", 3), need("없는 요건", 9), need("협상 경험", 1)], plus=[])
    made = run("posting", body, odd, odd)
    assert ([n["name"] for n in made["must"]], [n["name"] for n in made["plus"]]) == (["협상 경험"], ["영어"])
    low = analysis(must=[need("협상 경험", 1)], plus=[need("SQL", 2), need("영어", 3)])
    made = run("posting", body, low, low)
    assert ([n["name"] for n in made["must"]], [n["name"] for n in made["plus"]]) == (["협상 경험", "SQL"], ["영어"])


def test_posting_needs_are_three_and_three():
    """화면이 세 칸씩 나란히 놓는다. AI가 더 써도 중요한 것부터 세 개씩만 남긴다"""
    body = {"posting": {**POSTING, "required": list("가나다라"), "preferred": list("마바사아")}}
    many = analysis(must=[need(x, i) for i, x in enumerate("가나다라", 1)], plus=[need(x, i) for i, x in enumerate("마바사아", 5)], short=[])
    made = run("posting", body, many, many)
    assert ("".join(n["name"] for n in made["must"]), "".join(n["name"] for n in made["plus"])) == ("가나다", "마바사")


def test_posting_is_rewritten_when_something_is_lost_or_invented():
    lost = analysis(works=[{"name": "행사", "numbers": [1], "scene": "예를 들어 행사를 짜요.", "result": "계획안"}])
    assert [w["numbers"] for w in run("posting", {"posting": POSTING}, lost, analysis())["works"]] == [[0, 1]]
    invented = analysis(about={**ABOUT, "form": "직원 5000명", "team": "제휴를 맡아요."})
    assert run("posting", {"posting": POSTING}, invented, invented)["about"] == {**ABOUT, "team": "제휴를 맡아요."}


def test_posting_short_names_match_each_requirement():
    """요건마다 줄인 이름 하나. 개수가 다르면 모두, 없는 숫자를 쓴 것은 그것만 버린다"""
    short = lambda *names: run("posting", {"posting": POSTING}, *[analysis(short=list(names))] * 2)["short"]  # noqa: E731
    assert short("제휴 협상", "영어") == ["제휴 협상", "영어"]
    assert short("제휴 협상 7년", "영어") == ["", "영어"]
    assert short("제휴 협상") == []


def test_posting_parts_make_the_same_shape_as_the_whole():
    """화면이 셋을 동시에 부른다. 합치면 한 번에 쓴 것과 같고, 다시 쓰는 것도 그 부분만 한다"""
    whole, parts = run("posting", {"posting": POSTING}, analysis()), {}
    for part, keys in {"glance": {"overview", "why", "short", "about", "competencies"}, "needs": {"must", "plus"}, "works": {"works", "tasks", "skills", "tools"}}.items():
        made = run("posting", {"posting": POSTING, "part": part}, analysis())
        assert set(made) == keys | {"ai"}
        parts |= made
    assert parts == whole
    lost = analysis(short=["제휴 협상"])
    assert run("posting", {"posting": POSTING, "part": "needs"}, lost)["must"]  # 요건 이름 개수는 이 부분의 일이 아니라 다시 쓰지 않는다
    assert run("posting", {"posting": POSTING, "part": "glance"}, lost, analysis())["short"] == ["제휴 협상", "영어"]


@pytest.fixture
def client(tmp_path):
    def make(model=None, **more):
        app = create_app(Settings(_env_file=None, database_url=f"sqlite:///{(tmp_path / 'ai.db').as_posix()}", model="", **more), model=model)
        return TestClient(app)
    return make


def test_endpoint(client):
    body = {"posting": POSTING}
    with client() as c:
        headers = {"Authorization": f"Bearer {c.post('/sessions').json()['session_id']}"}
        assert c.post("/ai/posting", json=body, headers=headers).json() == {"ai": False}
        assert c.post("/ai/nothing", json=body, headers=headers).status_code == 404
        bad = c.post("/ai/read", json={"name": "비밀 이름", "text": "가" * 30_000}, headers=headers)
        assert bad.status_code == 422 and "비밀" not in bad.text


def test_posting_thinks_lightly_unless_chosen(client, monkeypatch):
    seen = []
    monkeypatch.setattr("app.models.with_effort", lambda model, effort: seen.append(effort) or model)
    monkeypatch.setattr(site_ai, "run", lambda task, *_: {"ai": True})
    with client(Mock()) as c:
        headers = {"Authorization": f"Bearer {c.post('/sessions').json()['session_id']}"}
        for task, more in (("posting", {}), ("posting", {"x-effort": "medium"}), ("preview", {})):
            body = {"posting": POSTING, **({"part": "day"} if task == "preview" else {})}
            assert c.post(f"/ai/{task}", json=body, headers=headers | more).status_code == 200
    assert seen == [None, "low", "medium", None]


def test_endpoint_limits_and_failures(client):
    model = Mock()
    model.with_structured_output.return_value.invoke.side_effect = RuntimeError("실패")
    with client(model, rag_limit=1) as c:
        headers = {"Authorization": f"Bearer {c.post('/sessions').json()['session_id']}"}
        assert [c.post("/ai/posting", json={"posting": POSTING}, headers=headers).status_code for _ in range(2)] == [502, 429]


IMAGE = "data:image/jpeg;base64,/9j/4AAQ"


def test_ocr_joins_pages_in_order_and_drops_empty_ones():
    model = Mock()
    model.with_structured_output.return_value.batch.return_value = [{"text": "데이터 분석가 \n"}, {"text": " "}, {"text": "필수: SQL"}]
    made = site_ai.run("ocr", site_ai.OcrBody(images=[IMAGE] * 3), model, 0)
    asks = model.with_structured_output.return_value.batch.call_args.args[0]
    assert made == {"ai": True, "text": "데이터 분석가\n필수: SQL"}
    assert len(asks) == 3 and asks[0][1][1][1]["image_url"]["url"] == IMAGE


@pytest.mark.parametrize("images", [[], [IMAGE] * 9, ["https://example.com/a.png"], ["data:text/html;base64,AAAA"], ["data:image/svg+xml;base64,AAAA"]])
def test_ocr_takes_only_image_contents(images):
    with pytest.raises(ValueError):
        site_ai.OcrBody(images=images)


def test_sort_keeps_only_what_the_posting_says():
    text = "페이지 제목: 가나솔루션 · AI 개발 채용\n담당 업무 - 모델 엔지니어\n- 모델 학습과\n배포\n자격 요건\n- Python 경력 3년 이상\n우대 사항\n- SQL 사용 경험"
    job = {"name": "모델 엔지니어", "responsibilities": ["모델 학습과 배포", "매장 청소와 진열"], "required": ["Python 경력 3년 이상", "Python 경력 5년 이상"], "preferred": ["SQL 사용 경험"]}
    made = run("sort", {"text": text}, {"company": "가나솔루션", "title": "없는 제목입니다", "positions": [job, {"name": "없는 직무", "responsibilities": [], "required": [], "preferred": []}]})
    assert made["company"] == "가나솔루션" and made["title"] == ""
    assert made["positions"] == [{"name": "모델 엔지니어", "responsibilities": ["모델 학습과 배포"], "required": ["Python 경력 3년 이상"], "preferred": ["SQL 사용 경험"]}]


def test_traits_keep_only_what_the_person_wrote():
    body = {"text": "나는 일을 시작하면 끝까지 하는 편이야. 가끔 꼼꼼해서 오래 걸려.", "projects": [{"id": "p-ott", "name": "OTT 제휴", "text": "제공사 6곳과 협상"}]}
    good = {"name": "끈기", "quote": "일을 시작하면 끝까지 하는 편", "work": "긴 협상을 마무리해요.", "projects": [1, 9], "letter": "맡은 일을 끝까지 합니다.", "interview": "협상을 마친 경험을 말해요."}
    weak = {"name": "속도", "quote": "꼼꼼해서 오래 걸려", "risk": "늦어질 수 있어요.", "improve": "중간에 먼저 공유해 보세요.", "work": "계약 검토", "letter": "속도를 맞추려 합니다.", "interview": "솔직하게 말해요."}
    answer = {"strengths": [good, {**good, "name": "지어낸 말", "quote": "리더십이 뛰어나"}, {**good, "name": "없는 숫자", "letter": "매출을 90% 높였습니다."}], "weaknesses": [weak], "questions": ["언제 가장 힘들었나요?", " "]}
    made = run("traits", body, answer, answer)
    assert [(s["name"], s["projects"]) for s in made["strengths"]] == [("끈기", ["p-ott"])]
    assert [w["name"] for w in made["weaknesses"]] == ["속도"] and made["questions"] == ["언제 가장 힘들었나요?"]
    with pytest.raises(ValueError):
        run("traits", {"text": "짧아"}, answer)
