"""형준. 사건 5 서류 합격: 지원 상태가 '서류 합격'으로 바뀌면 면접 패키지를 준비할지 정한다.

노션 12/18 판단 규칙
- 이미 면접 패키지 있음 → SILENT
- 면접 일정·형식이 비어 있음 → HOLD (빠진 정보를 알려 준다)
- 그 외 → ACTION: 공고 요건을 뽑아 경력 근거를 찾고(search), 팀장이 면접 패키지를 쓴다(write)
"""
from ..contracts import DOC_PASSED, State, decide
from .extract import read_facts

INTERVIEW_FIELDS = {"date": "면접 일정", "format": "면접 형식"}


def missing_interview_info(interview: dict | None) -> list[str]:
    """면접 정보에서 비어 있는 항목 이름"""
    interview = interview or {}
    return [label for key, label in INTERVIEW_FIELDS.items() if not str(interview.get(key) or "").strip()]


def stage(state: State) -> dict:
    status = state["application_status"]
    if status != DOC_PASSED:
        return decide("SILENT", 3, f"지원 상태가 '{status}'라 면접 준비가 필요하지 않습니다.", "NO_ACTION_NEEDED")
    if state.get("prepared"):
        return decide("SILENT", 1, "이 지원 건의 면접 패키지를 이미 만들었습니다.", "INTERVIEW_PACKAGE_READY")
    missing = missing_interview_info(state.get("interview"))
    if missing:
        reason = f"면접 정보가 비어 있습니다: {', '.join(missing)}. 안내를 받으면 입력해 주세요."
        return {**decide("HOLD", 5, reason, "INTERVIEW_INFO_MISSING"), "missing": missing}
    return {"facts": read_facts(state["posting"])}
