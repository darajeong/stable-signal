"""저장소. 로컬은 SQLite, 배포는 Postgres를 쓴다. 모든 조회는 게스트 세션으로 거른다.

Postgres에서는 표를 public이 아닌 우리 스키마(기본 stable_signal)에 만든다.
"""
import hashlib
import logging
import re
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import (
    JSON, Boolean, Column, Integer, MetaData, String, Table, Text, cast, create_engine, delete, insert, select, text, update,
)
from sqlalchemy.exc import IntegrityError

from . import data
from .contracts import DOC_PASSED, DRAFTING, SUBMITTED, UNREGISTERED

log = logging.getLogger(__name__)
meta = MetaData()
# 사용자 id 칸 길이. 예제 사용자는 "U1", 로그인 계정은 Supabase uuid(36글자)다.
USER_ID_LEN = 36
sessions = Table(
    "sessions", meta,
    Column("id", String(36), primary_key=True),
    Column("runs_used", Integer, nullable=False),
    Column("created_at", String(40), nullable=False),
    # 로그인 계정 세션이면 Supabase 계정 id. 게스트는 비어 있다. 계정마다 세션 하나(고유 인덱스, add_account_columns).
    Column("account_id", String(USER_ID_LEN), nullable=True),
    # LangSmith에 실행 내용(입력·출력)을 남기는 데 동의했는지. 동의 안 하면 내용만 가리고 단계·시간·토큰은 남긴다.
    Column("trace_consent", Boolean, nullable=True),
)
# 로그인할 때마다 새로 주는 열쇠. 계정 세션 id는 자료를 묶는 번호일 뿐이고, 요청에는 이 열쇠만 통한다.
# 열쇠 원문은 저장하지 않고 지문(SHA-256)만 둔다. 줄을 지우면 그 로그인은 바로 끝난다(로그아웃).
logins = Table(
    "logins", meta,
    Column("key_hash", String(64), primary_key=True),
    Column("session_id", String(36), nullable=False, index=True),
    Column("created_at", String(40), nullable=False),
    Column("expires_at", String(40), nullable=False),
)
applications = Table(
    "applications", meta,
    Column("session_id", String(36), primary_key=True),
    Column("user_id", String(USER_ID_LEN), primary_key=True),
    Column("job_id", String(40), primary_key=True),
    Column("status", String(20), nullable=False),
)
# 처리한 공고 버전. 기본 키가 같은 사건의 동시 처리를 막는다.
seen = Table(
    "seen", meta,
    Column("session_id", String(36), primary_key=True),
    Column("user_id", String(USER_ID_LEN), primary_key=True),
    Column("job_id", String(40), primary_key=True),
    Column("version", Integer, primary_key=True),
    Column("application_status", String(20), primary_key=True),
    Column("content_hash", String(64), nullable=False),
    Column("facts", JSON),
    Column("material", Boolean, nullable=False),  # 요건이나 마감이 실제로 달라진 버전인지
)
runs = Table(
    "runs", meta,
    Column("id", String(36), primary_key=True),
    Column("session_id", String(36), nullable=False, index=True),
    Column("user_id", String(USER_ID_LEN), nullable=False),
    Column("job_id", String(40), nullable=False),
    Column("version", Integer, nullable=False),
    Column("event_id", String(60), nullable=False),
    Column("application_status", String(20), nullable=False),
    Column("status", String(20), nullable=False),
    Column("result", JSON, nullable=False),
    Column("created_at", String(40), nullable=False),
)
outbox = Table(
    "outbox", meta,
    Column("run_id", String(36), primary_key=True),  # 실행 하나에 발송은 최대 한 건
    Column("session_id", String(36), nullable=False, index=True),
    Column("user_id", String(USER_ID_LEN), nullable=False),
    Column("recipient", String(200), nullable=False),
    Column("subject", String(300), nullable=False),
    Column("body", Text, nullable=False),
    Column("created_at", String(40), nullable=False),
)

# 시그의 기억 (형준 12/22): 사용자가 결과물을 거절하며 남긴 부탁과 "그만 알려 주세요". 다음 판단과 글쓰기에 쓴다.
memories = Table(
    "memories", meta,
    Column("id", String(36), primary_key=True),
    Column("session_id", String(36), nullable=False, index=True),
    Column("user_id", String(USER_ID_LEN), nullable=False),
    Column("kind", String(10), nullable=False),  # WISH 또는 MUTE
    Column("text", Text, nullable=False),
    Column("job_id", String(40), nullable=True),  # MUTE일 때만: 더 알리지 않을 공고
    Column("created_at", String(40), nullable=False),
)
WISH, MUTE = "부탁", "그만 보기"
MAX_MEMORIES = 20

RUNNING, DONE, PENDING, DECIDING = "처리 중", "완료", "승인 대기", "승인 처리 중"
SENT, REJECTED, INVALID, FAILED = "발송됨", "거절", "무효", "실패"

# 로그인 계정의 경력 문서 (다라 12/18 계획 2·3번). 화면이 본인 계정으로 쓰고(Supabase RLS로 본인만),
# 백엔드는 로그인으로 확인된 계정 id의 줄만 읽는다. 예제 사용자(U1~U4)는 여기에 없다.
careers = Table(
    "careers", meta,
    Column("user_id", String(36), primary_key=True),  # Supabase 로그인 계정 id
    Column("doc_id", String(80), primary_key=True),   # "resume" 또는 "P-01" 같은 문서 id
    Column("title", Text, nullable=False),
    Column("body", Text, nullable=False),             # 마크다운. 빈 줄로 나눈 문단마다 출처 이름이 붙는다
    Column("updated_at", String(40)),
)


# 실제 공고의 버전 (형준 12/24, app/real_postings.py). 누구나 볼 수 있는 공고라 계정마다 따로 두지 않는다.
real_postings = Table(
    "real_postings", meta,
    Column("job_id", String(40), primary_key=True),  # "R-" + 공고 주소로 만든 12글자
    Column("version", Integer, primary_key=True),
    Column("kind", String(12), nullable=False),  # greenhouse, lever, ashby, smart
    Column("board", String(63), nullable=False),
    Column("number", String(40), nullable=False),
    Column("url", Text, nullable=False),
    Column("company", String(200), nullable=False),
    Column("title", Text, nullable=False),
    Column("lines", JSON, nullable=False),  # 원문을 줄로 나눈 것
    Column("labels", JSON, nullable=False),  # 줄마다 업무·필수·우대·기본·기타
    Column("deadline", Text, nullable=False),
    Column("body", Text, nullable=False),  # 예시 공고와 같은 모양으로 정리한 글. 그래프는 이것을 읽는다
    Column("content_hash", String(64), nullable=False),
    Column("received_at", String(40), nullable=False),
)
# 실제 공고를 마지막으로 다시 읽은 때(app/recheck.py). 바뀐 곳이 없으면 새 버전이 생기지 않아서 따로 남긴다.
real_checks = Table(
    "real_checks", meta,
    Column("job_id", String(40), primary_key=True),
    Column("checked_at", String(40), nullable=False),
)


def now() -> str:
    return datetime.now(UTC).isoformat()


LOGIN_PREFIX = "login_"  # 게스트 세션 id(uuid)와 헷갈리지 않게 붙인다


def key_hash(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


SCHEMA_NAME = re.compile(r"[a-z_][a-z0-9_]{0,62}")


def is_postgres(url: str) -> bool:
    return url.startswith(("postgres://", "postgresql://", "postgresql+psycopg://"))


def check_schema(schema: str) -> str:
    """SQL에 그대로 넣으므로 영문 소문자·숫자·밑줄만 받는다."""
    if not SCHEMA_NAME.fullmatch(schema):
        raise ValueError(f"DATABASE_SCHEMA는 영문 소문자, 숫자, 밑줄만 쓸 수 있습니다: {schema!r}")
    return schema


def libpq_url(url: str) -> str:
    """psycopg가 바로 읽는 주소. SQLAlchemy식 postgresql+psycopg://도 받는다."""
    return "postgresql://" + url.split("://", 1)[1] if is_postgres(url) else url


def sqlalchemy_url(url: str) -> str:
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url



def widen_user_id(engine, schema: str) -> list[str]:
    """예전에 만든 표의 user_id 칸(20글자)을 36글자로 늘린다. create_all은 이미 있는 표를 바꾸지 않아서 따로 한다.

    varchar 길이를 늘리는 것은 데이터를 다시 쓰지 않는다. 실패해도 서버는 켜지게 두고 기록만 남긴다
    (예제 사용자 id는 20글자 안이라 그대로 동작한다).
    """
    query = text(
        "select table_name from information_schema.columns "
        "where table_schema = :schema and column_name = 'user_id' and character_maximum_length < :size"
    )
    widened = []
    try:
        with engine.begin() as db:
            for table in db.execute(query, {"schema": schema, "size": USER_ID_LEN}).scalars().all():
                if table in meta.tables:  # 우리 표만 바꾼다
                    db.execute(text(f'ALTER TABLE "{schema}"."{table}" ALTER COLUMN user_id TYPE varchar({USER_ID_LEN})'))
                    widened.append(table)
    except Exception:
        log.exception("user_id 칸을 %d글자로 늘리지 못했습니다(스키마 %s). 로그인 계정 실행은 실패할 수 있습니다.", USER_ID_LEN, schema)
        return []
    if widened:
        log.info("user_id 칸을 %d글자로 늘렸습니다: %s", USER_ID_LEN, ", ".join(widened))
    return widened

ACCOUNT_COLUMNS = {"account_id": f"varchar({USER_ID_LEN})", "trace_consent": "boolean"}


def add_account_columns(engine, schema: str | None) -> None:
    """예전에 만든 sessions 표에 로그인 칸을 더한다(형준 12/18: create_all은 있는 표에 칸을 더하지 않고, 배포 DB는 초기화하면 안 된다).

    칸을 더하는 것은 기존 줄을 바꾸지 않는다(새 칸은 비어 있음 = 게스트). 실패해도 서버는 켜지고 로그인만 안 된다.
    schema가 None이면 SQLite(로컬·테스트)다.
    """
    table = f'"{schema}".sessions' if schema else "sessions"
    try:
        with engine.begin() as db:
            if schema:
                query = text("select column_name from information_schema.columns where table_schema = :s and table_name = 'sessions'")
                have = set(db.execute(query, {"s": schema}).scalars().all())
            else:
                have = {row[1] for row in db.execute(text("PRAGMA table_info(sessions)"))}
            for name, kind in ACCOUNT_COLUMNS.items():
                if name not in have:
                    db.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {kind}"))
                    log.info("sessions 표에 %s 칸을 더했습니다.", name)
            db.execute(text(f"CREATE UNIQUE INDEX IF NOT EXISTS sessions_account_id ON {table} (account_id)"))
    except Exception:
        log.exception("sessions 표에 로그인 칸을 더하지 못했습니다. 로그인은 안 되고 게스트 체험은 그대로 됩니다.")


class Store:
    def __init__(self, url: str, approval_ttl_hours: int = 72, schema: str = "stable_signal"):
        engine = create_engine(sqlalchemy_url(url), pool_pre_ping=True)
        if is_postgres(url):
            schema = check_schema(schema)
            with engine.begin() as db:
                db.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{schema}"'))
            # 표 이름에 스키마를 붙여 실행한다(create_all 포함). public은 건드리지 않는다.
            engine = engine.execution_options(schema_translate_map={None: schema})
        self.engine = engine
        self.ttl = timedelta(hours=approval_ttl_hours)
        meta.create_all(self.engine)
        if is_postgres(url):
            widen_user_id(self.engine, schema)
        add_account_columns(self.engine, schema if is_postgres(url) else None)

    def _all(self, query) -> list[dict]:
        with self.engine.connect() as db:
            return [dict(row) for row in db.execute(query).mappings()]

    # 로그인 계정의 경력
    def save_career(self, user_id: str, doc_id: str, title: str, body: str) -> None:
        """경력 문서 하나를 저장한다(있으면 바꾼다). doc_id 규칙과 길이는 API가 먼저 거른다."""
        with self.engine.begin() as db:
            done = db.execute(update(careers).where(cast(careers.c.user_id, String) == user_id, careers.c.doc_id == doc_id)
                              .values(title=title, body=body, updated_at=now()))
            if done.rowcount == 0:
                db.execute(insert(careers).values(user_id=user_id, doc_id=doc_id, title=title, body=body, updated_at=now()))

    def delete_career(self, user_id: str, doc_id: str) -> bool:
        with self.engine.begin() as db:
            done = db.execute(delete(careers).where(cast(careers.c.user_id, String) == user_id, careers.c.doc_id == doc_id))
        return done.rowcount > 0

    def account_careers(self, user_id: str) -> list[dict]:
        """한 계정의 경력 문서. 표의 user_id가 uuid 형식이어도 읽히도록 글자로 바꿔 비교한다."""
        query = (select(careers.c.doc_id, careers.c.title, careers.c.body)
                 .where(cast(careers.c.user_id, String) == user_id).order_by(careers.c.doc_id))
        return self._all(query)

    # 실제 공고
    def real_latest(self, job_id: str) -> dict | None:
        rows = self._all(select(real_postings).where(real_postings.c.job_id == job_id).order_by(real_postings.c.version.desc()).limit(1))
        return rows[0] if rows else None

    def save_real(self, row: dict) -> bool:
        """새 버전을 남긴다. 같은 버전을 동시에 저장하면 먼저 온 것만 남는다."""
        try:
            with self.engine.begin() as db:
                db.execute(insert(real_postings).values(**row))
        except IntegrityError:
            return False
        return True

    def real_event(self, job_id: str, version: int) -> dict | None:
        """그래프가 읽는 사건 모양(data/events.json의 줄과 같고, file 대신 text가 있다)"""
        rows = self._all(select(real_postings).filter_by(job_id=job_id, version=version))
        if not rows:
            return None
        row = rows[0]
        return {"event_id": f"{job_id}-v{version}", "source": "real", "text": row["body"],
                **{key: row[key] for key in ("job_id", "version", "received_at", "content_hash", "title", "company", "url")}}

    def mark_real_checked(self, job_id: str, at: str) -> None:
        try:
            with self.engine.begin() as db:
                if not db.execute(update(real_checks).where(real_checks.c.job_id == job_id).values(checked_at=at)).rowcount:
                    db.execute(insert(real_checks).values(job_id=job_id, checked_at=at))
        except IntegrityError:
            pass  # 같은 공고를 동시에 처음 읽었다. 먼저 남긴 시각이면 충분하다

    def real_checked(self, job_ids: list[str]) -> dict[str, str]:
        return {row["job_id"]: row["checked_at"] for row in self._all(select(real_checks).where(real_checks.c.job_id.in_(job_ids)))}

    def kept_real_runs(self, since: str) -> list[dict]:
        """로그인 계정이 since 뒤로 실제 공고를 판단한 기록(게스트 제외). 매일 아침 다시 볼 공고를 정한다."""
        return self._all(
            select(runs.c.session_id, runs.c.user_id, runs.c.job_id, runs.c.version, runs.c.status)
            .join(sessions, sessions.c.id == runs.c.session_id)
            .join(applications, (applications.c.session_id == runs.c.session_id) & (applications.c.user_id == runs.c.user_id) & (applications.c.job_id == runs.c.job_id))  # 알림을 끄면 빠진다
            .where(sessions.c.account_id.is_not(None), runs.c.job_id.startswith("R-", autoescape=True), runs.c.created_at >= since)
            .order_by(runs.c.created_at)
        )

    # 게스트 세션
    def create_session(self) -> str:
        session_id = str(uuid.uuid4())
        with self.engine.begin() as db:
            db.execute(insert(sessions).values(id=session_id, runs_used=0, created_at=now()))
            db.execute(insert(applications), [{"session_id": session_id, **row} for row in data.applications()])
        return session_id

    def account_session(self, account_id: str) -> str:
        """로그인 계정의 고정 세션. 없으면 만든다. 예제 지원 현황은 넣지 않는다(계정은 자기 지원 건만)."""
        found = self._all(select(sessions.c.id).where(sessions.c.account_id == account_id))
        if found:
            return found[0]["id"]
        session_id = str(uuid.uuid4())
        try:
            with self.engine.begin() as db:
                db.execute(insert(sessions).values(id=session_id, runs_used=0, created_at=now(), account_id=account_id))
        except IntegrityError:  # 같은 계정이 동시에 두 번 로그인함: 먼저 만든 세션을 쓴다
            return self._all(select(sessions.c.id).where(sessions.c.account_id == account_id))[0]["id"]
        return session_id

    def start_login(self, session_id: str, hours: int) -> tuple[str, str]:
        """계정 세션을 여는 새 열쇠와 끝나는 시각. 끝난 열쇠는 이때 함께 치운다."""
        key, started = LOGIN_PREFIX + secrets.token_urlsafe(32), datetime.now(UTC)
        expires_at = (started + timedelta(hours=hours)).isoformat()
        with self.engine.begin() as db:
            db.execute(delete(logins).where(logins.c.expires_at <= started.isoformat()))
            db.execute(insert(logins).values(
                key_hash=key_hash(key), session_id=session_id, created_at=started.isoformat(), expires_at=expires_at,
            ))
        return key, expires_at

    def open_session(self, key: str) -> str | None:
        """요청이 들고 온 열쇠로 세션 id를 찾는다. 끝났거나 로그아웃한 열쇠, 계정 세션 id 그 자체로는 열리지 않는다."""
        if not key.startswith(LOGIN_PREFIX):
            session = self.session(key)
            return key if session and not session["account_id"] else None
        rows = self._all(select(logins.c.session_id, logins.c.expires_at).where(logins.c.key_hash == key_hash(key)))
        if not rows or datetime.fromisoformat(rows[0]["expires_at"]) <= datetime.now(UTC):
            return None
        return rows[0]["session_id"]

    def end_login(self, key: str) -> None:
        """로그아웃: 이 열쇠만 없앤다. 다른 기기의 로그인과 계정 자료는 그대로다."""
        with self.engine.begin() as db:
            db.execute(delete(logins).where(logins.c.key_hash == key_hash(key)))

    def set_trace_consent(self, session_id: str, consent: bool) -> None:
        with self.engine.begin() as db:
            db.execute(update(sessions).where(sessions.c.id == session_id).values(trace_consent=consent))

    def session(self, session_id: str) -> dict | None:
        rows = self._all(select(sessions).where(sessions.c.id == session_id))
        return rows[0] if rows else None

    def use_run(self, session_id: str, limit: int) -> bool:
        with self.engine.begin() as db:
            changed = db.execute(
                update(sessions)
                .where(sessions.c.id == session_id, sessions.c.runs_used < limit)
                .values(runs_used=sessions.c.runs_used + 1)
            )
            return changed.rowcount == 1

    def run_ids(self, session_id: str) -> list[str]:
        return [row["id"] for row in self._all(select(runs.c.id).where(runs.c.session_id == session_id))]

    def reset(self, session_id: str) -> list[str]:
        """예제를 처음 상태로 되돌린다. 실행 횟수는 되돌리지 않는다. 지운 실행 ID를 돌려준다."""
        run_ids = self.run_ids(session_id)
        account = (self.session(session_id) or {}).get("account_id")
        with self.engine.begin() as db:
            # 로그인 계정은 실행 기록만 지운다. 지원 현황과 시그의 기억은 사용자가 직접 남긴 것이라 그대로 둔다.
            for table in (seen, runs, outbox) if account else (applications, seen, runs, outbox, memories):
                db.execute(delete(table).where(table.c.session_id == session_id))
            if not account:
                db.execute(insert(applications), [{"session_id": session_id, **row} for row in data.applications()])
        return run_ids

    # 시그의 기억
    def remember(self, session_id: str, user_id: str, kind: str, text: str, job_id: str | None = None) -> None:
        """같은 기억은 한 번만 남긴다. 너무 많아지면 오래된 것부터 지운다."""
        rows = self.memories(session_id, user_id)
        if any(row["kind"] == kind and row["text"] == text and row["job_id"] == job_id for row in rows):
            return
        with self.engine.begin() as db:
            db.execute(insert(memories).values(
                id=str(uuid.uuid4()), session_id=session_id, user_id=user_id, kind=kind, text=text, job_id=job_id, created_at=now(),
            ))
            for row in rows[: max(0, len(rows) + 1 - MAX_MEMORIES)]:
                db.execute(delete(memories).where(memories.c.id == row["id"]))

    def memories(self, session_id: str, user_id: str) -> list[dict]:
        """오래된 것부터"""
        return self._all(
            select(memories.c.id, memories.c.kind, memories.c.text, memories.c.job_id, memories.c.created_at)
            .where(memories.c.session_id == session_id, memories.c.user_id == user_id).order_by(memories.c.created_at)
        )

    def forget(self, session_id: str, user_id: str, memory_id: str) -> bool:
        with self.engine.begin() as db:
            done = db.execute(delete(memories).where(
                memories.c.id == memory_id, memories.c.session_id == session_id, memories.c.user_id == user_id))
        return done.rowcount > 0

    # 지원 상태
    def applications(self, session_id: str, user_id: str) -> list[dict]:
        return self._all(
            select(applications.c.job_id, applications.c.status)
            .where(applications.c.session_id == session_id, applications.c.user_id == user_id)
            .order_by(applications.c.job_id)
        )

    def application_status(self, session_id: str, user_id: str, job_id: str) -> str | None:
        rows = self.applications(session_id, user_id)
        return next((row["status"] for row in rows if row["job_id"] == job_id), None)

    def add_application(self, session_id: str, user_id: str, job_id: str, status: str) -> bool:
        """관심 공고로 등록한다(로그인 계정). 새로 넣었으면 True, 이미 있으면 False."""
        try:
            with self.engine.begin() as db:
                db.execute(insert(applications).values(session_id=session_id, user_id=user_id, job_id=job_id, status=status))
        except IntegrityError:
            return False
        return True

    def drop_application(self, session_id: str, user_id: str, job_id: str) -> None:
        """관심 공고에서 뺀다. 그 공고를 판단한 기록은 지우지 않는다."""
        with self.engine.begin() as db:
            db.execute(delete(applications).filter_by(session_id=session_id, user_id=user_id, job_id=job_id))

    def set_application_status(self, session_id: str, user_id: str, job_id: str, status: str) -> None:
        with self.engine.begin() as db:
            db.execute(
                update(applications)
                .where(
                    applications.c.session_id == session_id,
                    applications.c.user_id == user_id,
                    applications.c.job_id == job_id,
                )
                .values(status=status)
            )

    # 처리한 버전
    def claim_seen(self, run: dict, content_hash: str) -> bool:
        """처리 시작을 기록한다. 같은 지원 상태에서 이미 기록된 버전이면 False."""
        try:
            with self.engine.begin() as db:
                db.execute(insert(seen).values(**self._seen_key(run), content_hash=content_hash, material=False))
            return True
        except IntegrityError:
            return False

    def release_seen(self, run: dict) -> None:
        with self.engine.begin() as db:
            db.execute(delete(seen).filter_by(**self._seen_key(run)))

    def save_seen(self, run: dict, facts: dict | None, material: bool) -> None:
        with self.engine.begin() as db:
            db.execute(update(seen).filter_by(**self._seen_key(run)).values(facts=facts, material=material))

    def history(self, session_id: str, user_id: str, job_id: str) -> list[dict]:
        return self._all(
            select(seen.c.version, seen.c.content_hash, seen.c.application_status, seen.c.facts)
            .filter_by(session_id=session_id, user_id=user_id, job_id=job_id)
            .order_by(seen.c.version)
        )

    @staticmethod
    def _seen_key(run: dict) -> dict:
        return {k: run[k] for k in ("session_id", "user_id", "job_id", "version", "application_status")}

    # 실행
    def create_run(self, **values) -> dict:
        row = {"id": str(uuid.uuid4()), "status": RUNNING, "result": {}, "created_at": now(), **values}
        with self.engine.begin() as db:
            db.execute(insert(runs).values(**row))
        return row

    def run(self, run_id: str) -> dict | None:
        rows = self._all(select(runs).where(runs.c.id == run_id))
        return rows[0] if rows else None

    def runs(self, session_id: str, user_id: str) -> list[dict]:
        return self._all(
            select(runs)
            .where(runs.c.session_id == session_id, runs.c.user_id == user_id)
            .order_by(runs.c.created_at.desc())
        )

    def finish(self, run_id: str, status: str, result: dict | None = None) -> None:
        values = {"status": status} | ({"result": result} if result is not None else {})
        with self.engine.begin() as db:
            db.execute(update(runs).where(runs.c.id == run_id).values(**values))

    def transition(self, run_id: str, before: str, after: str) -> bool:
        """상태가 before일 때만 바꾼다. 동시에 두 번 눌러도 한 번만 True가 된다."""
        with self.engine.begin() as db:
            changed = db.execute(
                update(runs).where(runs.c.id == run_id, runs.c.status == before).values(status=after)
            )
            return changed.rowcount == 1

    def invalidate_pending(self, run: dict, reason: str) -> None:
        """같은 사용자와 공고의 다른 승인 요청을 무효로 만든다."""
        pending = self._all(
            select(runs)
            .filter_by(session_id=run["session_id"], user_id=run["user_id"], job_id=run["job_id"], status=PENDING)
            .where(runs.c.id != run.get("id", ""))
        )
        for row in pending:
            if not data.is_posting(row["event_id"]):
                continue  # 지원서 수정안(사건 6)은 공고가 바뀌어도 그대로 둔다
            if self.transition(row["id"], PENDING, INVALID):
                self.finish(row["id"], INVALID, {**row["result"], "outcome_reason": reason})

    def checking_newer(self, run: dict) -> bool:
        """같은 공고의 더 새로운 버전을 지금 처리하고 있는지. 지원서 저장 사건에는 해당 없음."""
        if not data.is_posting(run["event_id"]):
            return False
        return bool(self._all(
            select(runs.c.id)
            .filter_by(session_id=run["session_id"], user_id=run["user_id"], job_id=run["job_id"], status=RUNNING)
            .where(runs.c.version > run["version"])
        ))

    def invalid_reason(self, run_id: str) -> str | None:
        """승인 뒤 발송 직전에 다시 확인한다."""
        run = self.run(run_id)
        if data.event(run["event_id"]).get("event_type") == "DEADLINE_CHECK":
            return self._deadline_invalid(run)
        if not data.is_posting(run["event_id"]):
            return None  # 지원서 수정안은 공고 버전·지원 상태와 상관없이 보낼 수 있다
        if self.checking_newer(run):
            return "공고의 새 버전을 확인하고 있습니다."
        newer = self._all(
            select(seen.c.version)
            .filter_by(session_id=run["session_id"], user_id=run["user_id"], job_id=run["job_id"], material=True)
            .where(seen.c.version > run["version"])
        )
        if newer:
            return f"공고가 새 버전(v{max(row['version'] for row in newer)})으로 바뀌었습니다."
        status = self.application_status(run["session_id"], run["user_id"], run["job_id"]) or UNREGISTERED
        if status != run["application_status"]:
            return "지원 상태가 바뀌었습니다."
        # 이미 지원한 사람의 면접 준비 자료는 마감 뒤에도 쓸모가 있어 막지 않는다
        passed = None if status in (SUBMITTED, DOC_PASSED) else self._deadline_passed(run)
        if passed:
            return passed
        if datetime.now(UTC) - datetime.fromisoformat(run["created_at"]) > self.ttl:
            return "승인 요청이 만료되었습니다."
        return None

    def _deadline_invalid(self, run: dict) -> str | None:
        """사건 7: 체크리스트를 승인하기 전에 지원서를 냈거나 마감이 지났으면 보내지 않는다(형준 12/18 리뷰)."""
        status = self.application_status(run["session_id"], run["user_id"], run["job_id"]) or UNREGISTERED
        if status != DRAFTING:
            return f"지원 상태가 '{status}'(으)로 바뀌어 마감 알림이 필요 없습니다."
        return self._deadline_passed(run)

    def _deadline_passed(self, run: dict) -> str | None:
        from .steps.deadline import passed_reason  # steps가 store를 읽지 않도록 여기서만 가져온다

        event = data.event(run["event_id"])
        return passed_reason(data.event_text(event), event["received_at"], run["created_at"])

    def recover(self) -> None:
        """서버가 도중에 꺼진 실행을 정리한다. 서버를 한 대만 띄운다고 가정한다."""
        for run in self._all(select(runs).where(runs.c.status == RUNNING)):
            if run["result"].get("claimed"):
                self.release_seen(run)
            self.finish(run["id"], FAILED, {"error": "서버가 다시 시작되어 처리가 중단됐습니다. 다시 실행해 주세요."})
        sent = {row["run_id"] for row in self._all(select(outbox.c.run_id))}
        for run in self._all(select(runs).where(runs.c.status == DECIDING)):
            self.finish(run["id"], SENT if run["id"] in sent else PENDING)

    # 모의 발송함
    def send(self, run_id: str, draft: dict) -> bool:
        """새로 기록했으면 True, 이미 있던 실행이면 False"""
        run = self.run(run_id)
        row = {key: draft[key] for key in ("recipient", "subject", "body")}
        try:
            with self.engine.begin() as db:
                db.execute(insert(outbox).values(
                    run_id=run_id, session_id=run["session_id"], user_id=run["user_id"], created_at=now(), **row,
                ))
        except IntegrityError:
            return False  # 이미 발송한 실행
        return True

    def outbox(self, session_id: str, user_id: str) -> list[dict]:
        return self._all(
            select(outbox)
            .where(outbox.c.session_id == session_id, outbox.c.user_id == user_id)
            .order_by(outbox.c.created_at.desc())
        )
