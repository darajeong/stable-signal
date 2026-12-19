"""이력서 회사·기간 줄의 근무 기간 계산(규칙, 12/19 하네스).

에이전트는 오늘 날짜를 모른다. 그래서 "2024-03 ~ 재직 중"을 보고 '경력 2년 이상'을 채웠는지 판단하지 못하고
"자료만으로는 2년 이상인지 확인할 수 없다"고 자기 경력을 낮춰 썼다(12/19 측정, 21실행 중 13문장).
기준일(사건을 받은 날)로 서버가 기간을 계산해 이력서 줄 끝에 붙여 준다. 모델에게 날짜 계산을 맡기지 않는다.
"""
import re

PERIOD = re.compile(r"(\d{4})-(\d{2})\s*~\s*(?:(\d{4})-(\d{2})|재직\s*중)")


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


def with_tenure(text: str, today: str) -> str:
    extra = tenure(text, today)
    return f"{text} {extra}" if extra else text
