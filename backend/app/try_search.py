"""터미널 검색 시험 (노션 12/16 공동 '터미널 테스트').

backend 폴더에서:
    python -m app.try_search                                  # 기본 질문, 벡터 검색, U1
    python -m app.try_search "대시보드 구축 경험" --user U2
    python -m app.try_search "SQL 실무 경험" --method keyword

기본 질문은 JOB-001 v2의 필수 요건이다. 정답 문단(U1/P-03#2)이 3위 안에 나오면 TRY-SEARCH: PASS.
벡터 검색은 OPENAI_API_KEY가 필요하다(조각 85개 임베딩, 1센트 미만).
공고·공시 조각은 다라의 index_postings가 붙으면 같은 결과에 함께 나온다.
"""
import argparse
import sys

from .search import search_evidence

DEFAULT_QUERY = "필수 요건: SQL 실무 경험"
EXPECTED = "U1/P-03#2"


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="근거 검색을 터미널에서 시험한다")
    parser.add_argument("query", nargs="?", default=DEFAULT_QUERY)
    parser.add_argument("--user", default="U1")
    parser.add_argument("--method", default="vector", choices=("keyword", "vector"))
    parser.add_argument("--types", help="쉼표로 구분: career,posting,disclosure (기본: vector는 셋 다, keyword는 career)")
    parser.add_argument("-k", type=int, default=3)
    args = parser.parse_args(argv)

    types = (args.types or ("career,posting,disclosure" if args.method == "vector" else "career")).split(",")
    rows = search_evidence(args.user, args.query, types, k=args.k, method=args.method)
    print(f"[{args.method}] {args.user} · {','.join(types)} · \"{args.query}\"")
    for rank, row in enumerate(rows, start=1):
        print(f"{rank}. {row['ref']}  점수 {row['score']}  {row['text'][:70]}")
    if not rows:
        print("결과 없음")

    if args.query == DEFAULT_QUERY and args.user == "U1":
        ok = any(row["ref"] == EXPECTED for row in rows[:3])
        print(f"TRY-SEARCH: {'PASS' if ok else 'FAIL'} (정답 {EXPECTED}이 3위 안에 {'있음' if ok else '없음'})")
        return 0 if ok else 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
