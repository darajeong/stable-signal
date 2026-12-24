"""독립 평가 채점 (12/24 형준). 시험지와 합격선, 결과를 읽는 법: data/eval/holdout/README.md

실행: backend 폴더에서
    python -m evals.holdout --freeze       # 시험지를 얼린다(한 번만). manifest.json에 파일마다 지문을 남긴다
    python -m evals.holdout                # 규칙만, 네트워크를 막고 잰다. 비용 없음
    python -m evals.holdout --live         # 서버와 같은 설정(AI 근거 확인). 모델에게 묻고 답을 모두 남긴다
    python -m evals.holdout --replay 파일   # 남긴 답으로 네트워크를 막고 다시 채점한다. 키가 없어도 된다
    python -m evals.holdout --drafts       # Deep Agents 결과물 16개까지(비용 발생, 몇 분)
    python -m evals.holdout --report       # runs/에 남은 실행을 모두 모아 result.md를 쓴다
    HOLDOUT_DIR=../data/eval/holdout2 python -m evals.holdout --live   # 두 번째 시험지(holdout2)

얼린 뒤 시험지가 한 글자라도 바뀌면 재지 않는다. 잰 결과는 덮어쓰지 않고 실행마다 새 파일로 남긴다(실패도).
경력 문단은 서버 코드(app/data.py)가 아니라 여기 있는 paragraphs()로 따로 읽어 대조한다.
"""
import argparse
import hashlib
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace

HERE = Path(__file__).resolve()
ROOT = Path(os.environ.get("HOLDOUT_DIR") or HERE.parents[2] / "data" / "eval" / "holdout").resolve()  # 다른 시험지는 HOLDOUT_DIR로 고른다
RUNS = ROOT / "runs"
NOT_FROZEN = {"manifest.json", "README.md", "result.md"}
REF = re.compile(r"\bU\d+/(?:resume|P-\d+)#\d+\b")
INNER = re.compile(r"/input|/output|/work|\.json\b|\bcoordinator\b|\bcareer-matcher\b|\bposting-analyst\b", re.I)


def load(name: str):
    text = (ROOT / name).read_text(encoding="utf-8")
    return [json.loads(line) for line in text.splitlines()] if name.endswith(".jsonl") else json.loads(text)


def save(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")


def now() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


# ---- 얼리기

def fingerprint(path: Path) -> str:
    """줄바꿈 방식(윈도우·리눅스)만 다른 파일은 같은 지문이 되게 한다."""
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def exam_files() -> dict[str, str]:
    files = [p for p in ROOT.rglob("*") if p.is_file() and p.name not in NOT_FROZEN and RUNS not in p.parents]
    return {p.relative_to(ROOT).as_posix(): fingerprint(p) for p in sorted(files)}


def scorers() -> dict[str, str]:
    return {name: fingerprint(HERE.parent / name) for name in ("holdout.py", "holdout_make.py", "holdout_make2.py", "agent_quality.py")}


def commit() -> str:
    """재는 서버 코드가 어느 커밋인지. backend/app에 커밋하지 않은 수정이 있으면 표시한다."""
    def git(*args):
        return subprocess.run(["git", *args], cwd=HERE.parents[2], capture_output=True, encoding="utf-8").stdout.strip()
    return git("rev-parse", "--short", "HEAD") + (" + 커밋하지 않은 수정" if git("status", "--porcelain", "--", "backend/app") else "")


def app_code() -> str:
    """서버 코드(backend/app)의 지문. 커밋하기 전에 쟀어도 나중에 같은 코드인지 대조할 수 있다."""
    files = sorted((HERE.parents[1] / "app").rglob("*.py"), key=lambda p: p.as_posix())
    return hashlib.sha256("\n".join(f"{p.relative_to(HERE.parents[1]).as_posix()} {fingerprint(p)}" for p in files).encode()).hexdigest()[:16]


def freeze() -> None:
    if (ROOT / "manifest.json").exists():
        raise SystemExit("이미 얼린 시험지입니다.")
    save(ROOT / "manifest.json", {"frozen_at": now(), "app_commit": commit(), "app_code": app_code(), "scorers": scorers(), "files": exam_files()})
    print(f"얼림: 파일 {len(exam_files())}개")


def changed() -> list[str]:
    """얼린 뒤 바뀌거나 늘거나 없어진 시험지 파일"""
    then, today = load("manifest.json")["files"], exam_files()
    return sorted(name for name in then.keys() | today.keys() if then.get(name) != today.get(name))


# ---- 시험지 읽기(검토 결과를 반영한다)

def exam() -> tuple[list[dict], list[dict]]:
    review = load("review.json")
    out = {row["id"] for row in review["drop_questions"] + review["drop_cases"]}
    kind = {row["id"]: row["to"] for row in review["kind"]}
    more = {row["id"]: row["refs"] for row in review["add_gold"]}
    questions = [q | {"kind": kind.get(q["id"], q["kind"]), "gold": q["gold"] + more.get(q["id"], [])}
                 for q in load("questions.jsonl") if q["id"] not in out]
    return [c for c in load("cases.jsonl") if c["case_id"] not in out], questions


def paragraphs(user: str) -> dict[str, str]:
    """경력 파일의 문단. 머리말(---)과 제목은 세지 않고, 글머리표는 한 줄이 한 문단이다."""
    found = {}
    for path in sorted((ROOT / "users" / user).rglob("*.md")):
        body = path.read_text(encoding="utf-8").split("---\n", 2)[2]
        blocks = []
        for block in re.split(r"\n\s*\n", body):
            lines = [line.strip() for line in block.splitlines() if line.strip() and not line.startswith("#")]
            blocks += [line[2:] for line in lines] if lines and all(line.startswith("- ") for line in lines) else [" ".join(lines)] if lines else []
        found |= {f"{user}/{path.stem}#{i}": text for i, text in enumerate(blocks, 1)}
    return found


# ---- 네트워크 막기, 모델 답 남기기

def block_network() -> list[str]:
    """이 컴퓨터 밖으로 나가는 연결을 막고, 막힌 시도를 적는다."""
    tried, home, connect = [], {"127.0.0.1", "::1", "localhost", None}, socket.socket.connect

    def refuse(host):
        tried.append(str(host))
        raise OSError(f"네트워크를 막았습니다: {host}")

    def guarded(self, address):
        host = address[0] if isinstance(address, tuple) else None
        return connect(self, address) if host in home else refuse(host)

    lookup = socket.getaddrinfo
    socket.socket.connect = socket.socket.connect_ex = guarded
    socket.getaddrinfo = lambda host, *a, **k: lookup(host, *a, **k) if host in home else refuse(host)
    try:
        socket.create_connection(("example.com", 443), timeout=1)
        raise SystemExit("네트워크가 막히지 않았습니다.")
    except OSError:
        tried.clear()
    return tried


class Answers:
    """모델에게 물은 것과 답. 묻는 글의 지문을 열쇠로 남겨, 같은 채점을 모델 없이 되풀이할 수 있다."""

    def __init__(self, model=None, rows: dict | None = None):
        self.model, self.rows, self.lost, self.lock = model, rows if rows is not None else {}, [], threading.Lock()

    def of(self, who: str):
        """who: 문항이나 사례 이름. 같은 질문도 사례마다 새로 묻는다(실제 서버와 같다)."""
        turn = Counter()

        def ask(schema, messages):
            text = json.dumps([schema.__name__, messages], ensure_ascii=False)
            key = f"{who}|{hashlib.sha256(text.encode('utf-8')).hexdigest()[:20]}"
            with self.lock:
                turn[key] += 1
                key = f"{key}|{turn[key]}"
            if self.model is None:
                row = self.rows.get(key)
                if row is None:
                    self.lost.append(key)
                    raise LookupError("남긴 답이 없습니다.")
                if "error" in row:
                    raise RuntimeError(row["error"])
                return row["answer"]
            try:
                answer = schema.model_validate(self.model.with_structured_output(schema).invoke(messages)).model_dump()
            except Exception as error:
                self.rows[key] = {"error": type(error).__name__}
                raise
            self.rows[key] = {"answer": answer}
            return answer

        return SimpleNamespace(with_structured_output=lambda schema: SimpleNamespace(invoke=lambda messages: ask(schema, messages)))


# ---- 재기

def ask_evidence(q: dict, answers: Answers | None) -> dict:
    """요건 하나에 붙은 근거를 정답 문단과 견준다."""
    from evals.evidence_check import evidence

    judge = answers.of(q["id"]) if answers else None
    rows, own = evidence(q["user_id"], q["query"], judge, judge), paragraphs(q["user_id"])
    refs = [row["ref"] for row in rows]
    altered = [row["ref"] for row in rows if own.get(row["ref"]) != row["text"]]
    result = "근거 없음" if q["has"] and not refs else "가짜 근거" if refs and not q["has"] else \
        "다른 문단" if q["has"] and not set(refs) & set(q["gold"]) else "맞음"
    return {"id": q["id"], "kind": q["kind"], "far": q["far"], "query": q["query"], "gold": q["gold"], "refs": refs, "altered": altered, "result": result}


def run_cases(cases: list[dict], answers: Answers | None, workers: int) -> list[dict]:
    """사례를 나눠 동시에 돌린다. 묶음마다 서버(Service)와 임시 DB가 따로라 서로 섞이지 않는다."""
    from app import data
    from app.config import Settings
    from app.service import Service
    from evals.scenarios import prepare

    def group(mine: list[dict]) -> list[dict]:
        rows = []
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
            service = Service(Settings(database_url=f"sqlite:///{(Path(folder) / 'h.db').as_posix()}", model="", model_light="",
                                       evidence_judge=False, evidence_fallback=False))
            try:
                for case in mine:
                    if answers:  # 글쓰기(Deep Agents)는 빼고 근거 확인만 AI로 한다
                        judge = answers.of(case["case_id"])
                        service.deps = replace(service.deps, judge=judge, finder=judge)
                    job = data.events()[case["event_id"]]["job_id"]
                    session = prepare(service, case["user_id"], job, case["application_status"], case["processed_versions"])
                    rows.append(check_case(case, service.execute(service.start(session, case["user_id"], case["event_id"])["id"])))
            finally:
                service.close()
        return rows

    with ThreadPoolExecutor(workers) as pool:
        done = [row for rows in pool.map(group, [cases[i::workers] for i in range(workers)]) for row in rows]
    order = {case["case_id"]: i for i, case in enumerate(cases)}
    return sorted(done, key=lambda row: order[row["case_id"]])


def check_case(case: dict, run: dict) -> dict:
    result = run["result"]
    decision, draft, missing = result.get("decision") or {}, result.get("draft") or {}, result.get("missing") or []
    wrong = []
    if case["expected_action"] == "알림":  # 정말 바뀐 공고. ACTION이든 HOLD든 사용자에게 알리면 맞다
        if (decision.get("action"), decision.get("rule")) not in (("ACTION", 7), ("HOLD", 6)):
            wrong.append(f"알려야 하는데 {decision.get('action')}(규칙 {decision.get('rule')}): {case['reason']}")
    elif (decision.get("action"), decision.get("rule")) != (case["expected_action"], case["expected_rule"]):
        wrong.append(f"정답 {case['expected_action']}(규칙 {case['expected_rule']}), 실제 {decision.get('action')}(규칙 {decision.get('rule')})"
                     + (f", 빠졌다고 한 요건: {' / '.join(missing)}" if missing else ""))
    elif draft.get("kind") != case.get("expected_output"):
        wrong.append(f"결과물 정답 {case.get('expected_output')}, 실제 {draft.get('kind')}")
    elif case["expected_rule"] == 6 and missing != [case["missing"]]:
        wrong.append(f"빠진 요건 정답 {case['missing']}, 실제 {' / '.join(missing)}")
    return {"case_id": case["case_id"], "group": case["group"], "expected": case["expected_action"], "actual": decision.get("action"),
            "rule": decision.get("rule"), "missing": missing, "wrong": wrong, "error": result.get("error")}


def run_drafts(cases: list[dict], workers: int) -> tuple[str, list[dict]]:
    """Deep Agents가 쓴 글 16개: 정정된 공고의 이력서 수정안과, 이미 지원한 공고의 면접 질문. 채점 기준은 agent_quality.py와 같다."""
    from app.config import Settings

    probe = Settings()  # agent_quality가 가져오는 tests/conftest.py가 MODEL을 비우기 전에 읽는다
    chosen = {name: getattr(probe, name) for name in ("model", "model_light", "draft_check", "model_effort")}
    from langchain.chat_models import init_chat_model

    from evals import agent_quality

    grader = init_chat_model(probe.model_light or probe.model, reasoning_effort="high")

    def one(case: dict) -> dict:
        row = agent_quality.run_case(case, chosen | {"evidence_judge": True, "evidence_fallback": True}, grader)
        if not row["completed"]:
            return row
        body, own = row["body"], paragraphs(case["user_id"])
        extra = {"없는 출처": sorted({ref for ref in REF.findall(body) if ref not in own}), "작업 이름": sorted(set(INNER.findall(body)))}
        if case["expected_output"] == "resume_revision":
            extra["바뀐 마감을 안 알림"] = [] if re.search(r"0?1\s*[-./월]\s*10", body) else ["2027-01-10"]
        row["own_checks"] = {name: found for name, found in extra.items() if found}
        row["failed"] += [name for name in row["own_checks"]]
        row["passed"] = not row["failed"]
        return {key: value for key, value in row.items() if key != "sources"}

    picked = [case for case in cases if case["case_id"].endswith(("요건변경", "지원완료"))]
    with ThreadPoolExecutor(workers) as pool:
        return probe.model + (f" + {probe.model_light}" if probe.model_light else ""), list(pool.map(one, picked))


# ---- 합계와 보고

def summarize(cases: list[dict], questions: list[dict]) -> dict:
    def right(rows):
        return [sum(not row["wrong"] for row in rows), len(rows)]
    has, none = [q for q in questions if q["gold"]], [q for q in questions if not q["gold"]]
    count = Counter(q["result"] for q in questions)
    kinds = {c["case_id"].split("-", 1)[1] for c in cases}
    pairs = {name: right([c for c in cases if c["case_id"].split("-", 1)[1] in both]) for name, both in PAIRS.items()} if "살짝바뀜" in kinds else {}
    return pairs | {
        "meaning_cases": right([c for c in cases if c["group"] == "뜻"]), "order_cases": right([c for c in cases if c["group"] == "순서와 상태"]),
        "by_type": {name: right([c for c in cases if c["case_id"].split("-", 1)[1] == name]) for name in dict.fromkeys(c["case_id"].split("-", 1)[1] for c in cases)},
        "fake_evidence": [count["가짜 근거"], len(none)], "missed_evidence": [count["근거 없음"], len(has)],
        "right_paragraph": [sum(q["result"] == "맞음" for q in has), len(has)],
        "right_paragraph_far": [sum(q["result"] == "맞음" for q in has if q["far"]), sum(q["far"] for q in has)],
        "fake_by_kind": dict(Counter(q["kind"] for q in none if q["result"] == "가짜 근거")),
        "altered_quotes": sum(bool(q["altered"]) for q in questions),
    }


def verdicts(summary: dict) -> dict[str, bool]:
    marks, out = load("criteria.json"), {}
    for name, (got, total) in ((k, v) for k, v in summary.items() if k in marks):
        mark = marks[name]
        out[name] = got <= mark["max"] if "max" in mark else got >= mark["min"] if "min" in mark else got / total >= mark["min_rate"]
    return out


# 첫 시험지에서 찾은 약점과 그 반대 사례를 함께 센다(두 번째 시험지부터). 한쪽으로만 답하면 절반만 맞는다
PAIRS = {"wording_cases": ("문장만", "살짝바뀜"), "years_cases": ("연차부족", "연차충족"), "role_cases": ("관련직무", "다른이름", "비슷한이름", "다른직무")}
LABEL = {"wording_cases": "말만 바꾼 공고와 정말 바뀐 공고를 가림", "years_cases": "연차가 모자란지 채웠는지 가림", "role_cases": "같은 직무와 다른 직무를 가림",
         "meaning_cases": "뜻을 읽어야 하는 사례", "order_cases": "순서와 상태만 보는 사례", "fake_evidence": "안 해 본 일에 근거가 붙음(적을수록 좋음)",
         "missed_evidence": "해 본 일인데 근거를 못 찾음(적을수록 좋음)", "right_paragraph": "해 본 일에 정답 문단을 붙임", "drafts": "Deep Agents 결과물이 필수 조건을 모두 지킴"}
MODE = {"rules": "규칙만(네트워크 막음)", "live": "서버와 같은 설정", "replay": "남긴 답으로 다시 채점(네트워크 막음)", "drafts": "Deep Agents 결과물"}


def report() -> None:
    marks, manifest = load("criteria.json"), load("manifest.json")
    runs = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(RUNS.glob("*.json")) if not p.name.endswith("-answers.json")]
    lines = ["# 독립 평가 결과", "", "`python -m evals.holdout --report`가 `runs/`에 남은 실행을 모두 모아 쓴 파일이다. 손으로 고치지 않는다. 읽는 법은 [README](README.md)에 있다.", "",
             f"시험지를 얼린 때: {manifest['frozen_at']} (파일 {len(manifest['files'])}개)", ""]
    for run in runs:
        lines += [f"## {MODE[run['mode']]} · {run['ran_at']}" + (f" (일부만: {run['only']})" if run.get("only") else ""), "",
                  f"- 서버 코드 {run['app_commit']}" + (f"(지문 {run['app_code']})" if "app_code" in run else "") + f", 모델 {run['model'] or '없음'}, {run['seconds']}초, 토큰 {run['tokens']:,}, 추정 비용 ${run['cost'] or 0}",
                  f"- 채점 프로그램이 얼릴 때와 {'같다' if run['scorers'] == manifest['scorers'] else '다르다(README에 이유를 적는다)'}. 모델 오류 {run['model_errors']}건, 막힌 연결 시도 {run['blocked']}건", "",
                  "| 항목 | 결과 | 합격선 | 판정 |", "| --- | --- | --- | --- |"]
        for name, passed in run["verdicts"].items():
            got, total = run["summary"][name]
            mark = marks[name]
            line = f"{mark['max']}개 이하" if "max" in mark else f"{mark['min']}개 이상" if "min" in mark else f"{mark['min_rate']:.0%} 이상"
            lines.append(f"| {LABEL[name]} | {got}/{total} | {line} | {('합격' if passed else '불합격') if run['mode'] != 'rules' else '참고'} |")
        lines.append("")
        if run["mode"] != "drafts":
            s = run["summary"]
            lines += [f"사례 종류마다: {', '.join(f'{k} {a}/{b}' for k, (a, b) in s['by_type'].items())}", "",
                      f"공고와 다른 말로 적은 경력만 보면 정답 문단 {s['right_paragraph_far'][0]}/{s['right_paragraph_far'][1]}. 원문과 다르게 옮긴 인용 {s['altered_quotes']}개.", ""]
            wrong = [f"- {c['case_id']}: {'; '.join(c['wrong'])}" for c in run["cases"] if c["wrong"]]
            wrong += [f"- {q['id']} {q['result']}: {q['query']}" + (f" → {', '.join(q['refs'])}" if q["refs"] else "") for q in run["questions"] if q["result"] != "맞음"]
        else:
            wrong = [f"- {d['case']}: {', '.join(d['failed'])}" for d in run["drafts"] if not d["passed"]]
        if run["mode"] == "replay":
            lines += [f"원래 실행과 {'똑같다' if run['same'] else '다르다'}: {run['of']}", ""]
        else:
            lines += ["틀린 것", "", *(wrong or ["- 없음"]), ""]
    (ROOT / "result.md").write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8", newline="\n")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    for name in ("freeze", "live", "drafts", "report"):
        parser.add_argument(f"--{name}", action="store_true")
    parser.add_argument("--replay", type=Path, help="--live가 남긴 runs/…-live.json")
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--only", default="", help="이름이 이렇게 시작하는 사례만(예: U1-). 채점 프로그램을 연습용 시험지로 시험할 때 쓴다")
    args = parser.parse_args()
    if args.freeze:
        freeze()
        return 0
    if args.report:
        report()
        return 0
    if changed():
        raise SystemExit(f"얼린 시험지가 바뀌었습니다. 재지 않습니다: {', '.join(changed())}")
    if "app.data" in sys.modules:
        raise RuntimeError("자료 폴더를 바꾸려면 새 프로세스에서 python -m evals.holdout으로 실행하세요.")
    mode = "live" if args.live else "drafts" if args.drafts else "replay" if args.replay else "rules"
    os.environ.update(DATA_DIR=str(ROOT), SEARCH_METHOD="keyword", SEARCH_EXPAND="", LANGSMITH_TRACING="false", LANGCHAIN_TRACING_V2="false")
    blocked = block_network() if mode in ("rules", "replay") else []
    cases, questions = exam()
    cases = [case for case in cases if case["case_id"].startswith(args.only)]
    answers = name = usage = None
    if mode == "live":
        from evals.evidence_check import judge_model

        name, model, usage = judge_model()
        answers = Answers(model)
    elif mode == "replay":
        before = json.loads(args.replay.read_text(encoding="utf-8"))
        name, answers = before["model"], Answers(rows=json.loads(args.replay.with_name(args.replay.stem + "-answers.json").read_text(encoding="utf-8")))
    started, ran_at = time.monotonic(), now()
    out = {"mode": mode, "ran_at": ran_at, "app_commit": commit(), "app_code": app_code(), "scorers": scorers(), "model": name} | ({"only": args.only} if args.only else {})
    if mode == "drafts":
        out["model"], rows = run_drafts(cases, args.workers)
        out |= {"drafts": rows, "summary": {"drafts": [sum(r["passed"] for r in rows), len(rows)]}}
        tokens, cost, errors = sum(r.get("tokens") or 0 for r in rows), round(sum(r.get("cost") or 0 for r in rows), 4), sum(not r["completed"] for r in rows)
    else:
        with ThreadPoolExecutor(args.workers) as pool:
            asked = list(pool.map(lambda q: ask_evidence(q, answers), questions))
        done = run_cases(cases, answers, args.workers)
        out |= {"cases": done, "questions": asked, "summary": summarize(done, asked)}
        errors = sum("error" in row for row in answers.rows.values()) + len(answers.lost) if answers else 0
        tokens, cost = 0, None
        if usage:
            from app.usage import cost as dollars

            by_model = {m: {"input": u["input_tokens"], "output": u["output_tokens"]} for m, u in usage.usage_metadata.items()}
            tokens, cost = sum(u["total_tokens"] for u in usage.usage_metadata.values()), dollars(by_model)
    out |= {"seconds": round(time.monotonic() - started, 1), "tokens": tokens, "cost": cost, "model_errors": errors, "blocked": len(blocked), "verdicts": verdicts(out["summary"])}
    if mode == "replay":
        out |= {"of": args.replay.name, "same": all(before[key] == out[key] for key in ("cases", "questions", "summary"))}
    path = RUNS / f"{ran_at[:19].replace(':', '')}-{mode}.json"
    save(path, out)
    if mode == "live":
        save(path.with_name(path.stem + "-answers.json"), dict(sorted(answers.rows.items())))
    report()
    print(json.dumps(out["summary"], ensure_ascii=False))
    print(json.dumps(out["verdicts"], ensure_ascii=False), f"{out['seconds']}초, 토큰 {tokens:,}, 비용 {cost}, 모델 오류 {errors}, 막힌 연결 {len(blocked)}"
          + (f", 원래 실행과 {'같음' if out['same'] else '다름'}" if mode == "replay" else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
