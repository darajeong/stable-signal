"""로그인 계정 확인 (다라 12/18 '진짜 로그인').

화면은 Supabase Auth로 로그인하고, 받은 access token을 POST /sessions/account로 보낸다.
서버는 그 토큰을 Supabase /auth/v1/user에 물어 계정 id를 확인한다(형준 12/18: Bearer 토큰 + apikey 헤더).
토큰 서명을 직접 검사하지 않으므로 JWT 비밀값이 필요 없고, 그 토큰이 살아 있는지는 Supabase가 판단한다.
확인이 끝나면 우리 서버의 로그인 열쇠를 따로 준다(store.start_login). 그 열쇠의 만료와 로그아웃은 우리 서버가 지킨다.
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


class LoginDown(Exception):
    """Supabase에 잠시 닿지 못함. 토큰이 틀린 것이 아니라서 로그아웃시키지 않는다"""


def login_ready(settings: Settings) -> bool:
    return settings.supabase_url.startswith("https://") and bool(settings.supabase_publishable_key)


def verify(settings: Settings, access_token: str, timeout: float = 5.0) -> dict:
    """토큰의 계정 {"id", "email"}. Supabase가 거절하면 BadToken, 답을 못 받으면 LoginDown."""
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
        raise LoginDown(type(error).__name__) from None
    if res.status_code == 429 or res.status_code >= 500:
        raise LoginDown(f"HTTP {res.status_code}")
    if res.status_code != 200:
        raise BadToken(f"HTTP {res.status_code}")
    user = res.json()
    if not ACCOUNT_ID.fullmatch(str(user.get("id", ""))):
        raise BadToken("계정 id 형식이 다름")
    return {"id": user["id"], "email": user.get("email") or ""}
