"""Deep Agent와 모델 한 번 호출 비교 (특강 4교시 S4-6 방식).

같은 사건(S01: U1 작성 중, JOB-001 v1 처리됨 → v2 도착)을 그래프로 끝까지 돌린다. write 단계에서
같은 입력(공고·이전 버전·경력·근거·적합도)으로
  ① Deep Agent: 팀장 계획(write_todos) + 팀원 위임(task) + 파일
  ② 한 번 호출: 같은 규칙을 담은 프롬프트로 모델 1회
를 둘 다 실행해 호출 수, 토큰, 시간, 출처 검사, 공고 변화 반영을 표로 비교한다.
판단(ACTION/SILENT/HOLD)은 서버 규칙이 정하므로 두 방식이 같다. 비교하는 것은 결과물을 만드는 방법이다.

실행(비용 발생, 약 $0.02): backend 폴더에서
    python -m evals.compare_single
결과 표는 data/eval/compare_single.md에도 남긴다.
"""
import json
import re
import sys
import tempfile
import time
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime
from pathlib import Path

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.tracers.context import register_configure_hook

SINGLE_PROMPT = """너는 이직 준비생의 지원 자료를 준비한다. 아래 자료만 보고 한 번에 {goal}을 작성한다.
맨 앞에 "## 공고에서 달라진 점"을 두고, 이전 버전과 비교해 요건·마감에서 추가, 삭제, 우대→필수 같은 변화만 적는다.

{rules}

[이전 버전 공고(자료)]
{previous}

[지금 공고(자료)]
{posting}

[경력기술서 문장(자료)]
{resume}

[검색한 경력 근거(자료)]
{evidence}

[요건별 적합도(자료)]
{matching}
"""


class CallCounter(BaseCallbackHandler):
    """모델 호출과 도구 호출 수. 토큰은 usage.track이 센다"""

    def __init__(self):
        self.model_calls = 0
        self.tool_calls = 0

    def on_chat_model_start(self, *args, **kwargs):
        self.model_calls += 1

    def on_llm_start(self, *args, **kwargs):
        self.model_calls += 1

    def on_tool_start(self, *args, **kwargs):
        self.tool_calls += 1


_counter: ContextVar[CallCounter | None] = ContextVar("stable_signal_call_counter", default=None)
register_configure_hook(_counter, inheritable=True)


@contextmanager
def measure(token_limit: int):
    from app.usage import track

    counter = CallCounter()
    reset = _counter.set(counter)
    started = time.perf_counter()
    stats: dict = {}
    try:
        with track(token_limit) as budget:
            yield stats
    finally:
        _counter.reset(reset)
        report = budget.report()
        stats.update(
            model_calls=counter.model_calls, tool_calls=counter.tool_calls, seconds=round(time.perf_counter() - started, 1),
            tokens=report["total_tokens"], cost=report["cost_usd"],
        )


def single_call(state, deps, interview: bool) -> str:
    from app import data
    from app.steps import write as w

    rules = w.COORDINATOR.split("\n규칙\n", 1)[1].strip()
    goal = w.INTERVIEW if interview else w.REVISION
    career = data.career(state["user_id"])
    prompt = SINGLE_PROMPT.format(
        goal=goal, rules="규칙\n" + rules,
        previous=w.previous_posting(state) or "(첫 버전)",
        posting=state["posting"],
        resume="\n".join(f"- {row['text']} [{row['ref']}]" for row in career if "/resume#" in row["ref"]),
        evidence=json.dumps(state["evidence"], ensure_ascii=False, indent=2),
        matching=json.dumps(state.get("matching") or {}, ensure_ascii=False, indent=2),
    )
    reply = deps.model.invoke(prompt)
    return reply.content if isinstance(reply.content, str) else "".join(part.get("text", "") for part in reply.content if isinstance(part, dict))


def check(text: str, allowed: set[str]) -> dict:
    """결과물 점검. 출처는 [U1/P-03#2] 형식, 공고 변화는 S01 정답(SQL 우대→필수, 마감 12-30→12-28)"""
    from app.steps.write import REF

    refs = set(REF.findall(text))
    return {
        "refs": len(refs),
        "bad_refs": sorted(refs - allowed),
        "sql_required": bool(re.search(r"SQL.{0,60}필수|필수.{0,60}SQL", text, re.S)),
        "deadline": bool(re.search(r"12[-./월 ]+28", text)),
        "chars": len(text),
    }


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    from app import data
    from app.config import Settings
    from app.service import Service
    from app.steps import write as w

    from evals.scenarios import run_scenario

    settings_probe = Settings()
    if not settings_probe.model:
        print("MODEL이 비어 있습니다. backend/.env에 MODEL을 넣거나 MODEL=openai:gpt-6-luna 처럼 앞에 붙여 실행하세요.")
        return 1

    results: dict = {}
    original = w.run_with_roles

    def both(state, deps, interview):
        with measure(deps.token_limit) as agent:
            body, files, usage = original(state, deps, interview)
        # 토큰은 실제 실행의 비용 장부를 쓴다(track이 겹치면 안쪽 장부만 센다)
        agent.update(tokens=usage["total_tokens"], cost=usage["cost_usd"])
        results["agent"] = {**agent, "text": body + "\n\n" + files.get("/work/requirements.md", ""), "plan": files.get(w.PLAN)}
        with measure(deps.token_limit) as single:
            results["single"] = {"text": single_call(state, deps, interview)}
        results["single"].update(single)
        results["allowed"] = {row["ref"] for row in data.career(state["user_id"])}
        return body, files, usage

    w.run_with_roles = both
    scenario = next(s for s in json.loads((data.DATA / "eval" / "scenarios.json").read_text(encoding="utf-8")) if s["scenario_id"] == "S01")
    with tempfile.TemporaryDirectory() as folder:
        service = Service(Settings(database_url=f"sqlite:///{(Path(folder) / 'compare.db').as_posix()}"))
        try:
            failures, last, _ = run_scenario(service, scenario)
        finally:
            service.close()
            w.run_with_roles = original
            from langchain_core.tracers.langchain import wait_for_all_tracers

            wait_for_all_tracers()
    if "single" not in results:
        print(f"write 단계까지 가지 못했습니다: {last['status']} {last['result'].get('error')}")
        return 1

    a, s = results["agent"], results["single"]
    ca, cs = check(a["text"], results["allowed"]), check(s["text"], results["allowed"])
    plan = json.loads(a["plan"]) if a.get("plan") else {"todos": [], "delegations": []}
    yes = lambda ok: "✅" if ok else "❌"  # noqa: E731
    money = lambda v: "-" if v is None else f"${v:.4f}"  # noqa: E731
    rows = [
        ("판단 (서버 규칙)", f"{last['result']['decision']['action']} {last['result']['decision']['reason_code']}", "같음 (판단은 서버가 정한다)"),
        ("계획 (write_todos)", f"할 일 {len(plan['todos'])}개", "없음"),
        ("팀원 위임 (task)", " → ".join(d["to"] for d in plan["delegations"]) or "없음", "없음"),
        ("모델 호출", str(a["model_calls"]), str(s["model_calls"])),
        ("도구 호출", str(a["tool_calls"]), str(s["tool_calls"])),
        ("총 토큰", f"{a['tokens']:,}", f"{s['tokens']:,}"),
        ("비용(추정)", money(a["cost"]), money(s["cost"])),
        ("시간(초)", str(a["seconds"]), str(s["seconds"])),
        ("경력 출처 수", str(ca["refs"]), str(cs["refs"])),
        ("없는 출처", ", ".join(ca["bad_refs"]) or "0개", ", ".join(cs["bad_refs"]) or "0개"),
        ("출처 검사 통과", yes(ca["refs"] > 0 and not ca["bad_refs"]), yes(cs["refs"] > 0 and not cs["bad_refs"])),
        ("공고 변화: SQL 우대→필수", yes(ca["sql_required"]), yes(cs["sql_required"])),
        ("공고 변화: 마감 12-28", yes(ca["deadline"]), yes(cs["deadline"])),
        ("결과 글자 수", f"{ca['chars']:,}", f"{cs['chars']:,}"),
    ]
    table = "\n".join(["| 항목 | Deep Agent | 한 번 호출 |", "| --- | --- | --- |"] + [f"| {k} | {x} | {y} |" for k, x, y in rows])
    model = Settings().model
    header = (
        f"# Deep Agent vs 한 번 호출 (S01)\n\n"
        f"- 실행: {datetime.now():%Y-%m-%d %H:%M}, 모델 `{model}`, 실행 ID `{last['id']}` (LangSmith에서 이 ID로 Trace 열기)\n"
        f"- 같은 입력: U1 작성 중, JOB-001 v1 처리됨 → v2 도착. 공고·이전 버전·경력기술서·검색 근거·적합도를 두 방식에 똑같이 넣었다.\n"
        f"- Deep Agent 쪽 토큰·시간에는 팀원 몫이 모두 들어 있다. 한 번 호출은 같은 규칙을 프롬프트에 넣고 모델을 1회 부른다.\n"
        f"- 시나리오 결과: {'PASS' if not failures else 'FAIL ' + '; '.join(failures)}\n\n"
    )
    footer = (
        "\n\n이 표는 정답 비교가 아니다. 한 번의 실행이라 숫자는 실행마다 달라진다. "
        "공고 변화 두 줄은 S01 정답(SQL 우대→필수, 마감 12-30→12-28)이 결과물(Deep Agent는 결과물 + requirements.md)에 있는지만 본다.\n"
        "이 표가 재지 않는 것: 역할별 도구·쓰기 권한(팀원은 읽기·검색만), 중간 파일(requirements.md·matching.json)로 남는 과정, "
        "Trace에서 계획 → 위임 → 결과를 따라갈 수 있는지, 작업자 모델 실패 시 상위 모델 재실행. Deep Agent가 더하는 것은 주로 여기에 있다.\n"
    )
    out = data.DATA / "eval" / "compare_single.md"
    out.write_text(header + table + footer, encoding="utf-8")
    print(header + table)
    print(f"\n저장: {out}")
    print("\n--- 한 번 호출 결과 앞부분 ---\n" + s["text"][:800])
    return 0


if __name__ == "__main__":
    sys.exit(main())
