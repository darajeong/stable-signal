"""담당 A. 공고에서 요건과 마감을 뽑고, 실제로 바뀐 내용이 있는지 본다(규칙 4~5)."""
import re

from ..contracts import Facts, State, decide
from .search import tokens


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
    """마감이 같고, 필수·우대 요건이 표현만 다를 뿐 하나씩 짝지어지면 같다고 본다(A08).

    "SQL 실무 경험"과 "실무에서 SQL을 사용한 경험"은 같고, "SQL 사용 경험"이 우대에서 필수로 옮겨 가거나
    "경력 2년"이 "경력 3년"으로 바뀌면 다르다. 모델 없이 규칙으로만 판단한다(같은 입력이면 늘 같은 결과).
    """
    if before["deadline"] != after["deadline"]:
        return False
    return all(_same_items(before[key], after[key]) for key in ("required", "preferred"))


def _same_items(before: list[str], after: list[str]) -> bool:
    """요건 목록이 순서와 상관없이 하나씩 같은 뜻으로 짝지어지는지 본다."""
    if len(before) != len(after):
        return False
    left = list(after)
    for item in before:
        match = next((other for other in left if _same_requirement(item, other)), None)
        if match is None:
            return False
        left.remove(match)
    return True


def _same_requirement(a: str, b: str) -> bool:
    """숫자·영문 낱말이 모두 같고, 짧은 쪽의 한글 낱말이 긴 쪽에 모두 들어 있으면 같은 요건이다.

    한글은 두 글자씩 잘라 비교한다(검색과 같은 tokens). 조사·어미가 붙어도("구축 경험" → "구축한 경험") 짝이 맞고,
    낱말이 바뀌면("구축 경험" → "운영 경험") 짝이 안 맞는다.
    한계: 긴 쪽에만 있는 말(예: "~는 없어도 됩니다")은 보지 않는다. 그런 공고가 생기면 모델 판단으로 바꾼다.
    """
    if a.strip() == b.strip():
        return True
    if _exact_words(a) != _exact_words(b):
        return False
    words_a, words_b = set(tokens(a)), set(tokens(b))
    small, large = sorted((words_a, words_b), key=len)
    return bool(small) and small <= large


def _exact_words(text: str) -> set[str]:
    """숫자와 영문 낱말(SQL, Python, 2 등). 이것이 다르면 뜻이 다른 요건이다."""
    return set(re.findall(r"[a-z0-9]+", text.lower()))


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
