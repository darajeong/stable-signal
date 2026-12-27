"""내 경험을 계정에 저장하기 (12/28 다라): 컴퓨터에서 넣은 경험이 휴대폰에서도 보이게.

경험은 원래 넣은 브라우저에만 있었다. 이제는 따로 누르지 않아도 한 벌을 받아 둔다. 가입할 때(전부터 쓰던 사람은 한 번) 화면이 먼저 알리고, 본인이 넘어가야 시작한다.
- 무엇을 보내는지는 화면(src/features/backend/career-box.ts)이 정한다. 서버는 읽지 않고 잠가서 보관했다가 같은 계정에만 돌려준다.
  AI에게 보내지 않고 로그에도 남기지 않는다. 생년월일·성별·연봉·전화번호는 화면이 빼고 보내지만 여기서 한 번 더 버린다.
- 두 기기가 서로 덮어쓰지 않게 판 번호(rev)를 맞춘다. 내가 본 판이 아니면 저장하지 않고(Conflict), 화면이 새 판을 받아 합친 뒤 다시 보낸다.
- 끄면 바로 지우고, 끈 것을 기억한다(opted). 다른 기기가 저절로 다시 켜지 않는다. 계정을 지워도 함께 지운다(app/erase.py).
"""
import json
import time
import zlib

from cryptography.fernet import InvalidToken
from pydantic import BaseModel, Field
from sqlalchemy import Column, Integer, String, Table, Text, delete, insert, select, update
from sqlalchemy.exc import IntegrityError

from . import store as st
from .config import Settings
from .my_slack import box

MAX_BYTES = 4_000_000  # 잠그기 전 크기. 프로젝트 수백 개까지 넉넉하고, 화면 중계(Vercel)가 한 번에 받는 4.5MB보다 작다
PRIVATE = ("birthDate", "birthTime", "birthYear", "resumeBirth", "gender", "phone", "desiredSalary", "currentSalary")

boxes = Table(
    "career_boxes", st.meta,
    Column("owner", String(40), primary_key=True),  # 로그인 계정 id
    Column("box", Text, nullable=False),  # 줄여서 잠근 내 경험
    Column("rev", Integer, nullable=False),
    Column("agreed_at", String(40), nullable=False),
    Column("saved_at", String(40), nullable=False),
)
opted = Table(  # 저장하지 않기로 한 계정
    "career_opt_outs", st.meta,
    Column("owner", String(40), primary_key=True),
    Column("at", String(40), nullable=False),
)


class Career(BaseModel):
    rev: int = Field(0, ge=0)  # 화면이 마지막으로 본 판. 처음 켤 때는 0
    data: dict


class Conflict(Exception):
    """그사이 다른 기기가 새로 저장했다."""


class Off(Exception):
    """켜지 않았거나 다른 기기에서 껐다."""


class TooBig(Exception):
    pass


class MyCareer:
    def __init__(self, settings: Settings, engine):
        self.settings, self.engine = settings, engine

    @property
    def ready(self) -> bool:
        return bool(self.settings.google_client_secret)

    @property
    def _lock(self):
        return box(self.settings, "career-box")

    def _open(self, sealed: str) -> bytes | None:
        """서버 열쇠가 바뀌어 열 수 없으면 None."""
        try:
            return zlib.decompress(self._lock.decrypt(sealed.encode()))
        except InvalidToken:
            return None

    def read(self, owner: str, seen: int = 0) -> dict:
        """seen: 화면이 이미 가진 판. 같으면 내용은 다시 보내지 않는다(data가 null). off: 본인이 저장하지 않기로 했다."""
        with self.engine.connect() as db:
            row = db.execute(select(boxes).where(boxes.c.owner == owner)).mappings().first()
            no = db.execute(select(opted.c.owner).where(opted.c.owner == owner)).first()
        off = {"ready": self.ready, "on": False, "off": bool(no), "rev": 0, "saved_at": None, "data": None}
        if not self.ready or not row:
            return off
        text = self._open(row["box"])
        if text is None:
            return off  # 화면이 다시 켜라고 한다. 경험은 넣은 기기에 그대로 있다
        return {"ready": True, "on": True, "off": False, "rev": row["rev"], "saved_at": row["saved_at"], "data": None if seen == row["rev"] else json.loads(text)}

    def save(self, owner: str, body: Career, first: bool = False) -> dict:
        """first: 알림을 보고 넘어갔거나 직접 켰다. 그 뒤에는 이미 켠 계정만 바꿀 수 있다."""
        data = dict(body.data)
        if isinstance(data.get("profile"), dict):
            data["profile"] = {key: value for key, value in data["profile"].items() if key not in PRIVATE}
        text = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        if len(text) > MAX_BYTES:
            raise TooBig
        sealed, now = self._lock.encrypt(zlib.compress(text)).decode(), st.now()
        with self.engine.begin() as db:
            made = db.execute(update(boxes).where(boxes.c.owner == owner, boxes.c.rev == body.rev).values(box=sealed, rev=body.rev + 1, saved_at=now))
            if made.rowcount:
                return {"rev": body.rev + 1, "saved_at": now}
            old = db.execute(select(boxes.c.box).where(boxes.c.owner == owner)).scalar()
            if old and (not first or self._open(old) is not None):
                raise Conflict
            if not first:
                raise Off
            db.execute(delete(opted).where(opted.c.owner == owner))
            if old:  # 서버 열쇠가 바뀌어 열 수 없는 것은 새로 켤 때 바꾼다
                db.execute(delete(boxes).where(boxes.c.owner == owner, boxes.c.box == old))
            # 껐다가 다시 켜도 전에 쓰던 번호와 겹치지 않게 지금 시각에서 시작한다. 겹치면 다른 기기가 옛것을 새것으로 안다
            rev = int(time.time())
            try:
                with db.begin_nested():
                    db.execute(insert(boxes).values(owner=owner, box=sealed, rev=rev, agreed_at=now, saved_at=now))
            except IntegrityError:  # 두 기기에서 거의 같은 때 켰다
                raise Conflict from None
        return {"rev": rev, "saved_at": now}

    def stop(self, owner: str) -> None:
        """저장한 것을 지우고, 저장하지 않기로 한 것을 적어 둔다. 켠 적이 없어도 부를 수 있다."""
        with self.engine.begin() as db:
            db.execute(delete(boxes).where(boxes.c.owner == owner))
            try:
                with db.begin_nested():
                    db.execute(insert(opted).values(owner=owner, at=st.now()))
            except IntegrityError:
                pass  # 이미 적어 두었다
