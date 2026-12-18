"""슬랙 시연 채널 알림(웹훅). 노션 '9. 알림 정책'을 따른다.

- 승인 뒤 모의 발송함에 '새로' 기록됐을 때만 1건 보낸다. 두 번 눌러도 1건, 거절·무효는 0건.
- 팀 시연 키(X-Demo-Key)가 서버의 DEMO_KEY와 같은 요청만 보낸다. 공개 체험 게스트는 모의 발송함에만 남는다.
- 실패해도 승인은 그대로 성공이다. 실패 이유만 실행 기록(result.slack)에 남기고 다시 보내지 않는다.
  주소가 깨진 경우(InvalidURL)처럼 어떤 예외가 나도 승인이 '승인 처리 중'에 멈추지 않게 이유로 바꿔 돌려준다.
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
    return bool(settings.demo_key and demo_key and hmac.compare_digest(settings.demo_key, demo_key))


def slack_ready(settings: Settings) -> bool:
    return settings.slack_enabled and settings.slack_webhook_url.startswith("https://hooks.slack.com/")


# 결과물 종류 이름과 조사(contracts.Draft.kind). 제목·본문 대신 어떤 결과물을 승인했는지만 알린다.
KINDS = {
    "resume_revision": "경력기술서 수정안을",
    "interview_questions": "면접 예상 질문을",
    "interview_package": "면접 패키지를",
    "interview_briefing": "면접 전날 브리핑을",
    "retry_strategy": "재도전 전략서를",
    "disclosure_points": "공시 면접 포인트를",
    "deadline_checklist": "마감 D-3 체크리스트를",
}


def build_message(run: dict) -> str:
    kind = KINDS.get(((run.get("result") or {}).get("draft") or {}).get("kind"), "승인 요청을")
    return (
        f"[Stable Signal] {run['job_id']} v{run['version']} {kind} 승인했어요. "
        f"모의 발송함에 1건 기록(실제 메일은 보내지 않음) · 실행 {run['id']}"
    )


def send_slack(settings: Settings, text: str) -> str | None:
    """보냈으면 None, 못 보냈으면 이유. 이유에는 주소를 넣지 않는다."""
    try:
        response = httpx.post(settings.slack_webhook_url, json={"text": text}, timeout=settings.slack_timeout_sec)
    except httpx.TimeoutException:
        return "TIMEOUT"
    except Exception as error:  # httpx.InvalidURL은 HTTPError가 아니라 따로 잡아야 한다
        return type(error).__name__
    return None if response.status_code == 200 else f"HTTP_{response.status_code}"
