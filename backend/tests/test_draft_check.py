"""결과물 검사와 한 번 고치기(steps/draft_check.py, 12/19 하네스). 정해진 답을 내는 가짜 모델로 연결만 확인한다."""
import json

from langchain_core.messages import AIMessage

from app import data
from app.config import Settings
from app.service import Service, efforts
from app.steps import draft_check as dc
from app.steps.extract import read_facts
from app.steps.write import role_models, with_effort
from app.contracts import Deps
from app.usage import TokenLimitExceeded
from tests.conftest import play, prepare
from tests.test_agent import ScriptedModel, call


def changed_state(status: str = "작성 중") -> dict:
    return {"event_type": "NEW_POSTING", "version": 2, "application_status": status,
            "facts": read_facts(data.posting("JOB-001", 2)),
            "history": [{"version": 1, "facts": read_facts(data.posting("JOB-001", 1))}]}


def test_posting_changes_from_history():
    """JOB-001 v1→v2: SQL이 우대에서 필수로, 대시보드 우대 추가, 마감 12-30 → 12-28 (S01 정답)"""
    kinds = {c["kind"]: (c["before"], c["after"]) for c in dc.posting_changes(changed_state())}
    assert kinds == {
        "우대 → 필수": ("SQL 사용 경험", "SQL 실무 경험"),
        "우대 추가": (None, "대시보드 구축 경험"),
        "마감 바뀜": ("2026-12-30", "2026-12-28"),
    }


def test_no_changes_for_first_version_or_after_applying_deadline():
    state = changed_state()
    assert dc.posting_changes(state | {"history": []}) == []
    assert dc.posting_changes(state | {"event_type": "DISCLOSURE"}) == []
    # 이미 지원했으면 마감이 바뀌어도 할 일이 없다(면접 예상 질문)
    assert "마감 바뀜" not in [c["kind"] for c in dc.posting_changes(changed_state("지원 완료"))]


def test_missed_changes_needs_change_word_on_the_same_line():
    changes = dc.posting_changes(changed_state())
    body = "## 이번 공고에서 달라진 점\n- SQL 실무 경험이 우대에서 필수로 바뀌었습니다.\n- 대시보드 구축 경험이 우대에 새로 생겼습니다.\n- 마감이 12월 28일로 당겨졌습니다."
    assert dc.missed_changes(body, changes) == []
    assert len(dc.missed_changes("SQL로 주문 데이터를 추출했다. [U1/P-03#2]", changes)) == 3


def test_leaks_and_claims():
    body = "공고는 `/input/posting.md`에서 인용했습니다. matching.json 순위를 따랐습니다.\n- SQL로 추출했다. [U1/P-03#2] 결과를 정리했다.\n- [U1/P-05#2]"
    assert dc.leaks(body) == ["/input", "matching.json", "posting.md"]
    assert dc.claims(body) == ["SQL로 추출했다. [U1/P-03#2]"]  # 출처만 있는 줄은 문장이 아니다


def test_transient_errors_only():
    assert dc.transient(RuntimeError("Error code: 400 - Invalid prompt: your prompt was flagged as potentially violating"))
    assert dc.transient(RuntimeError("Error code: 400 - Request blocked."))
    assert not dc.transient(TokenLimitExceeded("토큰 상한(200,000)을 넘었습니다: 206,222"))
    assert not dc.transient(ValueError("model not found"))
    tries = []

    def flaky():
        tries.append(1)
        if len(tries) == 1:
            raise RuntimeError("prompt was flagged")
        return "ok"
    assert dc.call(flaky) == "ok" and len(tries) == 2


def verdicts(*rows) -> AIMessage:
    """with_structured_output(Verdicts)가 읽는 도구 호출 모양"""
    sentences = [{"index": i, "supported": ok, "problem": problem, "fix": fix} for i, ok, problem, fix in rows]
    return AIMessage("", tool_calls=[{"name": "Verdicts", "args": {"sentences": sentences}, "id": f"v{len(rows)}{rows[0][1]}"}])


def test_check_and_repair_fixes_once_and_records():
    state = {"user_id": "U4", "version": 1, "facts": None, "history": []}
    allowed = {row["ref"] for row in data.career("U4")}
    body = "# 수정안\n`/input/posting.md`를 보면 SQL이 필수입니다.\n- 요청서 양식을 만들었다. [U4/P-03#1]"
    fixed = "# 수정안\n공고를 보면 SQL이 필수입니다.\n- 필요한 항목, 기간, 제외 조건을 적는 요청서 양식을 만들었다. [U4/P-03#2]"
    model = ScriptedModel(messages=iter([
        verdicts((1, False, "다른 문단의 내용", "U4/P-03#2를 붙인다")),  # 1차 검사
        AIMessage(fixed),  # 고치기
        verdicts((1, True, "", "")),  # 고친 글 검사
    ]))
    final, record = dc.check_and_repair(model, body, state, allowed)
    assert final == fixed
    assert record["repaired"] is True
    assert record["first"]["leaks"] == ["/input", "posting.md"]
    assert record["first"]["weak"][0]["problem"] == "다른 문단의 내용"
    assert record["after"] == {"unknown_refs": [], "no_refs": False, "leaks": [], "missed_changes": [], "weak": [], "understated": []}
    assert record["rounds"] == 1  # 고친 글에 문제가 없으면 더 고치지 않는다


def test_worse_repair_is_dropped():
    """고친 글이 더 나쁘면(꾸민 문장이 늘면) 버리고 처음 글을 쓴다. 두 번째 고치기도 처음 글에서 한다."""
    state = {"user_id": "U4", "version": 1, "facts": None, "history": []}
    body = "# 수정안\n- 요청서 양식을 만들었다. [U4/P-03#1]"
    worse = "# 수정안\n- 요청서 양식을 만들어 재요청을 90% 줄였다. [U4/P-03#1]\n- 팀을 이끌었다. [U4/P-03#1]"
    model = ScriptedModel(messages=iter([
        verdicts((1, False, "다른 문단의 내용", "U4/P-03#2를 붙인다")),
        AIMessage(worse), verdicts((1, False, "없는 숫자", "숫자를 뺀다"), (2, False, "부풀린 역할·성과", "뺀다")),
        AIMessage(worse), verdicts((1, False, "없는 숫자", "숫자를 뺀다"), (2, False, "부풀린 역할·성과", "뺀다")),
    ]))
    final, record = dc.check_and_repair(model, body, state, {row["ref"] for row in data.career("U4")})
    assert final == body and record["repaired"] is False and record["worse"] == 2 and record["rounds"] == 2
    assert record["after"]["weak"][0]["problem"] == "다른 문단의 내용"


def test_no_refs_is_repaired():
    """경력 출처가 하나도 없으면(그대로면 HOLD) 고치게 한다"""
    state = {"user_id": "U4", "version": 1, "facts": None, "history": []}
    fixed = "# 수정안\n- 필요한 항목, 기간, 제외 조건을 적는 요청서 양식을 만들었다. [U4/P-03#2]"
    model = ScriptedModel(messages=iter([AIMessage(fixed), verdicts((1, True, "", ""))]))
    final, record = dc.check_and_repair(model, "# 수정안\n- 요청서 양식을 만들었다.", state, {row["ref"] for row in data.career("U4")})
    assert final == fixed and record["first"]["no_refs"] is True and record["after"]["no_refs"] is False


def test_broken_repair_is_rejected():
    """고친 글이 절반 넘게 짧아지거나 출처가 사라지면 앞의 글을 쓴다"""
    state = {"user_id": "U4", "version": 1, "facts": None, "history": []}
    body = "# 수정안\n`/input/posting.md`를 보면 SQL이 필수입니다.\n- 요청서 양식을 만들었다. [U4/P-03#2]"
    model = ScriptedModel(messages=iter([verdicts((1, True, "", "")), AIMessage("죄송합니다.")]))
    final, record = dc.check_and_repair(model, body, state, {row["ref"] for row in data.career("U4")})
    assert final == body and record["repaired"] is False and "앞의 글" in record["repair_rejected"]


def test_graph_runs_check_after_agent(tmp_path):
    """DRAFT_CHECK를 켜면 writer가 쓴 뒤 검사·고치기를 하고 /plan.json에 기록한다. 고친 글이 승인 대기로 간다."""
    settings = Settings(database_url=f"sqlite:///{(tmp_path / 't.db').as_posix()}", model="", draft_check=True)
    written = "# 수정안\n`/input/changes.md`대로 고쳤습니다.\n- SQL로 주문 데이터를 추출했다. [U1/P-03#2]"
    fixed = ("# 수정안\n## 이번 공고에서 달라진 점\n- SQL 실무 경험이 우대에서 필수로 바뀌었습니다.\n- 대시보드 구축 경험이 우대에 추가됐습니다.\n"
             "- 마감이 2026-12-28로 바뀌었습니다.\n- SQL로 주문 데이터를 추출했다. [U1/P-03#2]")
    model = ScriptedModel(messages=iter([
        call("write_file", file_path="/result.md", content=written), AIMessage("완료"),
        verdicts((1, True, "", "")), AIMessage(fixed), verdicts((1, True, "", "")),
    ]))
    service = Service(settings, model=model)
    session = prepare(service, "U1", "JOB-001", "작성 중", [1])
    run = play(service, session, "U1", "JOB-001-v2")
    service.close()
    assert run["status"] == "승인 대기"
    assert run["result"]["draft"]["body"].startswith(fixed)
    checks = json.loads(run["result"]["draft"]["files"]["/plan.json"])["checks"]
    assert checks["repaired"] is True
    assert checks["first"]["leaks"] == ["/input", "changes.md"]
    assert len(checks["first"]["missed_changes"]) == 3 and checks["after"]["missed_changes"] == []


def test_role_effort():
    from langchain_openai import ChatOpenAI

    assert efforts(" coordinator=low, writer=high ,bad") == {"coordinator": "low", "writer": "high"}
    top = ChatOpenAI(model="gpt-6-luna", api_key="test")
    roles = role_models(Deps(search=None, invalid_reason=None, send=None, model=top, effort={"career-matcher": "low"}))
    assert roles["career-matcher"].reasoning_effort == "low" and roles["writer"].reasoning_effort is None
    assert top.reasoning_effort is None  # 원본은 그대로
    fake = ScriptedModel(messages=iter([]))
    assert with_effort(fake, "low") is fake  # 추론 강도가 없는 모델은 그대로


def test_tenure_is_computed_by_rule():
    """에이전트는 오늘 날짜를 모르므로 근무 기간은 기준일(사건을 받은 날)로 서버가 계산해 준다"""
    from app.steps.tenure import as_of, tenure, with_tenure

    assert as_of({"received_at": "2026-12-16T15:00:00+09:00"}) == "2026-12-16" and as_of({}) == ""
    assert tenure("예시리테일, 데이터 분석 담당, 2024-03 ~ 재직 중", "2026-12-16") == "(2026-12-16 기준 근무 2년 9개월)"
    assert tenure("예시리서치, 리서치 보조, 2022-09 ~ 2024-02", "2026-12-16") == "(근무 1년 6개월)"
    assert tenure("2026-11 ~ 재직 중", "2026-12-16") == "(2026-12-16 기준 근무 1개월)"
    assert with_tenure("SQL 강의 수강 예정(2027-01)", "2026-12-16") == "SQL 강의 수강 예정(2027-01)"
    assert with_tenure("2024-03 ~ 재직 중", "") == "2024-03 ~ 재직 중"  # 기준일이 없으면 붙이지 않는다


def test_working_words_count_as_leaks():
    """12/19 측정: 근무 기간을 붙여 주자 writer가 '서버가 계산한 ... 회사·기간 줄'처럼 작업 용어를 글에 적었다"""
    found = dc.leaks("경력기술서의 회사·기간 줄에 서버가 계산한 기준일 현재 경력 2년 10개월이 기재되어 있습니다. 서버 계산 기간입니다.")
    assert found and all(dc.leaks(text) for text in ["서버가 계산한 기간", "서버 계산 기간", "회사·기간 줄", "계산된 근무 기간"])
    assert dc.leaks("대여와 결제 서버를 만듭니다. 서버 개발 경력 3년 이상. 2024-03부터 근무 2년 9개월") == []


def test_understated_career_is_repaired():
    """12/19 Claude 블라인드 채점: 프로젝트 기록에 결과가 있는데 '근거 없음'이라고 쓴 문장을 본인 경력 문단 전부와 대조해 고친다"""
    state = {"user_id": "U1", "version": 1, "facts": None, "history": [], "received_at": "2026-12-16T15:00:00+09:00"}
    body = "# 면접 준비\n- 고객 이탈 분석 리포트를 썼다. [U1/resume#4]\n- 분석 결과와 제안은 근거 없음입니다."
    fixed = "# 면접 준비\n- 고객 이탈 분석 리포트를 썼다. [U1/resume#4]\n- 분석 결과를 바탕으로 고객을 네 그룹으로 나눠 안내를 제안했다. [U1/P-03#4]"
    asked = AIMessage("", tool_calls=[{"name": "UnderstatedList", "id": "u1", "args": {"sentences": [
        {"index": 1, "contradicted": True, "refs": ["U1/P-03#4", "U1/없는#1"], "fix": "P-03#4의 제안을 적는다"}]}}])
    model = ScriptedModel(messages=iter([
        verdicts((1, True, "", "")), asked,  # 1차 검사: 출처 문장은 괜찮고, '근거 없음' 문장은 경력 문단에 있다
        AIMessage(fixed), verdicts((1, True, "", ""), (2, True, "", "")),  # 고친 글에는 '없다'는 문장이 없어 대조하지 않는다
    ]))
    final, record = dc.check_and_repair(model, body, state, {row["ref"] for row in data.career("U1")})
    assert final == fixed and record["repaired"] is True
    assert record["first"]["understated"] == [{"sentence": "분석 결과와 제안은 근거 없음입니다.", "refs": ["U1/P-03#4"]}]
    assert record["after"]["understated"] == []
    assert dc.NEGATIVE.search("기재된 정보만으로 2년 이상 충족 여부를 단정하기 어렵습니다") and not dc.NEGATIVE.search("SQL로 데이터를 뽑았다")


def test_projects_note_gives_all_own_project_records():
    """writer는 근거 검색에 걸린 문단만이 아니라 본인 프로젝트 기록 전부를 받는다. 다른 팀이 한 일·예정인 일 문장은 뺀다"""
    from app.steps.write import input_names, projects_note

    career = data.career("U1")
    note = projects_note(career)
    assert "## 고객 이탈 분석" in note and "[U1/P-03#3]" in note and "/resume#" not in note
    assert "/input/projects.md" in input_names({"user_id": "U1", "history": []})
    mixed = [{"ref": "U9/P-01#1", "title": "가", "text": "데이터팀이 모델을 맡았다. 나는 결과를 정리했다."},
             {"ref": "U9/P-01#2", "title": "가", "text": "SQL 강의를 들을 예정이다."}]
    assert projects_note(mixed) == "## 가\n- 나는 결과를 정리했다. [U9/P-01#1]"


def test_repair_asks_for_changes_section_only_when_missed():
    """12/19 측정: 고치기 지시문에 '달라진 점' 절 안내를 늘 넣자 변경이 없는 사례에도 그 절을 지어 붙였다"""
    assert "달라진 점" not in dc.REPAIR and "새로 만들지 않는다" in dc.REPAIR


def test_changes_never_pair_a_requirement_that_is_still_there():
    """그대로 남은 요건을 '바뀌었다'고 하지 않는다(실제 공고의 긴 문장은 '경험이 있으신 분'이 겹친다, 12/24)."""
    kept, old, new = "데이터 마트 구축 경험이 있으신 분", "SQL로 데이터를 처리할 수 있으신 분", "Snowflake 사용 경험이 있으신 분"
    facts = lambda items: {"required": items, "preferred": [], "deadline": {"kind": "rolling", "value": "상시"}}
    changes = dc.posting_changes({"version": 2, "facts": facts([kept, new]), "history": [{"version": 1, "facts": facts([kept, old])}]})
    assert kept not in [change["before"] for change in changes]
    assert {old, new} <= {change[side] for change in changes for side in ("before", "after")}
