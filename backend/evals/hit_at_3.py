"""다라 · 검색 비교 Hit@3 (노션 12/18 ② '다라 — 검색 비교 (Hit@3)').

같은 검색 질문을 다섯 검색기에 똑같이 넣고, 정답 문단이 상위 3개에 들어갔는지 센다.
  키워드         : 12/16 기본 실험. BM25 키워드 점수, 필터는 user_id만(본인 경력 + 공개 공고·공시를 섞어 찾는다)
  키워드+필터    : search_evidence에 doc_types·version 필터를 건다(경력 질문은 경력만, 공고 질문은 그 공고·버전만)
  벡터           : text-embedding-3-small 임베딩 + 코사인 유사도(InMemoryVectorStore), 필터는 user_id만
  벡터+필터      : 벡터 + doc_types·version 필터
  하이브리드+필터: 키워드와 벡터 순위를 RRF(1/(60+순위) 합)로 합친다. 낱말이 같으면 키워드가, 뜻만 같으면 벡터가 찾는다
  …+제목         : 조각 앞에 문서 제목을 붙여 검색한다(contextual chunk header). 문단만으로는 무슨 프로젝트인지 빠지기 때문

  Hit@3 = 정답 문단이 상위 3개에 들어간 질문 수 ÷ 정답 문단이 있는 질문 수 (분모도 적는다)
  섞임  = 상위 3개에 질문과 다른 자료(경력 질문에 공고·공시, 공고 질문에 다른 공고·버전)가 섞인 질문 수 ÷ 전체 질문 수

질문
  data/eval/retrieval_questions.jsonl  경력 질문 20개 (U1·U2·U4). 정답 문장과 낱말이 다르게 만든 질문이 많다
  data/eval/posting_questions.jsonl    공고 버전 질문 7개 (같은 문장이 여러 버전에 있는 JOB-001 v1~v5 등)

실행: backend 폴더에서 (벡터는 OPENAI_API_KEY 필요, 청크 약 190개 + 질문 27개 임베딩이라 비용은 1원 미만)
    python -m evals.hit_at_3                 # 이 컴퓨터에서만 비교
    python -m evals.hit_at_3 --langsmith     # LangSmith evaluate()로 검색기마다 실험을 남긴다 (LANGSMITH_API_KEY 필요)
    python -m evals.hit_at_3 --keyword-only  # 키워드 두 개만 (키 없이, 비용 0)
결과 표는 data/eval/hit_at_3.md에 남긴다. 비공개 Trace 링크는 적지 않고 실험 이름만 적는다.
"""
import argparse
import json
import os
import sys
from datetime import datetime
from functools import cache

from app import data
from app.search import DOC_TYPES, search_evidence

CAREER = data.DATA / "eval" / "retrieval_questions.jsonl"
POSTING = data.DATA / "eval" / "posting_questions.jsonl"
REPORT = data.DATA / "eval" / "hit_at_3.md"
DATASET = "stable-signal-retrieval"
# 이름 → (검색 방법, 필터를 거는지, 조각 앞에 문서 제목을 붙이는지)
VARIANTS = {
    "키워드": ("keyword", False, False),
    "키워드+필터": ("keyword", True, False),
    "벡터": ("vector", False, False),
    "벡터+필터": ("vector", True, False),
    "하이브리드+필터": ("hybrid", True, False),
    "키워드+필터+제목": ("keyword", True, True),
    "벡터+필터+제목": ("vector", True, True),
    "하이브리드+필터+제목": ("hybrid", True, True),
}
SLUG = {"키워드": "keyword", "키워드+필터": "keyword-filter", "벡터": "vector", "벡터+필터": "vector-filter",
        "하이브리드+필터": "hybrid-filter", "키워드+필터+제목": "keyword-filter-title",
        "벡터+필터+제목": "vector-filter-title", "하이브리드+필터+제목": "hybrid-filter-title"}
RRF_K = 60  # RRF 상수. 흔히 쓰는 값


def load_questions() -> list[dict]:
    questions = []
    for path, kind in ((CAREER, "career"), (POSTING, "posting")):
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                questions.append(json.loads(line) | {"kind": kind})
    return questions


def _search(question: dict, method: str, filtered: bool, k: int) -> list[str]:
    if filtered:
        rows = search_evidence(question["user_id"], question["query"], [question["kind"]],
                               job_id=question.get("job_id"), version=question.get("version"), k=k, method=method)
    else:
        rows = search_evidence(question["user_id"], question["query"], list(DOC_TYPES), k=k, method=method)
    return [row["ref"] for row in rows]


# ---------- 제목 붙인 조각 (contextual chunk header) ----------
# 지금 조각은 문단 하나뿐이라 "Looker Studio로 … 한 화면에 모았다"처럼 무슨 프로젝트인지가 빠진다.
# 실험에서만 조각 앞에 문서 제목("매출 현황 화면 제작")을 붙여 검색한다. 서버 색인(index_careers·search.py)은 그대로 둔다.

@cache
def headed_docs() -> tuple:
    from langchain_core.documents import Document

    from app import index_careers, index_postings

    return tuple(Document(f"{doc.metadata.get('title', '')}\n{doc.page_content}", id=doc.id, metadata=doc.metadata)
                 for doc in index_careers.build() + index_postings.build())


@cache
def headed_vector():
    from app.vector_search import VectorSearch

    return VectorSearch(docs=list(headed_docs()))


def _headed_keyword(question: dict, k: int) -> list[str]:
    from app import index_careers
    from app.search import _rank

    mine = index_careers.user_filter(question["user_id"])
    rows = []
    for doc in headed_docs():
        meta = doc.metadata
        if not mine(doc) or meta.get("doc_type") != question["kind"]:
            continue
        if meta["doc_type"] == "posting" and (meta.get("job_id"), meta.get("version")) != (question.get("job_id"), question.get("version")):
            continue
        rows.append({"ref": doc.id, "title": meta.get("title", ""), "text": doc.page_content})
    return [row["ref"] for row in _rank(rows, question["query"], k)]


def _search_headed(question: dict, method: str, k: int) -> list[str]:
    if method == "keyword":
        return _headed_keyword(question, k)
    rows = headed_vector().search(question["user_id"], question["query"], [question["kind"]],
                                  question.get("job_id"), question.get("version"), k)
    return [row["ref"] for row in rows]


def search(question: dict, variant: str) -> list[str]:
    """한 질문을 고른 검색기로 찾아 상위 3개 ref를 돌려준다."""
    method, filtered, headed = VARIANTS[variant]
    one = (lambda m, k: _search_headed(question, m, k)) if headed else (lambda m, k: _search(question, m, filtered, k))
    if method != "hybrid":
        return one(method, 3)
    fused: dict[str, float] = {}
    for part in ("keyword", "vector"):  # 각자 20개까지 찾아 순위만 합친다(점수 잣대가 달라도 된다)
        for rank, ref in enumerate(one(part, 20), 1):
            fused[ref] = fused.get(ref, 0.0) + 1 / (RRF_K + rank)
    return sorted(fused, key=lambda ref: -fused[ref])[:3]


def is_hit(found: list[str], gold: list[dict]) -> bool:
    return any(g["ref"] in found[:3] for g in gold)


def is_near(found: list[str], gold: list[dict]) -> bool:
    """정답 문단은 못 찾았지만 같은 문서(같은 프로젝트·같은 공고 버전)의 다른 문단은 상위 3개에 있다."""
    docs = {g["ref"].split("#")[0] for g in gold}
    return not is_hit(found, gold) and any(ref.split("#")[0] in docs for ref in found[:3])


def is_mixed(found: list[str], question: dict) -> bool:
    """상위 3개에 질문과 다른 자료가 섞였나: 경력 질문에 공고·공시, 공고 질문에 다른 공고·버전 조각."""
    if question["kind"] == "career":
        want = f"{question['user_id']}/"
    else:
        want = f"{question['job_id']}/v{question['version']}#"
    return any(not ref.startswith(want) for ref in found[:3])


def run_local(questions: list[dict], variants: list[str]) -> dict:
    results = {}
    for variant in variants:
        rows = []
        for question in questions:
            found = search(question, variant)
            rows.append({"question_id": question["question_id"], "kind": question["kind"], "found": found,
                         "hit": is_hit(found, question["gold"]), "near": is_near(found, question["gold"]),
                         "mixed": is_mixed(found, question)})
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


def run_langsmith(questions: list[dict], variants: list[str]) -> dict:
    from langsmith import Client, evaluate

    client = Client()
    added, changed = sync_dataset(client, questions)
    print(f"데이터셋 {DATASET}: 질문 {len(questions)}개 (이번에 더한 것 {added}개, 고친 것 {changed}개)")
    results = {}
    for variant in variants:
        def target(inputs: dict, variant=variant) -> dict:
            return {"found": search(inputs, variant)}

        method, filtered, headed = VARIANTS[variant]
        experiment = evaluate(
            target, data=DATASET, evaluators=[hit_at_3], client=client,
            experiment_prefix=f"hit3-{SLUG[variant]}", description=f"검색 비교 Hit@3 {variant}",
            metadata={"variant": variant, "method": method, "filtered": filtered, "title_header": headed,
                      "embedding": os.environ.get("OPENAI_EMBEDDING_MODEL") or "text-embedding-3-small"},
            max_concurrency=1,
        )
        rows = []
        for row in experiment:
            inputs = row["example"].inputs
            score = {r.key: r.score for r in row["evaluation_results"]["results"]}.get("hit_at_3", 0)
            found = (row["run"].outputs or {}).get("found", [])
            gold = [{"ref": ref} for ref in row["example"].outputs["gold"]]
            rows.append({"question_id": inputs["question_id"], "kind": inputs["kind"], "found": found,
                         "hit": bool(score), "near": is_near(found, gold), "mixed": is_mixed(found, inputs)})
        results[variant] = {"experiment": experiment.experiment_name, "rows": sorted(rows, key=lambda r: r["question_id"])}
    return results


# ---------- 결과 표 ----------

def score(rows: list[dict], kind: str | None = None, key: str = "hit") -> str:
    picked = [r for r in rows if kind is None or r["kind"] == kind]
    hits = sum(r[key] for r in picked)
    return f"{hits}/{len(picked)} = {hits / len(picked):.2f}" if picked else "-"


def write_report(results: dict, questions: list[dict], langsmith: bool, command: str) -> str:
    names = list(results)
    counts = {kind: sum(q["kind"] == kind for q in questions) for kind in ("career", "posting")}
    row = lambda label, kind, key, denom: "| " + label + " | " + " | ".join(score(results[n]["rows"], kind, key) for n in names) + f" | {denom} |"
    lines = ["# 검색 비교 Hit@3 (키워드 · 벡터 · 하이브리드)", "",
             f"- 실행: {datetime.now().strftime('%Y-%m-%d %H:%M')}, 질문 {len(questions)}개 × 검색기마다 1번, `{command}`",
             f"- 임베딩: `{os.environ.get('OPENAI_EMBEDDING_MODEL') or 'text-embedding-3-small'}` + 코사인 유사도, 저장소는 InMemoryVectorStore(서버 메모리). 청크는 문단 1개 = 조각 1개"]
    if langsmith:
        lines.append("- LangSmith 실험 (데이터셋 `" + DATASET + "`): " + ", ".join(f"{n} `{results[n]['experiment']}`" for n in names))
    lines += ["- 키워드: BM25. 필터는 user_id만(본인 경력 + 공개 공고·공시 섞어 찾음). 12/16 기본 실험",
              "- +필터: `search_evidence`에 doc_types·version 필터(경력 질문은 경력만, 공고 질문은 그 공고·버전만)",
              "- 하이브리드: 키워드와 벡터가 각자 20개씩 찾은 순위를 RRF(1/(60+순위) 합)로 합친다",
              "- +제목: 조각 앞에 문서 제목(예: '매출 현황 화면 제작')을 붙여 검색한다(contextual chunk header). 이 실험에서만 붙이고 서버 색인은 그대로",
              "- Hit@3 = 정답 문단이 상위 3개에 들어간 질문 수 ÷ 정답 문단이 있는 질문 수. 섞임 = 상위 3개에 질문과 다른 자료가 섞인 질문 수 ÷ 전체", "",
              "| 항목 | " + " | ".join(names) + " | 분모 |", "| --- | " + " | ".join("---" for _ in names) + " | --- |",
              row("Hit@3 전체", None, "hit", f"질문 {len(questions)}개"),
              row("Hit@3 경력 질문", "career", "hit", f"질문 {counts['career']}개"),
              row("Hit@3 공고 버전 질문", "posting", "hit", f"질문 {counts['posting']}개"),
              row("섞임 (낮을수록 좋음)", None, "mixed", f"질문 {len(questions)}개"),
              row("(참고) 못 찾았지만 같은 문서의 다른 문단은 찾음", None, "near", f"질문 {len(questions)}개"),
              "", "## 질문별 결과 (✅ 정답이 상위 3개 안)", "",
              "| 질문 | 검색어 | 정답 | " + " | ".join(names) + " |", "| --- | --- | --- | " + " | ".join("---" for _ in names) + " |"]
    by_name = {n: {r["question_id"]: r for r in results[n]["rows"]} for n in names}
    for q in questions:
        where = f" ({q['job_id']} v{q['version']})" if q.get("job_id") else ""
        cells = [("✅" if by_name[n][q["question_id"]]["hit"] else "❌") + " " + ", ".join(by_name[n][q["question_id"]]["found"]) for n in names]
        lines.append(f"| {q['question_id']} | {q['query']}{where} | {', '.join(g['ref'] for g in q['gold'])} | " + " | ".join(cells) + " |")
    lines += ["", "## 읽는 법", "",
              "- 경력 질문은 일부러 정답 문장과 다른 낱말로 만들었다(예: '대시보드 구축 경험' ↔ 'Looker Studio로 … 한 화면에 모았다'). 키워드는 같은 글자가 있어야 찾으므로 여기서 약하다.",
              "- 필터가 없으면 경력 질문에도 공고·공시 조각이 섞여 상위 3개를 차지한다(섞임).",
              "- 공고 버전 질문은 같은 문장이 여러 버전에 있어 필터 없이도 Hit@3은 맞히지만, 다른 버전 조각이 함께 섞인다.",
              "- +제목: 조각이 문단 하나뿐이면 무슨 프로젝트인지가 빠진다. 제목을 붙이면 '자동화'·'대시보드' 같은 프로젝트 이름 낱말로도 찾는다. 대신 Q01처럼 제목 낱말 때문에 다른 문단이 올라와 놓치는 질문도 생긴다.",
              "- '(참고) 같은 문서의 다른 문단'은 맞는 프로젝트는 찾았지만 정답 문단 번호가 다른 경우다(예: 결과 문단 대신 배경 문단). Hit@3에는 넣지 않는다. 결과물은 문단 출처를 인용하므로 정답 문단이어야 근거가 된다.",
              "- 개선되지 않은 항목도 그대로 적는다(노션 규칙)."]
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="검색 비교 Hit@3 (키워드 · 벡터 · 하이브리드)")
    parser.add_argument("--langsmith", action="store_true", help="LangSmith evaluate()로 검색기마다 실험을 남긴다")
    parser.add_argument("--keyword-only", action="store_true", help="키워드 두 개만 (OpenAI 키 없이, 비용 0)")
    args = parser.parse_args(argv)

    from app.config import Settings  # noqa: F401  backend/.env를 os.environ에 올린다 (LANGSMITH_*, OPENAI_API_KEY)

    variants = ["키워드", "키워드+필터"] if args.keyword_only else list(VARIANTS)
    command = "python -m evals.hit_at_3" + (" --langsmith" if args.langsmith else "") + (" --keyword-only" if args.keyword_only else "")
    questions = load_questions()
    results = run_langsmith(questions, variants) if args.langsmith else run_local(questions, variants)
    print(write_report(results, questions, args.langsmith, command))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
