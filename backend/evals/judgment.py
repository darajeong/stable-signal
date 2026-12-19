"""형준 · 판단·효율 측정 (노션 12/18 ② '형준 — 판단·효율 측정').

행동 사례(data/eval/action_cases.jsonl)를 LangSmith evaluate()로 두 방식에 똑같이 돌려 비교한다.
  기본: 12/16 첫 판단 그래프(PR #18 이전) 방식. 다시 찾을 때 흔한 낱말만 빼고, 검색에 걸린 문단은 모두 근거로 본다.
  개선: 지금 main. 다시 찾을수록 다른 표현을 더하고(rewrite), 다른 팀이 한 일·앞으로 할 일은 근거에서 뺀다(supports).
판단 규칙(ACTION/SILENT/HOLD)과 데이터는 두 방식이 같다. 바뀌는 것은 근거 검색 단계뿐이다.

재는 것 (노션 정의)
  행동 일치율 = 정답 판단(행동과 규칙 번호)과 같은 사례 수 ÷ 전체 사례 수
  응답 시간 중앙값 = LangSmith 실험 화면 Latency 열(사례 하나를 처음부터 끝까지 처리한 시간)의 중앙값
  토큰 사용량 = 전체 토큰 합 ÷ 사례 수 (SILENT·HOLD는 모델을 부르지 않아 0)

실행: backend 폴더에서 (LANGSMITH_API_KEY가 backend/.env에 있어야 한다)
    python -m evals.judgment                 # 모델 없이. 비용 0, 결과물은 임시 초안이라 토큰도 0
    python -m evals.judgment --model         # backend/.env의 MODEL로 결과물까지 작성. 비용 발생
    python -m evals.judgment --repetitions 3 # 사례마다 3번씩 (응답 시간을 더 고르게)
결과 표는 data/eval/judgment_efficiency.md에 남긴다. 비공개 Trace 링크는 적지 않고 실험 이름만 적는다.
"""
import argparse
import json
import statistics
import sys
import tempfile
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASES = ROOT / "data" / "eval" / "action_cases.jsonl"
REPORT = ROOT / "data" / "eval" / "judgment_efficiency.md"
DATASET = "stable-signal-action-cases"
VARIANTS = ("기본", "개선")


def load_cases() -> list[dict]:
    return [json.loads(line) for line in CASES.read_text(encoding="utf-8").splitlines() if line.strip()]


@contextmanager
def variant(name: str):
    """'기본'이면 근거 검색을 PR #18 이전 코드로 잠시 바꾼다. '개선'은 그대로 둔다."""
    from app.steps import search

    if name == "개선":
        yield
        return
    saved = search.rewrite, search.supports

    def old_rewrite(requirement: str, attempt: int) -> str:  # PR #18 이전: 흔한 낱말만 뺀다
        return requirement if attempt == 0 else (search.GENERIC.sub(" ", requirement).strip() or requirement)

    search.rewrite, search.supports = old_rewrite, (lambda query, passage, requirement=None: True)  # 검색에 걸리면 모두 근거
    try:
        yield
    finally:
        search.rewrite, search.supports = saved


INPUT_KEYS = ("case_id", "user_id", "event_id", "application_status", "processed_versions")


def sync_dataset(client, cases: list[dict]):
    """LangSmith 데이터셋을 행동 사례와 맞춘다. 없는 사례는 더하고, 바뀐 사례는 고친다(지우지 않는다)."""
    if client.has_dataset(dataset_name=DATASET):
        dataset = client.read_dataset(dataset_name=DATASET)
    else:
        dataset = client.create_dataset(DATASET, description="Stable Signal 행동 사례 (data/eval/action_cases.jsonl). 합성 데이터")
    have = {(ex.inputs or {}).get("case_id"): ex for ex in client.list_examples(dataset_id=dataset.id)}
    added = changed = 0
    for case in cases:
        inputs = {key: case[key] for key in INPUT_KEYS}
        outputs = {"action": case["expected_action"], "rule": case["expected_rule"]}
        example = have.get(case["case_id"])
        if example is None:
            client.create_example(inputs=inputs, outputs=outputs, dataset_id=dataset.id)
            added += 1
        elif example.inputs != inputs or example.outputs != outputs:
            client.update_example(example.id, inputs=inputs, outputs=outputs)
            changed += 1
    return dataset, added, changed


def action_match(run, example) -> dict:
    """행동 일치: 정답과 행동·규칙 번호가 모두 같으면 1"""
    got, want = run.outputs or {}, example.outputs or {}
    return {"key": "action_match", "score": int((got.get("action"), got.get("rule")) == (want["action"], want["rule"]))}


def token_count(run, example) -> dict:
    return {"key": "tokens", "score": (run.outputs or {}).get("tokens", 0)}


def run_variant(name: str, use_model: bool, repetitions: int, client) -> dict:
    from langsmith import evaluate

    from app.config import Settings
    from app.service import Service
    from evals.scenarios import prepare
    from app import data

    folder = tempfile.mkdtemp(prefix="judgment-")
    settings = Settings(database_url=f"sqlite:///{Path(folder, 'judgment.db').as_posix()}",
                        **({} if use_model else {"model": "", "model_light": ""}))
    service = Service(settings)

    def target(inputs: dict) -> dict:
        job_id = data.events()[inputs["event_id"]]["job_id"]
        session = prepare(service, inputs["user_id"], job_id, inputs["application_status"], inputs["processed_versions"])
        run = service.execute(service.start(session, inputs["user_id"], inputs["event_id"])["id"])
        result = run["result"] or {}
        decision = result.get("decision") or {}
        return {
            "action": decision.get("action"), "rule": decision.get("rule"), "reason_code": decision.get("reason_code"),
            "status": run["status"], "run_id": run["id"], "tokens": (result.get("usage") or {}).get("total_tokens", 0),
        }

    try:
        with variant(name):
            results = evaluate(
                target, data=DATASET, evaluators=[action_match, token_count], client=client,
                experiment_prefix=f"judgment-{'base' if name == '기본' else 'improved'}",
                description=f"판단·효율 측정 {name} ({'모델 사용' if use_model else '모델 없음'})",
                metadata={"variant": name, "model": settings.model or "none"},
                max_concurrency=1, num_repetitions=repetitions,
            )
            rows = list(results)
    finally:
        service.close()

    cases = []
    for row in rows:
        run, example = row["run"], row["example"]
        scores = {r.key: r.score for r in row["evaluation_results"]["results"]}
        cases.append({
            "case_id": example.inputs["case_id"], "want": f"{example.outputs['action']} {example.outputs['rule']}",
            "got": f"{run.outputs.get('action')} {run.outputs.get('rule')}" if run.outputs else "실패",
            "reason_code": (run.outputs or {}).get("reason_code"), "match": scores.get("action_match", 0),
            "tokens": scores.get("tokens", 0), "seconds": (run.end_time - run.start_time).total_seconds(),
            "run_id": (run.outputs or {}).get("run_id"),
        })
    return {"experiment": results.experiment_name, "cases": cases}


def summarize(result: dict, total: int, repetitions: int) -> dict:
    cases = result["cases"]
    firsts = {}
    for case in cases:  # 사례별 첫 실행으로 일치율을 센다. 반복 실행끼리 판단이 다르면 따로 적는다
        firsts.setdefault(case["case_id"], case)
    flips = sorted({c["case_id"] for c in cases if c["match"] != firsts[c["case_id"]]["match"]})
    matched = sum(c["match"] for c in firsts.values())
    return {
        "match": f"{matched}/{total} = {matched / total:.2f}", "matched": matched,
        "latency": statistics.median(c["seconds"] for c in cases),
        "tokens": sum(c["tokens"] for c in cases) / len(cases),
        "wrong": sorted(cid for cid, c in firsts.items() if not c["match"]), "flips": flips,
        "runs": len(cases), "experiment": result["experiment"],
    }


def write_report(summary: dict, detail: dict, total: int, repetitions: int, use_model: bool, model: str) -> str:
    base, improved = summary["기본"], summary["개선"]
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    lines = [
        "# 판단·효율 측정 (행동 사례, 기본 vs 개선)", "",
        f"- 실행: {now}, {'모델 `' + model + '`' if use_model else '모델 없음(결과물은 임시 초안, 비용 0)'}, "
        f"사례 {total}개 × {repetitions}번, `python -m evals.judgment{' --model' if use_model else ''}"
        f"{' --repetitions ' + str(repetitions) if repetitions != 1 else ''}`",
        f"- LangSmith 실험: 기본 `{base['experiment']}`, 개선 `{improved['experiment']}` (데이터셋 `{DATASET}`)",
        "- 기본: 12/16 첫 판단 그래프(PR #18 이전). 다시 찾을 때 흔한 낱말만 빼고, 검색에 걸린 문단은 모두 근거로 본다.",
        "- 개선: 지금 main. 다시 찾을수록 다른 표현을 더하고, 다른 팀이 한 일·앞으로 할 일은 근거에서 뺀다(PR #18).",
        "- 판단 규칙과 데이터는 두 방식이 같다. 바뀌는 것은 근거 검색 단계뿐이다.", "",
        "| 항목 | 기본 | 개선 | 분모 | 실행 횟수 |", "| --- | --- | --- | --- | --- |",
        f"| 행동 일치율 (행동·규칙 번호가 정답과 같음) | {base['match']} | {improved['match']} | 사례 {total}개 | 사례마다 {repetitions}번 |",
        f"| 응답 시간 중앙값 (LangSmith Latency) | {base['latency']:.2f}초 | {improved['latency']:.2f}초 | 실행 {base['runs']}건 | 사례마다 {repetitions}번 |",
        f"| 토큰 사용량 (사례당) | {base['tokens']:,.0f} | {improved['tokens']:,.0f} | 실행 {base['runs']}건 | 사례마다 {repetitions}번 |",
        "",
        "## 사례별 결과", "", "| 사례 | 정답 | 기본 | 개선 |", "| --- | --- | --- | --- |",
    ]
    firsts = {name: {} for name in VARIANTS}
    for name in VARIANTS:
        for case in detail[name]["cases"]:
            firsts[name].setdefault(case["case_id"], case)
    for cid in sorted(firsts["개선"]):
        b, i = firsts["기본"][cid], firsts["개선"][cid]
        mark = lambda c: f"{c['got']} {c['reason_code'] or ''} {'✅' if c['match'] else '❌'}".strip()
        lines.append(f"| {cid} | {i['want']} | {mark(b)} | {mark(i)} |")
    lines += ["", "## 읽는 법", "",
              f"- 기본에서 틀린 사례: {', '.join(base['wrong']) or '없음'}. 개선에서 틀린 사례: {', '.join(improved['wrong']) or '없음'}.",
              "- 반복 실행끼리 판단이 달라진 사례: " + (", ".join(sorted(set(base["flips"] + improved["flips"]))) or "없음 (판단은 규칙이라 매번 같다)") + ".",
              "- 응답 시간은 이 컴퓨터에서 잰 값이라 서버(Render)와 다르다. 두 방식의 차이만 본다.",
              "- 모델 없이 돌리면 결과물이 임시 초안이라 토큰이 0이다. 모델로 돌리면 ACTION 사례만 토큰이 든다(SILENT·HOLD는 0).",
              "- 개선되지 않은 항목도 그대로 적는다(노션 규칙)."]
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="판단·효율 측정 (기본 vs 개선)")
    parser.add_argument("--model", action="store_true", help="backend/.env의 MODEL로 결과물까지 작성(비용 발생)")
    parser.add_argument("--repetitions", type=int, default=1)
    args = parser.parse_args(argv)

    from langsmith import Client

    from app.config import Settings

    model = Settings().model
    if args.model and not model:
        print("MODEL이 비어 있습니다. backend/.env에 MODEL을 넣으세요.")
        return 1
    client = Client()
    if not client.api_key:
        print("LANGSMITH_API_KEY가 없습니다. 이 측정은 LangSmith 실험으로 남기므로 키가 필요합니다.\n"
              "키 없이 같은 행동 사례를 모두 확인하려면: python -m pytest tests/test_action_cases.py")
        return 1
    cases = load_cases()
    _, added, changed = sync_dataset(client, cases)
    print(f"데이터셋 {DATASET}: 사례 {len(cases)}개 (이번에 더한 것 {added}개, 고친 것 {changed}개)")
    detail = {name: run_variant(name, args.model, args.repetitions, client) for name in VARIANTS}
    summary = {name: summarize(detail[name], len(cases), args.repetitions) for name in VARIANTS}
    print(write_report(summary, detail, len(cases), args.repetitions, args.model, model))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
