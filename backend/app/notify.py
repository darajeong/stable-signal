"""슬랙 시연 채널 알림(웹훅). 노션 '9. 알림 정책'을 따른다.

- AI가 준비를 마쳤을 때(ACTION) 본인에게 도움 되는 소식 4가지만 1건씩 보낸다: 새 공고, 서류 합격, 마감 임박, 면접 전날.
  SILENT·HOLD와 나머지 사건, 승인·거절은 알리지 않는다(12/22 팀 결정). 결과물을 밖으로 보내는 일은 지금처럼 승인 뒤에만 한다.
- 팀 시연 키(X-Demo-Key)가 서버의 DEMO_KEY와 같은 요청만 보낸다. 공개 체험 게스트에게는 보내지 않는다.
- 실패해도 실행 결과는 그대로다. 실패 이유만 실행 기록(result.slack)에 남기고 다시 보내지 않는다.
  주소가 깨진 경우(InvalidURL)처럼 어떤 예외가 나도 실행이 '처리 중'에 멈추지 않게 이유로 바꿔 돌려준다.
- 웹훅 주소는 비밀번호처럼 다룬다: 로그·응답·실행 기록·LangSmith에 남기지 않는다.
- 메시지에는 받는 사람, 메일 제목과 본문, 경력 내용을 넣지 않는다.
"""
import hmac
import logging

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


def build_message(event_type: str, result: dict, company: str, first: bool) -> str | None:
    """사용자에게 도움 되는 소식 4가지. 나머지 사건은 None(알리지 않음).

    first: 이 공고를 처음 받았는지. 이미 본 공고의 새 버전은 '새 공고'가 아니라서 알리지 않는다.
    """
    kind = (result.get("draft") or {}).get("kind")
    if event_type == "NEW_POSTING" and first and company and kind in ("resume_revision", "retry_strategy"):
        return f"이런 곳을 찾고 계셨죠? {company}에서 새 공고가 나왔어요"
    if event_type == "STAGE_CHANGED" and kind == "interview_package":
        return "서류 합격 축하해요! 면접 준비 자료를 만들었어요"
    if event_type == "INTERVIEW_EVE" and kind == "interview_briefing":
        return "내일 면접이에요! 예상 질문도 정리해 뒀어요"
    if event_type == "DEADLINE_CHECK" and kind == "deadline_checklist":
        left = (result.get("deadline_check") or {}).get("days_left")
        when = "오늘이 마감이에요." if left == 0 else f"마감이 {left}일 남았어요."
        return f"{when} 빠진 서류를 확인해 보세요"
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
