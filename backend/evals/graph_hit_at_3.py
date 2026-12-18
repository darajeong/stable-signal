"""그래프가 실제로 쓰는 경력 검색기(steps/search.py의 retriever)로 경력 질문 20개 Hit@3을 잰다.

evals/hit_at_3.py(다라)는 검색기 8가지를 평가 스크립트 안에서 비교한다. 이 파일은 서버 설정 그대로 잰다.
실행: backend 폴더에서
    python -m evals.graph_hit_at_3                                  # 기본(키워드)
    SEARCH_METHOD=hybrid python -m evals.graph_hit_at_3              # 키워드 후보 + 벡터 순위(OPENAI_API_KEY 필요)
    SEARCH_METHOD=hybrid SEARCH_EXPAND=1 python -m evals.graph_hit_at_3   # + 이력서 줄 → 프로젝트 상세 문단 보강
"""
import json
import os
import sys

from app import data
from app.steps.search import retriever


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    lines = (data.DATA / "eval" / "retrieval_questions.jsonl").read_text(encoding="utf-8").splitlines()
    questions = [json.loads(line) for line in lines]
    hits = 0
    for question in questions:
        found = [doc.metadata["ref"] for doc in retriever(question["user_id"]).invoke(question["query"])][:3]
        hit = any(gold["ref"] in found for gold in question["gold"])
        hits += hit
        print(f"{'O' if hit else 'X'} {question['question_id']} {question['query']} -> {', '.join(found) or '없음'}")
    setting = f"SEARCH_METHOD={os.environ.get('SEARCH_METHOD') or 'keyword'}, SEARCH_EXPAND={os.environ.get('SEARCH_EXPAND') or '0'}"
    print(f"\n[{setting}] Hit@3: {hits}/{len(questions)} = {hits / len(questions):.2f}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
