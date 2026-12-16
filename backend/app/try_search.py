"""터미널 검색 시험 (노션 12/16 공동 '터미널 테스트').

backend 폴더에서:
    python -m app.try_search                                  # 기본 질문, 벡터 검색, U1
    python -m app.try_search "대시보드 구축 경험" --user U2
    python -m app.try_search "SQL 실무 경험" --method keyword

기본 질문은 JOB-001 v2의 필수 요건이다. 노션 기준대로 "공고 원문과 경력 원문 두 조각"이 나와야 PASS다:
공고만 찾았을 때 JOB-001/v2#11이, 경력만 찾았을 때 U1/P-03#2가 각각 3위 안에 있으면 TRY-SEARCH: PASS.
(셋을 섞으면 질문과 문장이 거의 같은 공고 조각이 위를 차지해 경력이 밀린다. 그래서 종류별로 따로 확인한다.)
벡터 검색은 OPENAI_API_KEY가 필요하다(경력·공고·공시 조각 237개 임베딩, 1센트 미만).
"""
import argparse
import sys

from .search import search_evidence

DEFAULT_QUERY = "필수 요건: SQL 실무 경험"
EXPECTED = {"career": "U1/P-03#2", "posting": "JOB-001/v2#11"}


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
        ok = True
        for doc_type, expected in EXPECTED.items():
            found = [row["ref"] for row in search_evidence(args.user, args.query, [doc_type], k=3, method=args.method)]
            hit = expected in found
            ok &= hit
            print(f"  {doc_type}만: {', '.join(found) or '없음'} → 정답 {expected} {'있음' if hit else '없음'}")
        print(f"TRY-SEARCH: {'PASS' if ok else 'FAIL'}")
        return 0 if ok else 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
