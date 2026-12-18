"""예시 데이터가 서로 맞는지 검사한다. 표준 라이브러리만 사용한다.

실행: python scripts/check_data.py
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.data import content_hash, paragraphs  # noqa: E402  서비스와 같은 규칙으로 검사한다

DATA = ROOT / "data"
ACTIONS = {"ACTION", "SILENT", "HOLD"}


def read(path):
    return path.read_text(encoding="utf-8")


def load_json(path):
    return json.loads(read(path))


def load_jsonl(path):
    return [json.loads(line) for line in read(path).splitlines() if line.strip()]


def career_paragraphs():
    """{"U1/P-03#2": 문단} 형태로 모든 경력 문단을 모은다."""
    found = {}
    for user_dir in sorted((DATA / "users").iterdir()):
        for path in [user_dir / "resume.md", *sorted((user_dir / "projects").glob("*.md"))]:
            for number, text in enumerate(paragraphs(read(path)), start=1):
                found[f"{user_dir.name}/{path.stem}#{number}"] = text
    return found


def main():
    errors = []

    def check(ok, message):
        if not ok:
            errors.append(message)

    career = career_paragraphs()
    users = {key.split("/")[0] for key in career}
    events = {e["event_id"]: e for e in load_json(DATA / "events.json")}
    applications = {(a["user_id"], a["job_id"]): a["status"] for a in load_json(DATA / "applications.json")}
    cases = load_jsonl(DATA / "eval" / "action_cases.jsonl")
    questions = load_jsonl(DATA / "eval" / "retrieval_questions.jsonl")
    scenarios = load_json(DATA / "eval" / "scenarios.json")

    def check_career(owner, ref, user, quote=None):
        check(ref in career, f"{owner}: 없는 경력 위치 {ref}")
        check(ref.startswith(user + "/"), f"{owner}: 다른 사용자의 경력 {ref}")
        if quote is not None:
            check(quote in career.get(ref, ""), f"{owner}: {ref}에 없는 인용 '{quote}'")

    def check_job(owner, cite):
        text = read(DATA / "jobs" / cite["job_id"] / f"v{cite['version']}.md")
        section = re.search(rf"^## {re.escape(cite['section'])}\n(.*?)(?=^## |\Z)", text, flags=re.S | re.M)
        check(bool(section) and cite["quote"] in section.group(1), f"{owner}: 공고에 없는 인용 '{cite['quote']}'")

    # 이벤트: 파일과 해시
    job_files = {p.relative_to(DATA).as_posix() for p in (DATA / "jobs").rglob("*.md")}
    postings = {e["file"] for e in events.values() if e.get("event_type", "NEW_POSTING") == "NEW_POSTING"}
    check(job_files == postings, "공고 파일과 이벤트 목록이 다름")
    hashes = {}
    for event in events.values():
        digest = content_hash(read(DATA / event["file"]))
        hashes[event["job_id"], event["version"]] = digest
        check(digest == event["content_hash"], f"{event['event_id']}: 해시가 다름")
    same = [pair for pair in hashes if list(hashes.values()).count(hashes[pair]) > 1]
    check(sorted(same) == [("JOB-001", 2), ("JOB-001", 3)], f"같은 내용이어야 하는 공고는 v2와 v3뿐: {same}")
    for event in events.values():  # 사건 3: 최근 공고 흐름 사건은 공고 이벤트 5건을 가리킨다
        window = event.get("window", [])
        check(len(window) == (5 if event.get("event_type") == "MARKET_TREND" else 0), f"{event['event_id']}: window는 공고 5건")
        for event_id in window:
            check(events.get(event_id, {}).get("event_type", "NEW_POSTING") == "NEW_POSTING" and event_id in events,
                  f"{event['event_id']}: window에 없는 공고 {event_id}")

    # 행동 사례
    for case in cases:
        name = case["case_id"]
        event = events.get(case["event_id"])
        check(event is not None, f"{name}: 없는 이벤트")
        check(case["expected_action"] in ACTIONS, f"{name}: 알 수 없는 행동")
        # 사건 5·8은 카드를 '서류 합격'으로 옮긴 뒤의 사건이라 그 상태로 시작한다. 관심 공고로 등록하지 않은 공고는 '미등록'(규칙 8). 나머지는 applications.json 그대로
        status = event.get("to") or ("서류 합격" if event.get("event_type") == "INTERVIEW_EVE" else None)
        check((status or applications.get((case["user_id"], event["job_id"]), "미등록")) == case["application_status"],
              f"{name}: 시작 지원 상태가 다름")
        for cite in case.get("job_citations", []):
            check_job(name, cite)
        for cite in case.get("career_citations", []) + case.get("misleading", []):
            check_career(name, cite["ref"], case["user_id"], cite["quote"])
        if case["expected_action"] == "ACTION" and case.get("expected_output") != "deadline_checklist":  # 사건 7 체크리스트는 경력을 인용하지 않는다
            check(bool(case.get("career_citations")), f"{name}: ACTION에는 경력 근거가 필요함")
    counts = Counter(case["expected_action"] for case in cases)
    check(counts == {"ACTION": 10, "SILENT": 11, "HOLD": 9}, f"행동 사례 수가 다름: {dict(counts)}")  # A01~A12 + 사건 3·5·6·8 8개 + 규칙 8·9 2개 + 사건 2 3개 + 사건 7 5개
    check({case["expected_rule"] for case in cases} == set(range(1, 10)), "판단 규칙 1~9 중 빠진 것이 있음")

    # 검색 질문
    for question in questions:
        for gold in question["gold"]:
            check_career(question["question_id"], gold["ref"], question["user_id"], gold["quote"])
    check(len(questions) == 20, f"검색 질문 수가 다름: {len(questions)}")

    # 시나리오
    check([s["scenario_id"] for s in scenarios] == [f"S0{n}" for n in range(1, 8)], "시나리오 S01~S07이 아님")
    for scenario in scenarios:
        check(scenario["user_id"] in users, f"{scenario['scenario_id']}: 없는 사용자")
        for step in scenario["steps"]:
            check("event_id" not in step or step["event_id"] in events, f"{scenario['scenario_id']}: 없는 이벤트")

    # ID 중복
    ids = [c["case_id"] for c in cases] + [q["question_id"] for q in questions]
    check(len(ids) == len(set(ids)), "중복된 사례 ID")

    per_user = Counter(key.split("/")[0] for key in career)
    others = Counter(e["event_type"] for e in events.values() if e.get("event_type", "NEW_POSTING") != "NEW_POSTING")
    print(f"공고 버전 {len(postings)}개, 다른 사건 {dict(others)}, 경력 문단 {len(career)}개 {dict(per_user)}")
    print(f"행동 사례 {len(cases)}개 {dict(counts)}, 검색 질문 {len(questions)}개, 시나리오 {len(scenarios)}개")
    if errors:
        print("\n".join(f"실패: {e}" for e in errors))
        return 1
    print("통과: 모든 인용, 해시, 참조가 맞습니다.")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
