"""담당 A. 이전 버전과 비교하고 사용자의 선호를 보고, 처리할 필요가 없는 사건을 거른다(규칙 1~3, 8, 10)."""
import re

from langgraph.runtime import Runtime

from ..contracts import UNREGISTERED, WITHDRAWN, Deps, State, decide
from .meaning import same_job


def posting_title(posting: str) -> str:
    found = re.search(r"^# (.+?)\s*$", posting, flags=re.M)
    return found.group(1) if found else ""


def posting_duties(posting: str) -> list[str]:
    found = re.search(r"^## (?:담당 업무|주요 업무|하는 일)\s*\n(.*?)(?=^## |\Z)", posting, flags=re.S | re.M)
    return re.findall(r"^- (.+?)\s*$", found.group(1), flags=re.M) if found else []


def relevant(title: str, desired_roles: list[str]) -> bool:
    """공고 제목에 희망 직무가 들어 있으면 관련 있는 공고다. 띄어쓰기와 대소문자는 무시한다("데이터 분석" = "데이터분석가")."""
    compact = title.replace(" ", "").lower()
    return any(role.replace(" ", "").lower() in compact for role in desired_roles if role.strip())


def words_match(title: str, desired_roles: list[str]) -> bool:
    """희망 직무의 낱말이 떨어져 있어도 제목에 모두 있는지("모바일 UX" ← "모바일 앱 UX 디자이너")."""
    compact = title.replace(" ", "").lower()
    return any(words and all(word in compact for word in words) for words in (role.lower().split() for role in desired_roles))


def compare(state: State, runtime: Runtime[Deps]) -> dict:
    history = state["history"]
    version = state["version"]
    for past in history:
        if past["application_status"] != state["application_status"]:
            continue  # 지원 상태가 바뀌었으면 같은 버전도 다시 처리한다
        if past["version"] == version:
            return decide("SILENT", 1, f"이미 처리한 버전(v{version})입니다.", "DUPLICATE_EVENT")
        if past["content_hash"] == state["content_hash"]:
            return decide("SILENT", 1, f"이전 버전(v{past['version']})과 내용이 같은 재게시입니다.", "DUPLICATE_EVENT")
    newest = max((past["version"] for past in history), default=0)
    if newest > version:
        return decide("SILENT", 2, f"더 새로운 버전(v{newest})을 이미 처리했습니다.", "STALE_VERSION")
    if state["application_status"] == WITHDRAWN:
        return decide("SILENT", 3, "지원을 포기한 공고입니다.", "NO_ACTION_NEEDED")
    if state.get("muted"):
        return decide("SILENT", 10, "그만 알려 달라고 하신 공고입니다.", "USER_MUTED")
    # 관심 공고로 등록한 공고는 사용자가 이미 골랐으므로 희망 직무와 견주지 않는다.
    title = posting_title(state["posting"])
    roles = state.get("desired_roles", [])
    if state["application_status"] == UNREGISTERED:
        same = same_job(runtime.context.judge, title, posting_duties(state["posting"]), roles)  # EVIDENCE_JUDGE=1일 때만 묻는다
        if same is None:  # AI에게 물을 수 없으면 글자로 견준다
            same = relevant(title, roles) or words_match(title, roles)
        if same:
            return {}
        wanted = ", ".join(roles) or "없음"
        return decide("SILENT", 8, f"관심 공고로 등록하지 않았고, 희망 직무({wanted})와 관련 없는 공고입니다: {title}", "NOT_RELEVANT")
    return {}
