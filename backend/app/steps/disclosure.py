"""다라. 사건 4 새 공시: 지원 중인 회사에 공시가 올라오면 면접 포인트를 준비할지 정한다.

노션 12/18 ① 판단 규칙
- 진행 중인 지원 건이 없는 회사의 공시(지원 포기·미등록·다른 회사) → SILENT
- 이미 이 공시로 만든 포인트가 승인 대기 중이거나 보냄 → SILENT
- 정정 공시이고 앞 공시와 숫자가 다름 → HOLD (확정될 때까지 기다린다)
- 지원 직무 키워드로 공시를 검색해 이 공시의 점수가 기준(RELEVANT_SCORE) 이상 → ACTION:
  공고 요건으로 내 경력 근거를 찾고(search), 팀장이 공시 면접 포인트를 쓴다(write)
- 그 외 → SILENT
모델 없이 규칙과 키워드 점수(BM25)로만 판단한다(같은 입력이면 늘 같은 결과).
"""
import re

from .. import data
from .. import search as finder
from ..contracts import UNREGISTERED, WITHDRAWN, State, decide
from .extract import read_facts
from .retry import company

# 지원 직무 키워드로 공시 문단을 찾았을 때 가장 높은 BM25 점수의 기준.
# 예제에서 관련 공시(D-001) 본문은 4.35, 무관 공시(D-002)는 0이라 그 사이로 정했다(머리말 줄은 점수에서 뺀다).
RELEVANT_SCORE = 3.0
CHANGE = re.compile(r"^(.+?):\s*정정 전\s*(.+?)\s*→\s*정정 후\s*(.+?)\s*$", flags=re.M)


def title(text: str) -> str:
    found = re.search(r"^#\s+(.+?)\s*$", text, flags=re.M)
    return found.group(1) if found else ""


def is_correction(text: str) -> bool:
    return title(text).startswith("[정정]") or bool(re.search(r"^- 공시 종류:.*정정", text, flags=re.M))


def corrected_numbers(text: str) -> list[str]:
    """'투자 금액: 정정 전 120억 원 → 정정 후 85억 원' 줄 중 값이 실제로 바뀐 것. ["투자 금액: 120억 원 → 85억 원"]"""
    return [f"{label.strip()}: {before} → {after}" for label, before, after in CHANGE.findall(text) if before != after]


def previous_id(text: str) -> str | None:
    """정정 공시의 '- 정정 대상: … (D-001)' 줄에서 앞 공시 번호를 뽑는다."""
    found = re.search(r"^- 정정 대상:.*\((D-\d+)\)", text, flags=re.M)
    return found.group(1) if found else None


def previous_exists(disclosure_id: str | None) -> bool:
    return bool(disclosure_id) and any((data.DATA / "disclosures").glob(f"{disclosure_id}_*.md"))


def header_count(text: str) -> int:
    """첫 '## ' 제목 앞의 머리말 문단(회사·공시일·공시 종류·관련 공고) 수. 근거와 요약에서는 본문 문단만 쓴다.
    '관련 공고: JOB-001' 줄로 관련 여부를 맞히면 안 되므로 머리말은 검색 점수에서도 뺀다."""
    head = re.split(r"^## ", text, maxsplit=1, flags=re.M)[0]
    return len(data.paragraphs(head))


def job_query(job_posting: str) -> list[str]:
    """공시를 찾을 지원 직무 키워드: 공고 제목 + 필수·우대 요건."""
    facts = read_facts(job_posting)
    return [q for q in [title(job_posting), *facts["required"], *facts["preferred"]] if q]


def relevance(state: State) -> list[dict]:
    """지원 직무 키워드마다 이 공시에서 가장 점수가 높은 문단. 점수 높은 순.
    RELEVANT_SCORE는 BM25 점수 기준이라 서버 검색 설정(SEARCH_METHOD=vector, 점수 0~1)과 상관없이 키워드 검색으로 고정한다."""
    prefix = f"disclosures/{state['disclosure_id']}#"
    skip = header_count(state["posting"])
    best = []
    for query in job_query(state["job_posting"]):
        hits = [hit for hit in finder.search_evidence(state["user_id"], query, ["disclosure"], k=50, method="keyword")
                if hit["ref"].startswith(prefix) and int(hit["ref"].rsplit("#", 1)[1]) > skip]
        if hits:
            top = max(hits, key=lambda hit: hit["score"])
            best.append({"query": query, "ref": top["ref"], "text": top["text"], "score": round(top["score"], 2)})
    return sorted(best, key=lambda row: -row["score"])


def disclosure(state: State) -> dict:
    text, status = state["posting"], state["application_status"]
    name = company(text)
    if status in (WITHDRAWN, UNREGISTERED) or name != company(state["job_posting"]):
        return decide("SILENT", 3, f"{name or '이 회사'}에 진행 중인 지원 건이 없어 공시를 처리하지 않습니다.", "DISCLOSURE_NOT_APPLIED")
    if state.get("disclosure_done"):
        return decide("SILENT", 1, "이 공시로 만든 면접 포인트가 이미 승인 대기 중이거나 저장됐습니다.", "SIGNAL_DUPLICATE")
    if is_correction(text):
        changes = corrected_numbers(text)
        if changes:
            prev = previous_id(text)
            where = f"앞 공시({prev})" if previous_exists(prev) else "앞 공시"
            reason = f"정정 공시라 {where}와 숫자가 다릅니다({'; '.join(changes)}). 내용이 확정될 때까지 판단을 보류합니다."
            return {**decide("HOLD", 5, reason, "DISCLOSURE_CONFLICT"), "missing": changes}
    matched = relevance(state)
    score = matched[0]["score"] if matched else 0.0
    if score < RELEVANT_SCORE:
        reason = f"지원 직무 키워드로 찾은 이 공시의 점수가 {score}로 기준({RELEVANT_SCORE})보다 낮아 관련 없는 공시로 봅니다."
        return decide("SILENT", 3, reason, "DISCLOSURE_UNRELATED")
    found = {"id": state["disclosure_id"], "title": title(text), "company": name, "score": score, "matched": matched}
    return {"facts": read_facts(state["job_posting"]), "disclosure": found}
