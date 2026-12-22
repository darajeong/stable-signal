"""담당 A. 이전 버전과 비교하고 사용자의 선호를 보고, 처리할 필요가 없는 사건을 거른다(규칙 1~3, 8, 10)."""
import re

from ..contracts import UNREGISTERED, WITHDRAWN, State, decide


def posting_title(posting: str) -> str:
    found = re.search(r"^# (.+?)\s*$", posting, flags=re.M)
    return found.group(1) if found else ""


def relevant(title: str, desired_roles: list[str]) -> bool:
    """공고 제목에 희망 직무가 들어 있으면 관련 있는 공고다. 띄어쓰기는 무시한다("데이터 분석" = "데이터분석가")."""
    compact = title.replace(" ", "")
    return any(role.replace(" ", "") in compact for role in desired_roles if role.strip())


def compare(state: State) -> dict:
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
    if state["application_status"] == UNREGISTERED and not relevant(title, roles):
        wanted = ", ".join(roles) or "없음"
        return decide("SILENT", 8, f"관심 공고로 등록하지 않았고, 희망 직무({wanted})와 관련 없는 공고입니다: {title}", "NOT_RELEVANT")
    return {}
