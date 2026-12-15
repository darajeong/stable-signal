"""슬랙 시연 채널 알림(웹훅). 노션 '9. 알림 정책' 규칙을 그대로 따른다.

- 승인 후, 모의 발송함 기록에 '새로' 성공했을 때만 보낸다(두 번 눌러도 1건, 거절이면 0건).
- 시연 키(X-Demo-Key)가 서버 값과 맞는 요청만 보낸다. 공개 체험 게스트는 모의 발송함에만 남는다.
- 실패해도 승인은 그대로 성공이다. 실패 사실만 실행 기록에 남기고 재시도하지 않는다.
- 웹훅 주소는 비밀번호처럼 다룬다: 로그·응답·실행 기록·LangSmith에 남기지 않는다.
- 메시지에는 경력기술서 원문 등 개인 정보를 넣지 않는다.
"""
from __future__ import annotations

import hmac

import httpx

from app.config import Settings


def is_demo_request(s: Settings, demo_key: str | None) -> bool:
    return bool(s.demo_key and demo_key and hmac.compare_digest(s.demo_key, demo_key))


def slack_ready(s: Settings) -> bool:
    return s.slack_enabled and s.slack_webhook_url.startswith("https://hooks.slack.com/")


def build_message(job_id: str, version: int, run_id: str, n_changes: int) -> str:
    return f"[Stable Signal] {job_id} v{version} 경력기술서 수정안 승인 · 수정 문장 {n_changes}개 · 실행 {run_id}"


def send_slack(s: Settings, text: str) -> tuple[bool, str | None]:
    """(성공 여부, 실패 이유). 실패 이유에는 주소를 넣지 않는다."""
    try:
        r = httpx.post(s.slack_webhook_url, json={"text": text}, timeout=s.slack_timeout_sec)
        return (True, None) if r.status_code == 200 else (False, f"HTTP_{r.status_code}")
    except httpx.TimeoutException:
        return False, "TIMEOUT"
    except httpx.HTTPError as e:
        return False, type(e).__name__
