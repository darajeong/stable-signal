"""LG전자·삼성전자 공고로 하는 신규 검증 (작업표 33). 기존 평가(무신사 등, data/eval/action_cases.jsonl)와 자료도 실행도 따로다.

실행: backend 폴더에서
    python -m evals.companies            # 모델 없이(비용 없음). 끝에 COMPANIES: OK
    python -m evals.companies --report   # 결과를 data/eval/companies/result.md에 쓴다
    python -m evals.companies --live K07 --model openai:gpt-6-luna   # 실제 AI로 한 사례만(비용 발생). live/K07.json에 남긴다

자료 폴더(DATA_DIR)를 data/eval/companies로 바꿔 서버 코드를 그대로 돌린다. 그래서 기존 자료와 섞이지 않는다.
한 프로세스에서 자료 폴더를 두 번 정할 수 없으므로 pytest에서는 이 파일을 따로 실행해 결과만 본다.
"""
import argparse
import json
import os
import re
import sys
import tempfile
import time
from pathlib import Path

# 아직 못 푼 문제. 기대값을 낮추지 않고 '남은 문제'로 따로 센다. 고쳐져서 통과하면 실패로 알려 주니 그때 지운다.
KNOWN: dict[str, str] = {}  # 12/22: 7건(괄호 속 SQL, '시장 조사' ← '리서치')을 search.py에서 고쳐 비었다

ROOT = Path(__file__).resolve().parents[2] / "data" / "eval" / "companies"


def check_sources(data, cases: list[dict]) -> list[str]:
    """정답에 적은 인용이 공고와 경력 원문에 그대로 있는지, 사건 해시가 맞는지."""
    errors = []
    for event in data.events().values():
        if data.content_hash(data.event_text(event)) != event["content_hash"]:
            errors.append(f"{event['event_id']}: 해시가 다름")
    for case in cases:
        career = {row["ref"]: row["text"] for row in data.career(case["user_id"])}
        for cite in case.get("job_citations", []):
            text = (ROOT / "jobs" / cite["job_id"] / f"v{cite['version']}.md").read_text(encoding="utf-8")
            section = re.search(rf"^## {cite['section']}\n(.*?)(?=^## |\Z)", text, flags=re.S | re.M)
            if not section or cite["quote"] not in section.group(1):
                errors.append(f"{case['case_id']}: 공고에 없는 인용 '{cite['quote']}'")
        for cite in case.get("career_citations", []):
            if cite["quote"] not in career.get(cite["ref"], ""):
                errors.append(f"{case['case_id']}: 경력에 없는 인용 {cite['ref']} '{cite['quote']}'")
    return errors


def check_case(data, case: dict, run: dict) -> list[str]:
    """행동, 결과물, 공고 요건, 경력 인용을 정답과 원문에 대조한다."""
    result, wrong = run["result"], []
    decision = result.get("decision") or {}
    if (decision.get("action"), decision.get("rule")) != (case["expected_action"], case["expected_rule"]):
        wrong.append(f"행동: 정답 {case['expected_action']} 규칙 {case['expected_rule']}, 실제 {decision.get('action')} 규칙 {decision.get('rule')}")
    draft = result.get("draft") or {}
    if draft.get("kind") != case.get("expected_output"):
        wrong.append(f"결과물: 정답 {case.get('expected_output')}, 실제 {draft.get('kind')}")
    missing = result.get("missing") or []
    if "expected_missing" in case and missing != case["expected_missing"]:
        wrong.append(f"빠진 정보: 정답 {case['expected_missing']}, 실제 {missing}")
    wrong += [f"빠진 요건에 없음: {item}" for item in case.get("missing_includes", []) if item not in missing]
    posting = data.event_text(data.events()[case["event_id"]])
    evidence = result.get("evidence") or {}
    wrong += [f"공고 원문에 없는 요건: {item}" for item in evidence if f"- {item}\n" not in posting]
    career = {row["ref"]: row["text"] for row in data.career(case["user_id"])}
    for rows in evidence.values():
        wrong += [f"경력 원문과 다른 인용: {row['ref']}" for row in rows if career.get(row["ref"]) != row["text"]]
    for cite in case.get("career_citations", []):
        if cite["ref"] not in {row["ref"] for row in evidence.get(cite["requirement"], [])}:
            wrong.append(f"근거 누락: '{cite['requirement']}'에 {cite['ref']}가 없음")
    for ref in re.findall(r"\[(U\d+/[\w.-]+#\d+)\]", draft.get("body", "")):
        if ref not in career:
            wrong.append(f"결과물에 없는 출처: {ref}")
    return wrong


def run_live(data, Settings, Service, prepare, case: dict, model: str) -> int:
    """사례 하나를 실제 AI로 실행하고 결과물·출처·비용을 남긴다. 점수(result.md)에는 넣지 않는다."""
    from langchain_core.tracers.langchain import wait_for_all_tracers

    with tempfile.TemporaryDirectory() as folder:
        service = Service(Settings(database_url=f"sqlite:///{(Path(folder) / 'live.db').as_posix()}", model=model, model_light="",
                                   evidence_judge=False, evidence_fallback=False))
        try:
            job_id = data.events()[case["event_id"]]["job_id"]
            session = prepare(service, case["user_id"], job_id, case["application_status"], case["processed_versions"])
            started = time.monotonic()
            run = service.execute(service.start(session, case["user_id"], case["event_id"])["id"])
            seconds = round(time.monotonic() - started)
            wrong = check_case(data, case, run)
        finally:
            service.close()
            wait_for_all_tracers()
    result = run["result"]
    draft = result.get("draft") or {}
    record = {"case_id": case["case_id"], "event_id": case["event_id"], "user_id": case["user_id"], "run_id": run["id"], "ran_at": run["created_at"],
              "model": model, "seconds": seconds, "status": run["status"], "decision": result.get("decision"), "wrong": wrong,
              "error": result.get("error"), "usage": result.get("usage"), "made_by": draft.get("made_by"), "body": draft.get("body")}
    (ROOT / "live").mkdir(exist_ok=True)
    (ROOT / "live" / f"{case['case_id']}.json").write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"{'FAIL' if wrong else 'PASS'} {case['case_id']} {run['status']} {seconds}초, 실행 ID {run['id']}")
    print("\n".join(f"    틀림 - {line}" for line in wrong))
    return 1 if wrong else 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", action="store_true", help="결과를 result.md에 쓴다")
    parser.add_argument("--live", metavar="사례", help="이 사례 하나를 실제 AI로 실행한다(비용 발생)")
    parser.add_argument("--model", default="", help="--live에 쓸 모델. 예: openai:gpt-6-luna")
    args = parser.parse_args(argv)
    if bool(args.live) != bool(args.model):
        parser.error("--live와 --model은 함께 적습니다.")
    sys.stdout.reconfigure(encoding="utf-8")
    if "app.data" in sys.modules:
        raise RuntimeError("자료 폴더를 바꾸려면 새 프로세스에서 python -m evals.companies로 실행하세요.")
    os.environ.update(DATA_DIR=str(ROOT), SEARCH_METHOD="keyword", SEARCH_EXPAND="",
                      EVIDENCE_JUDGE="0", EVIDENCE_FALLBACK="0")
    if not args.live:
        os.environ["LANGSMITH_TRACING"] = "false"  # 모델 없는 실행은 기록하지 않는다

    from app import data
    from app.config import Settings
    from app.service import Service
    from evals.scenarios import prepare, run_scenario

    cases = [json.loads(line) for line in (ROOT / "cases.jsonl").read_text(encoding="utf-8").splitlines()]
    flows = json.loads((ROOT / "scenarios.json").read_text(encoding="utf-8"))
    if args.live:
        return run_live(data, Settings, Service, prepare, next(c for c in cases if c["case_id"] == args.live), args.model)
    rows, passed = [], 0
    sources = check_sources(data, cases)
    print(f"{'FAIL' if sources else 'PASS'} 원문 대조: 인용과 해시 {'; '.join(sources)}".rstrip())
    with tempfile.TemporaryDirectory() as folder:
        service = Service(Settings(database_url=f"sqlite:///{(Path(folder) / 'companies.db').as_posix()}", model="", model_light="",
                                   evidence_judge=False, evidence_fallback=False))
        try:
            for case in cases:
                job_id = data.events()[case["event_id"]]["job_id"]
                session = prepare(service, case["user_id"], job_id, case["application_status"], case["processed_versions"])
                run = service.execute(service.start(session, case["user_id"], case["event_id"])["id"])
                wrong = check_case(data, case, run)
                decision = run["result"].get("decision") or {}
                rows.append((case["case_id"], f"{case['event_id']} · {case['user_id']} {case['application_status']}", f"{case['expected_action']} 규칙 {case['expected_rule']}",
                             f"{decision.get('action')} {decision.get('reason_code')}", wrong, run))
            for flow in flows:
                wrong, last, _ = run_scenario(service, flow)
                decision = last["result"].get("decision") or {}
                rows.append((flow["scenario_id"], flow["name"], f"대기 {flow['expect']['pending_approvals']}건, 발송 {flow['expect']['outbox']}건",
                             f"{decision.get('action')} {decision.get('reason_code')}", wrong, last))
        finally:
            service.close()
    def verdict(name: str, wrong: list[str]) -> str:
        return ("KNOWN" if wrong else "FIXED") if name in KNOWN else "FAIL" if wrong else "PASS"

    for name, given, expected, actual, wrong, _ in rows:
        passed += not wrong
        print(f"{verdict(name, wrong)} {name} {given}: {actual}")
        for line in wrong:
            print(f"    틀림 - {line}")
    marks = [verdict(row[0], row[4]) for row in rows]
    if "FIXED" in marks:
        print("고쳐진 문제가 있습니다. KNOWN 목록에서 지워 주세요.")
    ok = not sources and not {"FAIL", "FIXED"} & set(marks)
    print(f"COMPANIES: {'OK' if ok else 'FAIL'} (맞음 {passed}/{len(rows)}, 남은 문제 {marks.count('KNOWN')})")
    if args.report:
        lines = ["# LG전자·삼성전자 신규 검증 결과", "", "`python -m evals.companies --report`가 쓴 파일이다. 모델 없이 서버 코드(LangGraph)를 돌렸고, 기존 평가 점수와 합치지 않는다.", "",
                 f"맞음 {passed}/{len(rows)}, 남은 문제 {marks.count('KNOWN')}", "", "| 사례 | 입력 | 기대 | 실제 | 결과 |", "| --- | --- | --- | --- | --- |"]
        lines += [f"| {n} | {g} | {e} | {a} | {'맞음' if not w else '남은 문제: ' + KNOWN[n] if n in KNOWN else '틀림: ' + '; '.join(w)} |" for n, g, e, a, w, _ in rows]
        (ROOT / "result.md").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
