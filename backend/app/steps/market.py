"""담당 B. 사건 3 숨은 강점: 최근 공고 5건의 필수 요건에서 자주 나온 경험이 경력기술서 뒤쪽에 묻혀 있는지 본다.

- 공고 5건은 사건(MARKET_TREND)의 window에 적힌 공고 버전이다. 새 공고가 5건 쌓일 때마다 사건 하나가 온다.
- 경험 이름은 SKILLS 표로 센다. 공고 쪽 표현과 경력 쪽 표현이 달라서(예: 'A/B 테스트' ↔ '두 그룹으로 나눠') 표에 같이 적는다.
  모델은 쓰지 않는다. 그래서 모델 없는 배포 서버에서도 같은 판단이 나온다.
- 5건 중 3건 이상 나온 경험만 '자주 나온 경험'으로 본다.
- 판단 (노션 12/18 '3. 숨은 강점'):
  그 경험이 내 경력에 있는데 경력기술서 '주요 업무'의 3번째 이후에 있거나 아예 없으면 ACTION(MARKET_BURIED),
  이미 1~2번째면 SILENT(MARKET_ALREADY_FRONT), 경력에 없으면 SILENT(MARKET_NOT_IN_CAREER),
  그 프로젝트에 성과 수치나 역할이 없으면 HOLD(MARKET_PROOF_MISSING).
- ACTION이면 프로젝트 순서를 바꾼 '주요 업무' 수정안과 이유(공고 몇 건 중 몇 건, 출처)를 만든다.
  승인하면 모의 발송함에 남기고 다음 판단부터 그 프로젝트를 앞쪽으로 본다. 실제 경력기술서 파일은 고치지 않는다.
"""
import json
import re

from .sources import evidence_refs, with_sources
from .. import data
from ..contracts import Draft, Evidence, State, decide
from .consistency import numbers
from .extract import read_facts

WINDOW = 5  # 최근 공고 몇 건을 보는지
MIN_HITS = 3  # 몇 건 이상 나와야 '자주 나온 경험'인지
FRONT = 2  # '주요 업무'에서 몇 번째까지를 앞쪽으로 보는지

# 경험 이름: (공고 필수 요건에서 찾는 표현, 경력 기록에서 찾는 표현)
SKILLS: dict[str, tuple[str, str]] = {
    "A/B 테스트": (r"A/B ?테스트", r"A/B|두 그룹|실험"),
    "SQL": (r"SQL", r"SQL"),
    "Python": (r"Python|파이썬", r"Python|파이썬"),
    "로그 분석": (r"로그", r"(?<!프)로그|방문 기록"),  # '프로그램'의 '로그'는 빼고 센다
    "대시보드": (r"대시보드", r"대시보드|Looker Studio"),
}


def window_postings(event_ids: list[str]) -> list[dict]:
    """사건이 가리키는 공고들의 회사·직무·필수 요건."""
    rows = []
    for event_id in event_ids:
        event = data.events()[event_id]
        text = data.posting(event["job_id"], event["version"])
        company = re.search(r"^- 회사: ([^(\n]+)", text, flags=re.M)
        rows.append({
            "event_id": event_id, "job_id": event["job_id"], "version": event["version"],
            "company": company.group(1).strip() if company else "", "title": text.splitlines()[0].lstrip("# ").strip(),
            "required": read_facts(text)["required"], "paragraphs": data.paragraphs(text),
        })
    return rows


def trends(postings: list[dict]) -> list[dict]:
    """경험마다 몇 건의 필수 요건에 나왔는지. MIN_HITS 이상만, 많이 나온 순서로."""
    found = []
    for skill, (in_posting, _) in SKILLS.items():
        quotes = []
        for row in postings:
            line = next((item for item in row["required"] if re.search(in_posting, item)), None)
            if line:
                number = row["paragraphs"].index(line) + 1 if line in row["paragraphs"] else 0
                quotes.append({"ref": f"{row['job_id']}/v{row['version']}#{number}", "company": row["company"],
                               "title": row["title"], "text": line})
        if len(quotes) >= MIN_HITS:
            found.append({"skill": skill, "hits": len(quotes), "quotes": quotes})
    return sorted(found, key=lambda item: -item["hits"])


def work_items(resume: str) -> list[str]:
    """경력기술서 '주요 업무' 목록. 이 순서를 프로젝트 순서로 본다."""
    section = re.search(r"^## 주요 업무\s*\n(.*?)(?=^## |\Z)", resume, flags=re.S | re.M)
    return [line[2:].strip() for line in (section.group(1) if section else "").splitlines() if line.startswith("- ")]


def same_project(item: str, title: str) -> bool:
    """'주요 업무' 한 줄이 이 프로젝트인지. 제목 낱말의 3/4 이상이 들어 있으면 같은 프로젝트로 본다.
    예) '상품 후기 분류 기준 정리' ↔ '상품 후기 주제 분류'(4낱말 중 3개)"""
    words = title.split()
    return sum(word in item for word in words) * 4 >= len(words) * 3


def position(items: list[str], title: str) -> int | None:
    """'주요 업무'에서 몇 번째인지(1부터). 없으면 None."""
    return next((index for index, item in enumerate(items, start=1) if same_project(item, title)), None)


def move_first(items: list[str], title: str) -> list[str]:
    """그 프로젝트를 맨 앞으로. 목록에 없으면 프로젝트 이름으로 맨 앞에 넣는다."""
    at = position(items, title)
    head = items[at - 1] if at else title
    return [head, *(item for index, item in enumerate(items, start=1) if index != at)]


def analyze(postings: list[dict], resume: str, projects: list[dict], moved: list[str] = ()) -> dict:
    """모델 없이 계산하는 순수 함수. moved: 앞서 승인해서 앞으로 올린 프로젝트 이름(먼저 올린 것부터)."""
    items = work_items(resume)
    for title in moved:
        items = move_first(items, title)
    top = trends(postings)
    base = {"window": [row["event_id"] for row in postings], "trends": [{"skill": t["skill"], "hits": t["hits"]} for t in top],
            "before": items}
    if not top:
        return {**base, "code": "MARKET_NO_TREND"}
    in_career = False
    for trend in top:
        pattern = SKILLS[trend["skill"]][1]
        matches = [p for p in projects if re.search(pattern, f"{p['title']}\n{p['text']}")]
        if not matches:
            continue
        in_career = True
        places = {p["id"]: position(items, p["title"]) for p in matches}
        if any(at is not None and at <= FRONT for at in places.values()):
            continue
        # 근거가 가장 많은 프로젝트: 성과 수치와 역할이 있는 것, 수치가 많은 것 순서
        pick = max(matches, key=lambda p: (bool(numbers(p["text"])) and bool(p["role"]), len(numbers(p["text"]))))
        lacking = [label for label, ok in (("성과 수치", numbers(pick["text"])), ("역할", pick["role"])) if not ok]
        found = {
            **base, **trend, "total": len(postings), "pattern": pattern,
            "project": {"id": pick["id"], "title": pick["title"], "role": pick["role"]},
            "from": places[pick["id"]], "after": move_first(items, pick["title"]),
        }
        return {**found, "code": "MARKET_PROOF_MISSING", "lacking": lacking} if lacking else {**found, "code": "MARKET_BURIED"}
    return {**base, "code": "MARKET_ALREADY_FRONT" if in_career else "MARKET_NOT_IN_CAREER"}


def proof(user_id: str, found: dict) -> list[Evidence]:
    """고른 프로젝트에서 그 경험과 성과 수치가 나오는 문단."""
    rows = [row for row in data.career(user_id) if row["ref"].startswith(f"{user_id}/{found['project']['id']}#")]
    picked = [row for row in rows if re.search(found["pattern"], row["text"]) or numbers(row["text"])]
    return [Evidence(ref=row["ref"], title=row["title"], text=row["text"], score=1.0) for row in picked or rows[:1]]


def market(state: State) -> dict:
    user_id = state["user_id"]
    prior = state.get("market_prior") or {}
    if prior.get("pending"):
        return decide("SILENT", 1, "같은 공고 흐름으로 만든 순서 수정안이 이미 승인을 기다리고 있습니다.", "SIGNAL_DUPLICATE")
    postings = window_postings(data.events()[state["event_id"]]["window"][:WINDOW])
    found = analyze(postings, data.resume(user_id), data.projects(user_id), prior.get("moved", []))
    total, code = len(postings), found["code"]
    summary = ", ".join(f"{t['skill']} {t['hits']}/{total}" for t in found["trends"]) or "없음"
    if code == "MARKET_NO_TREND":
        return {**decide("SILENT", 4, f"최근 공고 {total}건에서 {MIN_HITS}건 이상 나온 경험이 없습니다.", code), "market": found}
    if code == "MARKET_NOT_IN_CAREER":
        reason = f"자주 나온 경험({summary})이 등록된 경력에 없습니다. 숨은 강점이 아니라 보완할 역량입니다."
        return {**decide("SILENT", 4, reason, code), "market": found}
    if code == "MARKET_ALREADY_FRONT":
        reason = f"자주 나온 경험({summary})이 이미 경력기술서 '주요 업무' 앞쪽에 있습니다."
        return {**decide("SILENT", 4, reason, code), "market": found}
    title, skill, hits = found["project"]["title"], found["skill"], found["hits"]
    evidence = {f"{skill} ({hits}/{total}건)": proof(user_id, found)}
    if code == "MARKET_PROOF_MISSING":
        lacking = "·".join(found["lacking"])
        reason = f"'{title}'은(는) 요즘 '{skill}' 요건({hits}/{total}건)과 맞지만 '{lacking}' 항목이 비어 있어 앞으로 올리기 전에 확인이 필요합니다."
        return {**decide("HOLD", 6, reason, code), "market": found, "evidence": evidence,
                "missing": [f"{title}: {label}" for label in found["lacking"]]}
    where = f"{found['from']}번째에 있어" if found["from"] else "없어"
    reason = f"최근 공고 {total}건 중 {hits}건이 필수 요건으로 '{skill}'을(를) 찾는데, '{title}'이(가) 경력기술서 '주요 업무'에 {where} 맨 앞으로 올리는 수정안을 만들었습니다."
    return {**decide("ACTION", 7, reason, code), "market": found, "evidence": evidence,
            "draft": draft(state, found, evidence, total)}


def draft(state: State, found: dict, evidence: dict[str, list[Evidence]], total: int) -> Draft:
    skill, project = found["skill"], found["project"]
    lines = [
        f"# 숨은 강점: {skill}",
        "",
        f"최근 관심 직무 공고 {total}건 중 {found['hits']}건이 필수 요건으로 '{skill}'을(를) 찾아요.",
        *(f"- {q['company']} · {q['title']}: \"{q['text']}\" [{q['ref']}]" for q in found["quotes"]),
        "",
        "## 내 경력에서 찾은 경험",
        f"'{project['title']}' (역할: {project['role']})",
        *(f"- {row['text']} [{row['ref']}]" for rows in evidence.values() for row in rows),
        "",
        "## 경력기술서 '주요 업무' 순서 수정안",
        f"지금 위치: {str(found['from']) + '번째' if found['from'] else '목록에 없음'} → 수정 후: 1번째",
        "",
        "수정 전",
        *(f"{index}. {item}" for index, item in enumerate(found["before"], start=1)),
        "",
        "수정 후",
        *(f"{index}. {item}" for index, item in enumerate(found["after"], start=1)),
        "",
        "승인하면 수정안을 모의 발송함에 남겨요. 실제 경력기술서 파일은 바꾸지 않아요.",
    ]
    return Draft(
        kind="resume_revision", made_by="template", recipient=f"{state['user_id'].lower()}@example.com",
        subject=f"[숨은 강점] 경력기술서 '{project['title']}' 앞으로 올리기",
        body=with_sources("\n".join(lines), state["user_id"], evidence_refs(evidence)),  # 서버가 만드는 출처 절
        files={"/work/market.json": json.dumps(found, ensure_ascii=False, indent=2)},
    )
