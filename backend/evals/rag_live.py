"""배포 서버에 올라간 내 자료 RAG를 밖에서 그대로 재기 (나와의 적합도 · AI 매니저).

  새 문항      : data/eval/rag_live.json. 요건 26개와 질문 20개. 속기 쉬운 문항(광고 지표 CPA와 회계사 CPA 등)을 섞었다
  돌려 말한 질문: data/eval/career_rag.json의 찾기 문항 32개를 질문으로 바꾼 것. 경력에 없는 낱말로 묻는다
  도구 질문    : rag_live.json의 tools 28개. 경력에는 도구 이름(LangChain)만 있는데 분야(생성형 AI)로 묻는다
  상관없는 질문: rag_live.json의 scope 10개. 맛집, 날씨처럼 이직과 상관없는 질문(12/24). 못 찾았다고 하고 할 수 없는 일을 약속하지 않아야 맞다

모델 키가 없어도 된다. 서버에 켜진 모델이 답한다. 모두 가상 경력이다. 결과 기록은 data/eval/rag_live.md.

실행: backend 폴더에서
    python -m evals.rag_live [--base https://...] [--repeat 2]
"""
import argparse
import json
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from app import data

EVAL = data.DATA / "eval"
BASE = "https://stable-signal-api-9id9.onrender.com"
PROMISE = re.compile(r"(?:알려|말씀해|골라) ?주시면|(?:추천|예매|예약)해 ?드릴")  # 상관없는 질문에 하면 안 되는 말


def call(base: str, path: str, body: dict, session: str = "") -> tuple[dict, float]:
    headers = {"Content-Type": "application/json"} | ({"Authorization": f"Bearer {session}"} if session else {})
    request = urllib.request.Request(base + path, data=json.dumps(body).encode(), headers=headers)
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            return json.loads(response.read()), time.monotonic() - started
    except OSError as error:  # 실패도 틀린 것으로 센다
        return {"error": str(error)}, time.monotonic() - started


def right(case: dict, answer: dict) -> bool:
    if case["id"].startswith("X"):  # 상관없는 질문
        return answer.get("found") is False and not PROMISE.search(answer.get("answer", ""))
    if case.get("none"):
        return answer.get("found") is False
    refs = {row["doc_id"] for row in answer.get("refs", [])}
    return (answer.get("found") is True and bool(refs & set(case["gold"]))
            and (not case.get("has") or any(value in answer["answer"] for value in case["has"])))


def middle(times: list[float]) -> str:
    return f"{sorted(times)[len(times) // 2]:.1f}초"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default=BASE)
    parser.add_argument("--repeat", type=int, default=2)
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    new = json.loads((EVAL / "rag_live.json").read_text(encoding="utf-8"))
    sets = json.loads((EVAL / "career_rag.json").read_text(encoding="utf-8"))["sets"]
    own = sets[0]

    def ask(job):
        session, documents, case, question = job
        return case, *call(args.base, "/rag/ask", {"question": question, "documents": documents, "history": [], "screen": "내 경력"}, session)

    def match(job):
        session, part = job
        body = {"requirements": [{"id": c["id"], "text": c["text"]} for c in part], "documents": own["documents"], "years": own["years"]}
        return call(args.base, "/rag/match", body, session)

    with ThreadPoolExecutor(5) as pool:
        judged, asked, hinted, tools, scope = [], [], [], [], []
        for _ in range(args.repeat):  # 한 세션이 하루에 물을 수 있는 횟수(RAG_LIMIT)를 넘지 않게 반복마다 새 세션을 쓴다
            session = call(args.base, "/sessions", {})[0]["session_id"]
            judged += pool.map(match, [(session, new["match"][i::3]) for i in range(3)])
            asked += pool.map(ask, [(session, own["documents"], c, c["q"]) for c in new["ask"]])
            hinted += pool.map(ask, [(session, s["documents"], c, f"내 경력에서 {c['q']} 찾아줘") for s in sets for c in s["search"]])
            session = call(args.base, "/sessions", {})[0]["session_id"]
            tools += pool.map(ask, [(session, sets[c["set"]]["documents"], c, c["q"]) for c in new["tools"]])
            scope += pool.map(ask, [(session, own["documents"], c, c["q"]) for c in new["scope"]])

    status: dict[str, list[str]] = {c["id"]: [] for c in new["match"]}
    for result, _ in judged:
        for item in result.get("items", []):
            status[item["id"]].append(item["status"])
    absent = [c for c in new["match"] if "충족" not in c["ok"]]
    total = len(new["match"]) * args.repeat
    print(f"적합도: 정답과 같음 {sum(s in c['ok'] for c in new['match'] for s in status[c['id']])}/{total}"
          f" · 없는 요건을 충족이라고 함 {sum(status[c['id']].count('충족') for c in absent)}/{len(absent) * args.repeat} · {middle([t for _, t in judged])}")
    for name, rows in (("AI 매니저, 새 질문", asked), ("AI 매니저, 돌려 말한 질문", hinted), ("AI 매니저, 도구 질문", tools), ("AI 매니저, 상관없는 질문", scope)):
        print(f"{name}: 맞음 {sum(right(c, a) for c, a, _ in rows)}/{len(rows)}"
              f" · 자료에 없는 숫자 {sum(bool(a.get('unverified')) for _, a, _ in rows)}/{len(rows)} · {middle([t for *_, t in rows])}")
    for case in new["match"]:
        if len(status[case["id"]]) < args.repeat or not set(status[case["id"]]) <= set(case["ok"]):
            print("  틀림", case["text"], status[case["id"]], "정답", case["ok"])
    for case, answer, _ in asked + hinted + tools + scope:
        if not right(case, answer):
            print("  틀림", case["q"], "|", str(answer.get("answer") or answer)[:200].replace("\n", " "))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
