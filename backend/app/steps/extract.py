"""담당 A. 공고에서 요건과 마감을 뽑고, 실제로 바뀐 내용이 있는지 본다(규칙 4~5)."""
import re

from ..contracts import Facts, State, decide


def read_facts(posting: str) -> Facts:
    """임시 구현: 예시 공고의 제목 구조("## 필수 요건")만 읽는다.

    TODO(A): 형식이 다른 공고도 읽도록 모델의 구조화된 출력으로 바꾼다.
    - 뽑은 문장이 원문에 그대로 있는지 확인하고, 없으면 버린다.
    - 게시일, 입사 예정일, 결과 안내일을 마감일로 읽지 않는다(JOB-002).
    """
    def bullets(section: str) -> list[str]:
        found = re.search(rf"^## {section}\s*\n(.*?)(?=^## |\Z)", posting, flags=re.S | re.M)
        return re.findall(r"^- (.+?)\s*$", found.group(1), flags=re.M) if found else []

    line = re.search(r"^- 접수 마감:\s*(.+?)\s*$", posting, flags=re.M)
    value = line.group(1) if line else ""
    kind = "rolling" if "상시" in value else "date" if re.search(r"\d{4}-\d{2}-\d{2}", value) else "missing"
    return {
        "deadline": {"kind": kind, "value": value},
        "required": bullets("필수 요건"),
        "preferred": bullets("우대 요건"),
    }


def same_facts(before: Facts, after: Facts) -> bool:
    """임시 구현: 글자가 완전히 같을 때만 같다고 본다.

    TODO(A): "SQL 실무 경험"과 "실무에서 SQL을 사용한 경험"처럼 표현만 다른 경우를 같다고 판단한다(A08).
    """
    return before == after


def extract(state: State) -> dict:
    facts = read_facts(state["posting"])
    past = [
        row for row in state["history"]
        if row["facts"] and row["application_status"] == state["application_status"]
    ]
    if past and same_facts(past[-1]["facts"], facts):
        return {"facts": facts} | decide("SILENT", 4, f"이전 버전(v{past[-1]['version']})과 요건, 마감이 같습니다.", "NO_ACTION_NEEDED")

    missing = []
    if facts["deadline"]["kind"] == "missing":
        missing.append("마감 안내")
    if not facts["required"]:
        missing.append("필수 요건")
    if missing:
        return {"facts": facts, "missing": missing} | decide(
            "HOLD", 5, f"공고 원문에서 찾을 수 없습니다: {', '.join(missing)}", "MISSING_REQUIRED_INFO"
        )
    return {"facts": facts}
