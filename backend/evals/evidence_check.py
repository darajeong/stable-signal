"""근거 판정 시험: 있는 경험에는 맞는 근거가 붙고, 없는 경험에는 근거가 안 붙는지 본다(data/eval/evidence_rules.md).

그래프 검색 단계와 같은 순서로 찾는다: 원문 → 흔한 낱말 빼기 → 다른 표현 더하기(rewrite), 매번 supports로 거르고
근거가 생기면 멈춘다. 모델도 키도 쓰지 않는다.
실행: backend 폴더에서
    python -m evals.evidence_check                 # dev(규칙을 만들 때 보는 묶음)
    python -m evals.evidence_check --split confirm2 # 규칙을 정한 뒤 한 번만 재는 묶음(confirm은 1차에서 이미 봄)
    python -m evals.evidence_check --split indep    # 규칙·시험지를 안 본 다른 모델이 쓴 48문항(3차). 규칙을 고치는 데 쓰지 않는다
    python -m evals.evidence_check --split all --show
"""
import argparse
import json
import sys

from app import data
from app.contracts import MAX_RESEARCH
from app.steps.search import rewrite, search_career, supports


def evidence(user_id: str, requirement: str) -> list[dict]:
    """steps/search.py의 search와 같은 순서로 한 요건의 근거를 찾는다."""
    for attempt in range(MAX_RESEARCH + 1):
        query = rewrite(requirement, attempt)
        found = [row for row in search_career(user_id, query) if supports(query, row, requirement)]
        if found:
            return found
    return []


def questions(split: str) -> list[dict]:
    rows = [json.loads(line) for line in (data.DATA / "eval" / "evidence_questions.jsonl").read_text(encoding="utf-8").splitlines()]
    if split in ("dev", "all"):  # 있는 경험 dev = 기존 Hit@3 20문항
        for line in (data.DATA / "eval" / "retrieval_questions.jsonl").read_text(encoding="utf-8").splitlines():
            q = json.loads(line)
            rows.append({"id": q["question_id"], "split": "dev", "user_id": q["user_id"], "has": True,
                         "query": q["query"], "gold": [g["ref"] for g in q["gold"]]})
    return [row for row in rows if split == "all" or row["split"] == split]


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--split", choices=["dev", "confirm", "confirm2", "indep", "all"], default="dev")
    parser.add_argument("--show", action="store_true", help="틀린 문항과 붙은 근거를 보여 준다")
    args = parser.parse_args()
    for split in (["dev", "confirm", "confirm2", "indep"] if args.split == "all" else [args.split]):
        rows = questions(split)
        absent = [r for r in rows if not r["has"]]
        present = [r for r in rows if r["has"]]
        fake, empty, gold = [], [], 0
        for row in rows:
            found = evidence(row["user_id"], row["query"])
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
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
