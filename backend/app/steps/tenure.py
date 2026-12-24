"""이력서 회사·기간 줄의 근무 기간 계산(규칙, 12/19 하네스).

에이전트는 오늘 날짜를 모른다. 그래서 "2024-03 ~ 재직 중"을 보고 '경력 2년 이상'을 채웠는지 판단하지 못하고
"자료만으로는 2년 이상인지 확인할 수 없다"고 자기 경력을 낮춰 썼다(12/19 측정, 21실행 중 13문장).
기준일(사건을 받은 날)로 서버가 기간을 계산해 이력서 줄 끝에 붙여 준다. 모델에게 날짜 계산을 맡기지 않는다.

12/24 독립 평가: '경력 12년 이상' 요건이 5년 일한 사람의 회사·기간 줄로 통과했다(0/8). 같은 계산으로 요건의 햇수와 견준다.
"""
import re

PERIOD = re.compile(r"(\d{4})[-.](\d{2})\s*~\s*(?:(\d{4})[-.](\d{2})|재직\s*중|현재)")
# 요건이 바라는 가장 짧은 경력: '3년 이상', '3~7년', '3년차', '1년 6개월 이상'. '4년제', '2024년'은 경력 햇수가 아니다.
NEEDED = re.compile(r"(?<![\d.~\-–∼])(\d{1,2})\s*(?:년\s*)?(?:[~\-–∼]\s*\d{1,2}\s*)?년(?!제|도|\s*(?:이내|이하|미만|안에|내에|간격|전))(?:\s*(\d{1,2})\s*개월)?")


def as_of(state: dict) -> str:
    """기준일: 사건을 받은 날(YYYY-MM-DD). 없으면 빈 값(기간을 붙이지 않는다)."""
    found = re.match(r"\d{4}-\d{2}-\d{2}", state.get("received_at") or "")
    return found.group(0) if found else ""


def tenure(text: str, today: str) -> str:
    """'예시리테일, 데이터 분석 담당, 2024-03 ~ 재직 중' → '(2026-12-16 기준 근무 2년 9개월)'. 기간 줄이 아니면 빈 값."""
    found = PERIOD.search(text)
    if not found or not today:
        return ""
    start = int(found.group(1)) * 12 + int(found.group(2))
    if found.group(3):  # 끝난 경력은 시작 달과 끝 달을 모두 센다(2022-09 ~ 2024-02 = 18개월)
        months = int(found.group(3)) * 12 + int(found.group(4)) - start + 1
        label = "근무"
    else:
        year, month = int(today[:4]), int(today[5:7])
        months = year * 12 + month - start
        label = f"{today} 기준 근무"
    if months <= 0:
        return ""
    years, rest = divmod(months, 12)
    return f"({label} {years}년 {rest}개월)" if years else f"({label} {rest}개월)"


def worked(text: str, today: str) -> set[int] | None:
    """기간 줄이 가리키는 달들(연×12+월). 겹친 회사의 달을 두 번 세지 않으려고 집합으로 준다. 셀 수 없으면 None."""
    found = PERIOD.search(text)
    if not found or not (found.group(3) or today):
        return None
    start = int(found.group(1)) * 12 + int(found.group(2))
    end = int(found.group(3)) * 12 + int(found.group(4)) + 1 if found.group(3) else int(today[:4]) * 12 + int(today[5:7])
    return set(range(start, end))


def needed_months(requirement: str) -> int | None:
    """요건이 바라는 가장 짧은 경력(달). '경력 3년 이상' → 36. 햇수를 정하지 않은 요건은 None."""
    if re.search(r"최근\s*\d+\s*년", requirement):
        return None  # '최근 3년 안의 경험'은 경력 길이가 아니다
    found = NEEDED.search(requirement)
    return int(found.group(1)) * 12 + int(found.group(2) or 0) if found else None


def spell(months: int) -> str:
    """64 → '5년 4개월'"""
    years, rest = divmod(months, 12)
    return " ".join(part for part in (f"{years}년" if years else "", f"{rest}개월" if rest or not years else "") if part)


def with_tenure(text: str, today: str) -> str:
    extra = tenure(text, today)
    return f"{text} {extra}" if extra else text
