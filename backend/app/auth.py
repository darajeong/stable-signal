"""로그인 계정 확인 (다라 12/18 '진짜 로그인').

화면은 Supabase Auth로 로그인하고, 받은 access token을 POST /sessions/account로 보낸다.
서버는 그 토큰을 Supabase /auth/v1/user에 물어 계정 id를 확인한다(형준 12/18: Bearer 토큰 + apikey 헤더).
토큰 서명을 직접 검사하지 않으므로 JWT 비밀값이 필요 없고, Supabase가 로그아웃·만료를 대신 판단한다.
계정 id는 요청 본문이 아니라 이 확인 결과로만 정한다.
"""
import re

import httpx

from .config import Settings

ACCOUNT_ID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")


class LoginOff(Exception):
    """SUPABASE_URL이나 publishable 키가 없어 로그인이 꺼져 있음"""


class BadToken(Exception):
    """토큰이 없거나 만료됐거나 Supabase가 모르는 토큰"""


def login_ready(settings: Settings) -> bool:
    return settings.supabase_url.startswith("https://") and bool(settings.supabase_publishable_key)


def verify(settings: Settings, access_token: str, timeout: float = 5.0) -> dict:
    """토큰의 계정 {"id", "email"}. Supabase가 거절하면 BadToken."""
    if not login_ready(settings):
        raise LoginOff
    if not access_token:
        raise BadToken
    try:
        res = httpx.get(
            f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
            headers={"apikey": settings.supabase_publishable_key, "Authorization": f"Bearer {access_token}"},
            timeout=timeout,
        )
    except httpx.HTTPError as error:
        raise BadToken(type(error).__name__) from None
    if res.status_code != 200:
        raise BadToken(f"HTTP {res.status_code}")
    user = res.json()
    if not ACCOUNT_ID.fullmatch(str(user.get("id", ""))):
        raise BadToken("계정 id 형식이 다름")
    return {"id": user["id"], "email": user.get("email") or ""}
