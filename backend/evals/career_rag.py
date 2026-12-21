"""내 자료 RAG 성능 측정 (나와의 적합도 · AI 매니저, app/career_rag.py).

  찾기  : 정답 프로젝트와 다른 낱말로 만든 질문. 정답 프로젝트가 위에서 1번째, 3번째, 모델이 실제로 보는 개수 안에 있는지
  판단  : 공고 요건. 경력에 없는 요건을 충족이라고 하지 않는지, 있는 요건을 찾는지
  답변  : AI 매니저 질문. 맞는 프로젝트를 출처로 대는지, 없는 경험은 없다고 하는지, 자료에 없는 숫자를 쓰지 않는지

문제는 두 벌이다(data/eval/career_rag.json). A는 결과를 보고 코드를 고친 문제, B는 결과를 보고도 고치지 않은 문제다. 모두 가상 자료다.

실행: backend 폴더에서 (모델과 임베딩을 부른다)
    python -m evals.career_rag --repeat 2 [--sets AB] [--write]
"""
import argparse
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

from langchain.chat_models import init_chat_model

from app import career_rag as rag
from app import data
from app.config import Settings
from app.usage import label

EVAL = data.DATA / "eval"


def rate(hit: int, total: int) -> str:
    return f"{hit}/{total} = {hit / total:.2f}"


def good(case: dict, answer: dict) -> bool:
    if case.get("none"):
        return answer["found"] is False
    return (answer["found"] is True and bool({r["doc_id"] for r in answer["refs"]} & set(case["gold"]))
            and (not case.get("has") or any(h in answer["answer"] for h in case["has"])))


def measure(cases: dict, repeat: int, model, limit: int, embedder, pool) -> tuple[list[tuple[str, str]], list[str]]:
    docs = [rag.Doc(**d) for d in cases["documents"]]
    rows, questions = rag.chunks(docs), cases["search"]
    table, found = [], []
    for name, method in (("키워드", None), ("키워드+뜻", embedder)):
        ranked = [rag.top_docs(hits, rag.ASK_DOCS) for hits in rag.search_many(rows, [q["q"] for q in questions], k=12, model=method)]
        found.append(ranked)
        table += [(f"찾기({name}): 정답이 {where}", rate(sum(bool(set(r[:k]) & set(q["gold"])) for r, q in zip(ranked, questions)), len(questions)))
                  for k, where in ((1, "첫 번째"), (3, "세 번째 안"), (rag.ASK_DOCS, f"모델이 보는 {rag.ASK_DOCS}개 안"))]

    def judge(part):
        started = time.monotonic()
        result = rag.match(rag.MatchBody(requirements=part, documents=docs, years=cases["years"]), model, limit, embedder)
        return result, time.monotonic() - started

    def reply(case):
        started = time.monotonic()
        try:
            return rag.ask(rag.AskBody(question=case["q"], documents=docs), model, limit, embedder), time.monotonic() - started
        except Exception as error:  # noqa: BLE001 - 실패도 결과로 센다
            return {"answer": f"실패: {type(error).__name__}", "refs": [], "found": None, "unverified": []}, time.monotonic() - started

    # 실제 공고처럼 요건 8개 안팎씩 묻는다. 있는 요건과 없는 요건이 섞이게 나눈다
    requirements = [{"id": c["id"], "text": c["text"]} for c in cases["match"]]
    split = max(1, round(len(requirements) / 8))
    judged_later = [pool.submit(judge, requirements[i::split]) for _ in range(repeat) for i in range(split)]
    replies_later = [pool.submit(reply, c) for c in cases["ask"] * repeat]
    judged, replies = [f.result() for f in judged_later], [f.result() for f in replies_later]

    status: dict[str, list[str]] = {c["id"]: [] for c in cases["match"]}
    for result, _ in judged:
        for item in result["items"]:
            status[item["id"]].append(item["status"])
    absent = [c for c in cases["match"] if "충족" not in c["ok"]]
    present = [c for c in cases["match"] if "충족" in c["ok"]]
    asked = list(zip(cases["ask"] * repeat, replies))
    has = [good(c, a) for c, (a, _) in asked if not c.get("none")]
    none = [good(c, a) for c, (a, _) in asked if c.get("none")]

    def middle(pairs):
        return sorted(t for _, t in pairs)[len(pairs) // 2]

    table += [
        ("판단: 경력에 없는 요건을 충족이라고 함 (낮을수록 좋음)", rate(sum(status[c["id"]].count("충족") for c in absent), len(absent) * repeat)),
        ("판단: 경력에 있는 요건을 충족으로 찾음", rate(sum(status[c["id"]].count("충족") for c in present), len(present) * repeat)),
        ("판단: 정답과 같음", rate(sum(s in c["ok"] for c in cases["match"] for s in status[c["id"]]), len(cases["match"]) * repeat)),
        ("답변: 맞는 프로젝트를 출처로 댐", rate(sum(has), len(has))),
        ("답변: 없는 경험은 없다고 함", rate(sum(none), len(none))),
        ("답변: 자료에 없는 숫자가 남음 (낮을수록 좋음)", rate(sum(bool(a["unverified"]) for _, (a, _) in asked), len(asked))),
        ("걸린 시간(가운데 값)", f"판단 {middle(judged):.1f}초, 답변 {middle(replies):.1f}초"),
    ]

    def mark(ranked, gold):
        return ("✅ " if set(ranked[:3]) & set(gold) else "❌ ") + (", ".join(ranked[:3]) or "못 찾음")

    detail = [
        f"## {cases['name']} 자세히", "", "| 찾기 | 정답 | 키워드 (위에서 3개) | 키워드+뜻 (위에서 3개) |", "| --- | --- | --- | --- |",
        *[f"| {q['q']} | {', '.join(q['gold'])} | {mark(a, q['gold'])} | {mark(b, q['gold'])} |" for q, a, b in zip(questions, *found)], "",
        "| 요건 | 정답 | 결과 |", "| --- | --- | --- |",
        *[f"| {c['text']} | {' 또는 '.join(c['ok'])} | " + " / ".join(("✅ " if s in c["ok"] else "❌ ") + s for s in status[c["id"]]) + " |"
          for c in cases["match"]], "",
        "| 질문 | 답 |", "| --- | --- |",
        *[f"| {c['q']} | {'✅' if good(c, a) else '❌'} {a['answer'].replace(chr(10), ' ')[:160]} |" for c, (a, _) in asked], "",
    ]
    return table, detail


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--repeat", type=int, default=2)
    parser.add_argument("--sets", default="AB")
    parser.add_argument("--write", action="store_true", help="data/eval/career_rag.md에 남긴다")
    args = parser.parse_args()
    settings, embedder = Settings(), rag.embeddings()
    model = init_chat_model(settings.model_light or settings.model)
    sets = [s for s in json.loads((EVAL / "career_rag.json").read_text(encoding="utf-8"))["sets"] if s["name"] in args.sets]
    with ThreadPoolExecutor(8) as pool:
        results = [measure(s, args.repeat, model, settings.run_token_limit, embedder, pool) for s in sets]
    lines = [
        "# 내 자료 RAG 성능 (나와의 적합도 · AI 매니저)", "",
        f"- 실행: {datetime.now():%Y-%m-%d %H:%M}, `python -m evals.career_rag --repeat {args.repeat}`, 모델 {label(model)}, "
        f"임베딩 {'text-embedding-3-small' if embedder else '없음'}",
        *[f"- {s['name']}: {s['about']}. 문서 {len(s['documents'])}개, 찾기 {len(s['search'])}문제, 요건 {len(s['match'])}개, 질문 {len(s['ask'])}개" for s in sets],
        *[f"- {s['name']}, {s['before']}" for s in sets if s.get("before")],
        "- 문제와 정답은 결과를 보기 전에 정했다. 판단과 답변은 같은 문제를 여러 번 물어 모두 셌다", "",
        "| 항목 | " + " | ".join(s["name"] for s in sets) + " |", "| --- |" + " --- |" * len(sets),
        *["| " + " | ".join([same[0][0], *[value for _, value in same]]) + " |" for same in zip(*[table for table, _ in results])], "",
        *[line for _, detail in results for line in detail],
    ]
    text = "\n".join(lines).rstrip() + "\n"
    print(text)
    if args.write:
        (EVAL / "career_rag.md").write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
