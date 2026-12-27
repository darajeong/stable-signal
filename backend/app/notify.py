"""슬랙 시연 채널 알림(웹훅). 노션 '9. 알림 정책'을 따른다.

- AI가 준비를 마쳤을 때(ACTION) 본인에게 도움 되는 소식 6가지만 1건씩 보낸다: 새 공고, 공고 조건 변경, 재도전, 마감 임박, 서류 합격, 면접 전날.
- 공고에 맞춘 지원서 수정안을 승인하면 '지원서가 완성됐어요'(조건 변경이면 '새 조건에 맞게 고쳤어요') 1건을 더 보낸다.
  SILENT·HOLD와 나머지 사건, 다른 승인·거절은 알리지 않는다(12/22 팀 결정). 결과물을 밖으로 보내는 일은 지금처럼 승인 뒤에만 한다.
- 팀 시연 키(X-Demo-Key)가 서버의 DEMO_KEY와 같은 요청만 보낸다. 공개 체험 게스트에게는 보내지 않는다.
- 실패해도 실행 결과는 그대로다. 실패 이유만 실행 기록(result.slack)에 남기고 다시 보내지 않는다.
  주소가 깨진 경우(InvalidURL)처럼 어떤 예외가 나도 실행이 '처리 중'에 멈추지 않게 이유로 바꿔 돌려준다.
- 웹훅 주소는 비밀번호처럼 다룬다: 로그·응답·실행 기록·LangSmith에 남기지 않는다.
- 메시지에는 받는 주소, 메일 제목과 본문, 경력 내용을 넣지 않는다. 이름은 예제 사용자만 넣는다.
"""
import hmac
import logging
import re

import httpx

from .config import Settings

# httpx는 INFO 로그에 요청 주소를 그대로 적는다. 웹훅 주소가 서버 로그에 남지 않게 막는다.
logging.getLogger("httpx").setLevel(logging.WARNING)


def is_demo_request(settings: Settings, demo_key: str | None) -> bool:
    return bool(settings.demo_key and demo_key and hmac.compare_digest(settings.demo_key.encode(), demo_key.encode()))


def slack_ready(settings: Settings) -> bool:
    return settings.slack_enabled and settings.slack_webhook_url.startswith("https://hooks.slack.com/")


def check(settings: Settings, demo_key: str | None) -> dict:
    """데모 화면이 슬랙이 안 가는 이유를 보여 주는 데 쓴다. 키가 맞을 때만 슬랙 설정 상태를 알려 주고, 값은 돌려주지 않는다."""
    if not is_demo_request(settings, demo_key):
        return {"key": False, "slack": None}
    if not settings.slack_enabled:
        return {"key": True, "slack": "off"}
    return {"key": True, "slack": "ready" if slack_ready(settings) else "address"}


# 예제 사용자 이름(화면의 src/mocks/users.ts와 같다). 로그인한 사람의 이름은 슬랙에 넣지 않는다.
NAMES = {"U1": "다라", "U2": "형준", "U3": "지훈", "U4": "서윤"}


def hiring(title: str) -> str:
    """공고 제목 → '데이터 분석가를 모집해요.' 한글로 끝나지 않으면 조사를 고를 수 없어 다르게 쓴다."""
    job = re.sub(r"\s*채용(?:\s*\([^)]*\))?\s*$", "", title).strip()
    if not job:
        return "새로운 채용 공고가 나왔어요."
    if not "가" <= job[-1] <= "힣":
        return f"{job} 채용 공고가 나왔어요."
    return f"{job}{'을' if (ord(job[-1]) - ord('가')) % 28 else '를'} 모집해요."


def _subject(word: str) -> str:
    """이/가를 붙인다. 한글로 끝나지 않으면 조사를 고를 수 없어 '항목이'로 이어 쓴다."""
    if not "가" <= word[-1] <= "힣":
        return f"{word} 항목이"
    return word + ("이" if (ord(word[-1]) - ord("가")) % 28 else "가")


def changed(changes: list[dict]) -> str:
    """공고에서 달라진 점(steps/draft_check.posting_changes, 규칙으로 계산)을 한 문장으로. 필수 요건과 마감을 먼저 말한다."""
    now_required = [c["after"].strip() for c in changes if c["kind"] in ("우대 → 필수", "필수 추가")]
    deadline = next((c["after"] for c in changes if c["kind"] == "마감 바뀜"), None)
    parts = []  # (이어질 때, 끝날 때)
    if len(now_required) == 1 and len(now_required[0]) <= 30:
        parts.append((f"{_subject(now_required[0])} 필수가 되고", f"{_subject(now_required[0])} 필수가 됐어요"))
    elif now_required or any("필수" in c["kind"] for c in changes):
        parts.append(("필수 요건이 달라지고", "필수 요건이 달라졌어요"))
    if deadline is not None:
        day = re.search(r"\d{4}-(\d{2})-(\d{2})", deadline)
        text = f"마감이 {int(day[1])}월 {int(day[2])}일로 바뀌었어요" if day else "마감 안내가 바뀌었어요"
        parts.append((text, text))
    if not parts:
        return "우대 요건이 달라졌어요."
    return ", ".join([p[0] for p in parts[:-1]] + [parts[-1][1]]) + "."


CHANGE_NAMES = {
    "마감 바뀜": "마감", "우대 → 필수": "우대에서 필수로", "필수 추가": "새 필수 요건", "필수 요건 바뀜": "필수 요건", "필수 삭제": "빠진 필수 요건",
    "필수 → 우대": "필수에서 우대로", "우대 추가": "새 우대 요건", "우대 요건 바뀜": "우대 요건", "우대 삭제": "빠진 우대 요건",
}


def _short(kind: str, value: str | None) -> str:
    if kind != "마감 바뀜":
        return " ".join((value or "").split())[:120]
    day = re.search(r"\d{4}-(\d{2})-(\d{2})", value or "")
    return f"{int(day[1])}월 {int(day[2])}일" if day else "상시채용" if (value or "").startswith("상시") else "적혀 있지 않음"


def change_lines(changes: list[dict]) -> list[str]:
    """달라진 점을 한 줄씩. 마감과 필수 요건부터. '마감: 12월 31일 → 1월 10일'"""
    order = list(CHANGE_NAMES)
    lines = []
    for change in sorted(changes, key=lambda c: order.index(c["kind"]) if c["kind"] in order else len(order)):
        kind = change["kind"]
        before, after = _short(kind, change["before"]), _short(kind, change["after"])
        both = kind.endswith("바뀜")  # 옮겨 가거나 생기거나 빠진 것은 한쪽만 적어도 뜻이 통한다
        lines.append(f"{CHANGE_NAMES.get(kind, kind)}: " + (f"{before} → {after}" if both else after or before))
    return lines


def left_text(left: int) -> str:
    return "오늘 마감이에요" if left == 0 else f"마감까지 {left}일 남았어요"


# 두 줄 문구. 데모 사건(아래)과 매일 아침 자동 알림(daily.py)이 같이 쓴다.
def new_text(name: str, company: str, title: str) -> str:
    return f"{name + ' 님, ' if name else ''}이런 곳을 찾고 계셨죠?\n{company}에서 {hiring(title)}"


def change_text(company: str, changes: list[dict]) -> str:
    return f"{company} 공고 조건이 바뀌었어요\n{changed(changes)} 수정안도 새로 준비했으니 확인해 보세요!"


def retry_text(company: str) -> str:
    return f"{company}에서 새로운 채용 공고가 나왔어요\n지난 경험을 살린 재도전 전략을 준비했어요."


def deadline_text(company: str, left: int) -> str:
    when = f"오늘은 {company} 지원 마감일이에요" if left == 0 else f"{company} 지원 마감이 {left}일 남았어요"
    return f"{when}\n빠진 서류가 없는지 함께 확인해 볼까요?"


def passed_text(company: str) -> str:
    return f"{company} 서류 합격을 축하해요!\n면접 준비 자료도 미리 만들어 뒀어요."


def eve_text(company: str) -> str:
    return f"내일은 {company} 면접이 있어요!\n예상 질문도 정리해 뒀어요. 응원할게요!"


def ready_text(company: str) -> str:
    return f"{company} 지원서가 완성됐어요\n승인한 내용으로 제출하면 돼요. 응원할게요!"


def revised_text(company: str) -> str:
    return f"{company} 지원서를 새 조건에 맞게 고쳤어요\n승인한 내용으로 제출하면 돼요. 응원할게요!"


def ready_message(event_type: str, result: dict, user_id: str, company: str, title: str, first: bool) -> str | None:
    """AI 준비가 끝났을 때(ACTION) 보내는 소식 6가지, 두 줄씩. 나머지 사건은 None(알리지 않음).

    result["changes"]: 이전 버전과 달라진 요건과 마감. 있으면 처음 받은 공고라도 '조건 변경'으로 알린다.
    first: 이 공고를 처음 받았는지. 달라진 점도 없고 처음도 아니면 알리지 않는다.
    """
    kind = (result.get("draft") or {}).get("kind")
    if event_type == "NEW_POSTING" and first and kind == "retry_strategy":
        return retry_text(company)
    if event_type == "NEW_POSTING" and result.get("changes") and kind == "resume_revision":
        return change_text(company, result["changes"])
    if event_type == "NEW_POSTING" and first and kind == "resume_revision":
        # 매일 아침 알림(daily.py)은 수정안을 미리 만들지 않으므로 이 말은 여기서만 붙인다
        return f"{new_text(NAMES.get(user_id, ''), company, title)} 맞춤 수정안도 준비했으니 확인해 보세요!"
    if event_type == "DEADLINE_CHECK" and kind == "deadline_checklist":
        return deadline_text(company, (result.get("deadline_check") or {}).get("days_left"))
    if event_type == "STAGE_CHANGED" and kind == "interview_package":
        return passed_text(company)
    if event_type == "INTERVIEW_EVE" and kind == "interview_briefing":
        return eve_text(company)
    return None


def approved_message(event_type: str, result: dict, company: str) -> str | None:
    """승인했을 때는 공고에 맞춘 지원서 수정안만 알린다: 새 공고면 완성, 조건 변경이면 새 조건에 맞게 고친 것."""
    if event_type == "NEW_POSTING" and (result.get("draft") or {}).get("kind") == "resume_revision":
        return revised_text(company) if result.get("changes") else ready_text(company)
    return None


def send_slack(settings: Settings, text: str) -> str | None:
    """보냈으면 None, 못 보냈으면 이유. 이유에는 주소를 넣지 않는다."""
    try:
        response = httpx.post(settings.slack_webhook_url, json={"text": text}, timeout=settings.slack_timeout_sec)
    except httpx.TimeoutException:
        return "TIMEOUT"
    except Exception as error:  # httpx.InvalidURL은 HTTPError가 아니라 따로 잡아야 한다
        return type(error).__name__
    return None if response.status_code == 200 else f"HTTP_{response.status_code}"
