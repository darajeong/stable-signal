"""다라 · 검색 비교 Hit@3 (노션 12/18 ② '다라 — 검색 비교 (Hit@3)').

같은 검색 질문을 두 검색기에 똑같이 넣고, 정답 문단이 상위 3개에 들어갔는지 센다.
  기본: 12/16 '기본 실험'. 필터는 user_id만 건다(본인 경력 + 공개 공고·공시를 모두 섞어 찾는다).
  개선: search_evidence에 doc_types·version 필터를 실제로 건다.
        경력 질문이면 경력 조각만, 공고 질문이면 그 공고·버전 조각만 찾는다.
검색 방법(키워드 BM25 / 벡터)과 데이터는 두 방식이 같다. 바뀌는 것은 필터뿐이다.

  Hit@3 = 정답 문단이 상위 3개에 들어간 질문 수 ÷ 정답 문단이 있는 질문 수 (분모도 적는다)

질문
  data/eval/retrieval_questions.jsonl  경력 질문 20개 (U1·U2·U4)
  data/eval/posting_questions.jsonl    공고 버전 질문 7개 (같은 문장이 여러 버전에 있는 JOB-001 v1~v5 등)

실행: backend 폴더에서
    python -m evals.hit_at_3                   # 이 컴퓨터에서만 비교 (비용 0)
    python -m evals.hit_at_3 --langsmith       # LangSmith evaluate()로 기본·개선 두 실험을 남긴다 (LANGSMITH_API_KEY 필요)
    python -m evals.hit_at_3 --method vector   # 벡터 검색으로 (OpenAI 임베딩, OPENAI_API_KEY 필요, 비용 조금)
결과 표는 data/eval/hit_at_3.md에 남긴다. 비공개 Trace 링크는 적지 않고 실험 이름만 적는다.
"""
import argparse
import json
import sys
from datetime import datetime

from app import data
from app.search import DOC_TYPES, search_evidence

CAREER = data.DATA / "eval" / "retrieval_questions.jsonl"
POSTING = data.DATA / "eval" / "posting_questions.jsonl"
REPORT = data.DATA / "eval" / "hit_at_3.md"
DATASET = "stable-signal-retrieval"
VARIANTS = ("기본", "개선")


def load_questions() -> list[dict]:
    questions = []
    for path, kind in ((CAREER, "career"), (POSTING, "posting")):
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                questions.append(json.loads(line) | {"kind": kind})
    return questions


def search(question: dict, variant: str, method: str) -> list[str]:
    """한 질문을 기본/개선 검색기로 찾아 상위 3개 ref를 돌려준다."""
    if variant == "기본":
        rows = search_evidence(question["user_id"], question["query"], list(DOC_TYPES), k=3, method=method)
    else:
        rows = search_evidence(question["user_id"], question["query"], [question["kind"]],
                               job_id=question.get("job_id"), version=question.get("version"), k=3, method=method)
    return [row["ref"] for row in rows]


def is_hit(found: list[str], gold: list[dict]) -> bool:
    return any(g["ref"] in found[:3] for g in gold)


def is_mixed(found: list[str], question: dict) -> bool:
    """상위 3개에 질문과 다른 자료가 섞였나: 경력 질문에 공고·공시, 공고 질문에 다른 공고·버전 조각."""
    if question["kind"] == "career":
        want = f"{question['user_id']}/"
    else:
        want = f"{question['job_id']}/v{question['version']}#"
    return any(not ref.startswith(want) for ref in found[:3])


def run_local(questions: list[dict], method: str) -> dict:
    results = {}
    for variant in VARIANTS:
        rows = []
        for question in questions:
            found = search(question, variant, method)
            rows.append({"question_id": question["question_id"], "kind": question["kind"], "found": found,
                         "hit": is_hit(found, question["gold"]), "mixed": is_mixed(found, question)})
        results[variant] = {"experiment": None, "rows": rows}
    return results


# ---------- LangSmith ----------

INPUT_KEYS = ("question_id", "kind", "user_id", "query", "job_id", "version")


def sync_dataset(client, questions: list[dict]):
    """LangSmith 데이터셋을 질문 파일과 맞춘다. 없는 질문은 더하고, 바뀐 질문은 고친다(지우지 않는다)."""
    if client.has_dataset(dataset_name=DATASET):
        dataset = client.read_dataset(dataset_name=DATASET)
    else:
        dataset = client.create_dataset(DATASET, description="Stable Signal 검색 질문 (data/eval/retrieval_questions.jsonl + posting_questions.jsonl). 합성 데이터")
    have = {(ex.inputs or {}).get("question_id"): ex for ex in client.list_examples(dataset_id=dataset.id)}
    added = changed = 0
    for question in questions:
        inputs = {key: question.get(key) for key in INPUT_KEYS}
        outputs = {"gold": [g["ref"] for g in question["gold"]]}
        example = have.get(question["question_id"])
        if example is None:
            client.create_example(inputs=inputs, outputs=outputs, dataset_id=dataset.id)
            added += 1
        elif example.inputs != inputs or example.outputs != outputs:
            client.update_example(example.id, inputs=inputs, outputs=outputs)
            changed += 1
    return added, changed


def hit_at_3(run, example) -> dict:
    """정답 문단 중 하나라도 상위 3개에 있으면 1"""
    found = (run.outputs or {}).get("found", [])
    return {"key": "hit_at_3", "score": int(any(ref in found[:3] for ref in example.outputs["gold"]))}


def run_langsmith(questions: list[dict], method: str) -> dict:
    from langsmith import Client, evaluate

    client = Client()
    added, changed = sync_dataset(client, questions)
    print(f"데이터셋 {DATASET}: 질문 {len(questions)}개 (이번에 더한 것 {added}개, 고친 것 {changed}개)")
    results = {}
    for variant in VARIANTS:
        def target(inputs: dict, variant=variant) -> dict:
            return {"found": search(inputs, variant, method)}

        experiment = evaluate(
            target, data=DATASET, evaluators=[hit_at_3], client=client,
            experiment_prefix=f"hit3-{'base' if variant == '기본' else 'improved'}-{method}",
            description=f"검색 비교 Hit@3 {variant} ({method})",
            metadata={"variant": variant, "method": method}, max_concurrency=1,
        )
        rows = []
        for row in experiment:
            inputs = row["example"].inputs
            score = {r.key: r.score for r in row["evaluation_results"]["results"]}.get("hit_at_3", 0)
            found = (row["run"].outputs or {}).get("found", [])
            rows.append({"question_id": inputs["question_id"], "kind": inputs["kind"], "found": found,
                         "hit": bool(score), "mixed": is_mixed(found, inputs)})
        results[variant] = {"experiment": experiment.experiment_name, "rows": sorted(rows, key=lambda r: r["question_id"])}
    return results


# ---------- 결과 표 ----------

def score(rows: list[dict], kind: str | None = None, key: str = "hit") -> str:
    picked = [r for r in rows if kind is None or r["kind"] == kind]
    hits = sum(r[key] for r in picked)
    return f"{hits}/{len(picked)} = {hits / len(picked):.2f}" if picked else "-"


def write_report(results: dict, questions: list[dict], method: str, langsmith: bool) -> str:
    base, improved = results["기본"]["rows"], results["개선"]["rows"]
    counts = {kind: sum(q["kind"] == kind for q in questions) for kind in ("career", "posting")}
    command = "python -m evals.hit_at_3" + (" --langsmith" if langsmith else "") + (f" --method {method}" if method != "keyword" else "")
    lines = [
        "# 검색 비교 Hit@3 (기본 vs 개선)", "",
        f"- 실행: {datetime.now().strftime('%Y-%m-%d %H:%M')}, 검색 방법 `{method}`, 질문 {len(questions)}개 × 1번, `{command}`",
    ]
    if langsmith:
        lines.append(f"- LangSmith 실험: 기본 `{results['기본']['experiment']}`, 개선 `{results['개선']['experiment']}` (데이터셋 `{DATASET}`)")
    lines += [
        "- 기본: 12/16 기본 실험. 필터는 user_id만 건다(본인 경력 + 공개 공고·공시를 모두 섞어 찾는다).",
        "- 개선: `search_evidence`에 doc_types·version 필터를 건다. 경력 질문은 경력 조각만, 공고 질문은 그 공고·버전 조각만.",
        "- 검색 방법과 데이터는 두 방식이 같다. 바뀌는 것은 필터뿐이다.",
        "- Hit@3 = 정답 문단이 상위 3개에 들어간 질문 수 ÷ 정답 문단이 있는 질문 수.",
        "- 섞임 = 상위 3개에 질문과 다른 자료(경력 질문에 공고·공시, 공고 질문에 다른 공고·버전)가 하나라도 있는 질문 수 ÷ 전체 질문 수.", "",
        "| 항목 | 기본 | 개선 | 분모 | 실행 횟수 |", "| --- | --- | --- | --- | --- |",
        f"| Hit@3 전체 | {score(base)} | {score(improved)} | 질문 {len(questions)}개 | 질문마다 1번 |",
        f"| Hit@3 경력 질문 | {score(base, 'career')} | {score(improved, 'career')} | 질문 {counts['career']}개 | 질문마다 1번 |",
        f"| Hit@3 공고 버전 질문 | {score(base, 'posting')} | {score(improved, 'posting')} | 질문 {counts['posting']}개 | 질문마다 1번 |",
        f"| 섞임 (상위 3개에 다른 종류·버전 조각, 낮을수록 좋음) | {score(base, key='mixed')} | {score(improved, key='mixed')} | 질문 {len(questions)}개 | 질문마다 1번 |",
        "", "## 질문별 결과", "", "| 질문 | 검색어 | 정답 | 기본 상위 3개 | 개선 상위 3개 |", "| --- | --- | --- | --- | --- |",
    ]
    by_id = {q["question_id"]: q for q in questions}
    mark = lambda row: f"{'✅' if row['hit'] else '❌'} {', '.join(row['found']) or '없음'}"
    improved_by_id = {r["question_id"]: r for r in improved}
    for row in base:
        q = by_id[row["question_id"]]
        where = f" ({q['job_id']} v{q['version']})" if q.get("job_id") else ""
        lines.append(f"| {q['question_id']} | {q['query']}{where} | {', '.join(g['ref'] for g in q['gold'])} | {mark(row)} | {mark(improved_by_id[q['question_id']])} |")
    lost = [r["question_id"] for r in improved if not r["hit"] and next(b for b in base if b["question_id"] == r["question_id"])["hit"]]
    lines += ["", "## 읽는 법", "",
              "- 기본에서는 경력 질문에도 공고·공시 조각이 섞여 들어와 상위 3개를 차지한다. 개선은 경력 조각끼리만 겨룬다.",
              "- 공고 버전 질문은 기본도 Hit@3은 맞힌다(같은 문장이 여러 버전에 있어 정답 버전도 3개 안에 든다). 대신 다른 버전 조각이 함께 섞여, 결과물이 v2 공고를 말하면서 v1·v3 문장을 인용할 수 있다. 개선은 질문한 버전만 찾아 섞임이 0이다.",
              "- 경력 질문에서 개선도 못 찾은 것은 필터가 아니라 검색어와 경력 문장의 낱말이 달라서다(키워드 검색의 한계, 벡터 실험 참고).",
              f"- 개선에서 오히려 놓친 질문: {', '.join(lost) or '없음'}.",
              "- 개선되지 않은 항목도 그대로 적는다(노션 규칙)."]
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="검색 비교 Hit@3 (기본 vs 개선)")
    parser.add_argument("--method", default="keyword", choices=("keyword", "vector"))
    parser.add_argument("--langsmith", action="store_true", help="LangSmith evaluate()로 두 실험을 남긴다")
    args = parser.parse_args(argv)

    from app.config import Settings  # noqa: F401  backend/.env를 os.environ에 올린다 (LANGSMITH_*, OPENAI_API_KEY)

    questions = load_questions()
    results = run_langsmith(questions, args.method) if args.langsmith else run_local(questions, args.method)
    print(write_report(results, questions, args.method, args.langsmith))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
