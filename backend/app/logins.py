"""로그인 열쇠 (다라 12/24, 튜터 리뷰 INT-01).

계정의 자료는 계정마다 하나인 고정 세션(store.account_session)에 모인다. 예전에는 그 세션 id를 화면에 그대로 줘서,
로그아웃해도 그 id를 아는 사람은 계속 쓸 수 있었다. 이제 로그인할 때마다 새 열쇠를 만들어 주고, 고정 세션 id는 밖에서 받지 않는다.

- 로그아웃하면 그 열쇠를 지운다. 다른 기기의 로그인은 그대로다.
- 로그아웃하지 않아도 LOGIN_DAYS가 지나면 끝난다. 이어 쓰려면 Supabase 로그인을 다시 확인받아야 한다.
- DB에는 열쇠의 해시만 남긴다. DB를 읽어도 열쇠를 되살릴 수 없다.
"""
import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import Column, String, Table, delete, insert, select

from . import store as st

LOGIN_DAYS = 14
PREFIX = "login_"  # 게스트 세션 id(uuid)와 구분한다

logins = Table(
    "account_logins", st.meta,
    Column("key_hash", String(64), primary_key=True),
    Column("session_id", String(36), nullable=False, index=True),  # 이 열쇠로 여는 계정 고정 세션
    Column("created_at", String(40), nullable=False),
    Column("expires_at", String(40), nullable=False),
)


def _hash(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def is_key(value: str) -> bool:
    return value.startswith(PREFIX)


def start(engine, session_id: str) -> str:
    """새 열쇠를 만들어 돌려준다. 기한이 지난 열쇠는 이때 함께 지운다."""
    key, now = PREFIX + secrets.token_urlsafe(32), datetime.now(UTC)
    with engine.begin() as db:
        db.execute(delete(logins).where(logins.c.expires_at <= now.isoformat()))
        db.execute(insert(logins).values(
            key_hash=_hash(key), session_id=session_id, created_at=now.isoformat(),
            expires_at=(now + timedelta(days=LOGIN_DAYS)).isoformat(),
        ))
    return key


def session_of(engine, key: str) -> str | None:
    """이 열쇠로 여는 세션 id. 로그아웃했거나 기한이 지났거나 모르는 열쇠면 None."""
    query = select(logins.c.session_id).where(logins.c.key_hash == _hash(key), logins.c.expires_at > datetime.now(UTC).isoformat())
    with engine.connect() as db:
        return db.execute(query).scalar()


def end(engine, key: str) -> None:
    """로그아웃. 이미 끝난 열쇠여도 그대로 둔다."""
    with engine.begin() as db:
        db.execute(delete(logins).where(logins.c.key_hash == _hash(key)))
