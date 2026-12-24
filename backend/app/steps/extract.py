"""담당 A. 공고에서 요건과 마감을 뽑고, 접수가 끝났는지(규칙 9), 실제로 바뀐 내용이 있는지 본다(규칙 4~5)."""
import re

from langchain_core.language_models import BaseChatModel
from langgraph.runtime import Runtime

from ..contracts import Deps, Facts, State, decide
from .meaning import same_requirements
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


def closed_reason(posting: str, facts: Facts, received_at: str) -> str | None:
    """접수가 끝난 공고면 그 근거를 돌려준다(규칙 9).

    공고의 '모집 상태' 줄에 마감·종료가 적혀 있거나, 접수 마감일이 사건이 도착한 날보다 앞서면 끝난 공고다.
    오늘 날짜가 아니라 사건이 도착한 날과 비교한다. 그래서 같은 사건은 언제 다시 재생해도 결과가 같다.
    마감일 당일에 도착한 공고는 아직 접수 중으로 본다.
    """
    status = re.search(r"^- 모집 상태:\s*(.+?)\s*$", posting, flags=re.M)
    if status and re.search(r"마감|종료", status.group(1)):
        return f"공고에 '모집 상태: {status.group(1)}'이 적혀 있습니다."
    if facts["deadline"]["kind"] == "date" and received_at:
        deadline = re.search(r"\d{4}-\d{2}-\d{2}", facts["deadline"]["value"]).group(0)
        arrived = received_at[:10]
        if deadline < arrived:
            return f"접수 마감일({deadline})이 공고가 도착한 날({arrived})보다 앞섭니다."
    return None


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
    한계: 긴 쪽에만 있는 말(예: "~는 없어도 됩니다", "영문 계약서")은 보지 않는다. 다른 낱말로 다시 쓴 요건은 다르다고 본다.
    배포 서버에서는 AI가 뜻으로 견준다(unchanged).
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


def unchanged(judge: BaseChatModel | None, before: Facts, after: Facts) -> bool:
    """이전 버전과 뜻이 같은 공고인지. AI(EVIDENCE_JUDGE=1)가 답하면 그 답을, 물을 수 없으면 낱말 규칙(same_facts)을 쓴다."""
    asked = same_requirements(judge, before, after)
    return same_facts(before, after) if asked is None else asked


def extract(state: State, runtime: Runtime[Deps]) -> dict:
    facts = read_facts(state["posting"])
    # 접수가 끝났으면 요건이 같든 다르든 할 일이 없다. 그래서 규칙 4보다 먼저 본다.
    closed = closed_reason(state["posting"], facts, state.get("received_at", ""))
    if closed:
        return {"facts": facts} | decide("SILENT", 9, f"접수가 끝난 공고입니다. {closed}", "POSTING_CLOSED")
    past = [
        row for row in state["history"]
        if row["facts"] and row["application_status"] == state["application_status"]
    ]
    if past and unchanged(runtime.context.judge, past[-1]["facts"], facts):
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
