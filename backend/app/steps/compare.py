"""담당 A. 이전 버전과 비교해 처리할 필요가 없는 사건을 거른다(규칙 1~3)."""
from ..contracts import WITHDRAWN, State, decide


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
    return {}
