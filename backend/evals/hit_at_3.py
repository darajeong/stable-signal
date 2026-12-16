"""검색 질문 20개로 Hit@3을 잰다.

실행: backend 폴더에서
    python -m evals.hit_at_3                   # 키워드 검색 (지금 그래프가 쓰는 것)
    python -m evals.hit_at_3 --method vector   # 벡터 검색 (OpenAI 임베딩, OPENAI_API_KEY 필요)
TODO(B): 같은 질문을 LangSmith 데이터셋으로 올리고 기준 실험과 개선 실험을 비교한다.
"""
import argparse
import json
import sys

from app import data
from app.search import search_evidence


def main(argv: list[str] | None = None) -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--method", default="keyword", choices=("keyword", "vector"))
    method = parser.parse_args(argv).method

    lines = (data.DATA / "eval" / "retrieval_questions.jsonl").read_text(encoding="utf-8").splitlines()
    questions = [json.loads(line) for line in lines]
    hits = 0
    for question in questions:
        rows = search_evidence(question["user_id"], question["query"], ["career"], k=3, method=method)
        found = [row["ref"] for row in rows]
        hit = any(gold["ref"] in found for gold in question["gold"])
        hits += hit
        print(f"{'O' if hit else 'X'} {question['question_id']} {question['query']} -> {', '.join(found) or '없음'}")
    print(f"\n[{method}] Hit@3: {hits}/{len(questions)} = {hits / len(questions):.2f}")


if __name__ == "__main__":
    main()
