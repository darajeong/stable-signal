"""검색 질문 20개로 Hit@3을 잰다.

실행: backend 폴더에서 python -m evals.hit_at_3
TODO(B): 같은 질문을 LangSmith 데이터셋으로 올리고 기준 실험과 개선 실험을 비교한다.
"""
import json
import sys

from app import data
from app.steps.search import search_career


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    lines = (data.DATA / "eval" / "retrieval_questions.jsonl").read_text(encoding="utf-8").splitlines()
    questions = [json.loads(line) for line in lines]
    hits = 0
    for question in questions:
        found = [row["ref"] for row in search_career(question["user_id"], question["query"])[:3]]
        hit = any(gold["ref"] in found for gold in question["gold"])
        hits += hit
        print(f"{'O' if hit else 'X'} {question['question_id']} {question['query']} -> {', '.join(found) or '없음'}")
    print(f"\nHit@3: {hits}/{len(questions)} = {hits / len(questions):.2f}")


if __name__ == "__main__":
    main()
