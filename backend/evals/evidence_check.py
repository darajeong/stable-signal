"""근거 판정 시험: 있는 경험에는 맞는 근거가 붙고, 없는 경험에는 근거가 안 붙는지 본다(data/eval/evidence_rules.md).

그래프 검색 단계와 같은 순서로 찾는다: 원문 → 흔한 낱말 빼기 → 다른 표현 더하기(rewrite), 매번 supports로 거르고
근거가 생기면 멈춘다. 기본은 모델도 키도 쓰지 않는다.
--judge를 붙이면 그래프의 EVIDENCE_JUDGE=1처럼 규칙을 통과한 근거를 모델에게 한 번 더 묻는다(steps/verify.py, 유료).
실행: backend 폴더에서
    python -m evals.evidence_check                 # dev(규칙을 만들 때 보는 묶음)
    python -m evals.evidence_check --split confirm2 # 규칙을 정한 뒤 한 번만 재는 묶음(confirm은 1차에서 이미 봄)
    python -m evals.evidence_check --split indep    # 규칙·시험지를 안 본 다른 모델이 쓴 48문항(3차). 규칙을 고치는 데 쓰지 않는다
    python -m evals.evidence_check --split indep2 --judge  # 4차: AI 재확인. MODEL_LIGHT(없으면 MODEL)을 쓴다
    python -m evals.evidence_check --split all --show
"""
import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor

from app import data
from app.contracts import MAX_RESEARCH
from app.steps.search import rewrite, search_career, supports
from app.steps.verify import confirm, find

SPLITS = ["dev", "confirm", "confirm2", "indep", "indep2", "indep3"]


def evidence(user_id: str, requirement: str, judge=None, finder=None) -> list[dict]:
    """steps/search.py의 search와 같은 순서로 한 요건의 근거를 찾는다. judge가 있으면 AI 재확인,
    finder가 있으면 세 번 다 없을 때 AI 근거 찾기(전체 경력)까지 한다."""
    for attempt in range(MAX_RESEARCH + 1):
        query = rewrite(requirement, attempt)
        found = [row for row in search_career(user_id, query) if supports(query, row, requirement)]
        found = confirm(judge, requirement, found)
        if found:
            return found
    return find(finder, requirement, user_id)


def judge_model():
    """AI 재확인 모델과 토큰 기록. 그래프와 같이 MODEL_LIGHT가 있으면 그것을, 없으면 MODEL을 쓴다."""
    from langchain.chat_models import init_chat_model
    from langchain_core.callbacks import UsageMetadataCallbackHandler

    from app.config import Settings

    settings = Settings()
    name = settings.model_light or settings.model
    if not name:
        raise SystemExit("--judge에는 backend/.env의 MODEL_LIGHT 또는 MODEL이 필요합니다.")
    usage = UsageMetadataCallbackHandler()
    model = init_chat_model(name)
    model.callbacks = [usage]
    return name, model, usage


def questions(split: str) -> list[dict]:
    rows = [json.loads(line) for line in (data.DATA / "eval" / "evidence_questions.jsonl").read_text(encoding="utf-8").splitlines()]
    if split in ("dev", "all"):  # 있는 경험 dev = 기존 Hit@3 20문항
        for line in (data.DATA / "eval" / "retrieval_questions.jsonl").read_text(encoding="utf-8").splitlines():
            q = json.loads(line)
            rows.append({"id": q["question_id"], "split": "dev", "user_id": q["user_id"], "has": True,
                         "query": q["query"], "gold": [g["ref"] for g in q["gold"]]})
    # 재기 전에 뜻이 모호하다고 본 문항은 파일에 남기되 채점에서 뺀다(excluded에 이유)
    return [row for row in rows if (split == "all" or row["split"] == split) and not row.get("excluded")]


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--split", choices=[*SPLITS, "all"], default="dev")
    parser.add_argument("--show", action="store_true", help="틀린 문항과 붙은 근거를 보여 준다")
    parser.add_argument("--judge", action="store_true", help="AI 재확인까지 한다(steps/verify.py). 모델 비용이 든다")
    parser.add_argument("--fallback", action="store_true", help="규칙이 못 찾은 요건을 AI가 전체 경력에서 찾는다(EVIDENCE_FALLBACK). 모델 비용이 든다")
    args = parser.parse_args()
    name, model, usage = judge_model() if (args.judge or args.fallback) else (None, None, None)
    judge, finder = (model if args.judge else None), (model if args.fallback else None)
    for split in (SPLITS if args.split == "all" else [args.split]):
        rows = questions(split)
        absent = [r for r in rows if not r["has"]]
        present = [r for r in rows if r["has"]]
        fake, empty, gold = [], [], 0
        with ThreadPoolExecutor(max_workers=8) as pool:  # 재확인은 모델을 부르므로 문항을 나눠 동시에 묻는다
            results = list(pool.map(lambda r: evidence(r["user_id"], r["query"], judge, finder), rows))
        for row, found in zip(rows, results):
            refs = [f["ref"] for f in found]
            if not row["has"] and found:
                fake.append((row, refs))
            if row["has"] and not found:
                empty.append((row, refs))
            gold += row["has"] and bool(set(row["gold"]) & set(refs))
        print(f"[{split}] 없는 경험에 근거가 붙음 {len(fake)}/{len(absent)} | "
              f"있는 경험: 근거 없음(HOLD) {len(empty)}/{len(present)}, 정답 문단 포함 {gold}/{len(present)}")
        if args.show:
            for row, refs in fake:
                print(f"   가짜 근거 {row['id']} {row['user_id']} {row['query']} -> {', '.join(refs)}")
            for row, _ in empty:
                print(f"   근거 없음 {row['id']} {row['user_id']} {row['query']}")
    if usage is not None:
        from app.usage import cost

        by_model = {m: {"input": u.get("input_tokens", 0), "output": u.get("output_tokens", 0), "total": u.get("total_tokens", 0)}
                    for m, u in usage.usage_metadata.items()}
        total = sum(u["total"] for u in by_model.values())
        print(f"AI {'재확인' if judge else ''}{' + ' if judge and finder else ''}{'근거 찾기' if finder else ''} {name}: 토큰 {total:,}, 추정 비용 ${cost(by_model)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
