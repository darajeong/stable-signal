"""AI가 회사 보고서를 읽고 정리한 글을 보관한다 (12/28 다라).

기업 화면을 열면 단추 없이 바로 읽게 바꾸면서, 서버가 다시 켜질 때마다 같은 보고서를 또 읽지 않게 DB에 둔다.
한 사람이 열어 정리하면 모두 본다. 공시로 누구나 볼 수 있는 내용뿐이고, 누가 열었는지는 적지 않는다.
"""
import json

from sqlalchemy import Column, String, Table, Text, delete, insert, select
from sqlalchemy.exc import IntegrityError

from . import store as st

readings = Table(
    "company_readings", st.meta,
    Column("company", String(8), primary_key=True),  # DART 고유번호
    Column("no", String(20), nullable=False),  # 읽은 보고서의 접수번호. 새 보고서가 나오면 다시 읽는다
    Column("body", Text, nullable=False),
    Column("at", String(40), nullable=False),
)


class CompanyNotes:
    def __init__(self, engine):
        self.engine = engine
        self.seen: dict[str, dict] = {}

    def get(self, company: str, no: str) -> dict | None:
        """이 보고서를 정리한 글. 없거나 옛 보고서의 것이면 None."""
        if company not in self.seen:
            with self.engine.connect() as db:
                body = db.execute(select(readings.c.body).where(readings.c.company == company)).scalar()
            if body is None:
                return None
            self.seen[company] = json.loads(body)
        found = self.seen[company]
        return found if found["no"] == no else None

    def put(self, company: str, note: dict) -> None:
        self.seen[company] = note
        try:
            with self.engine.begin() as db:
                db.execute(delete(readings).where(readings.c.company == company))
                db.execute(insert(readings).values(company=company, no=note["no"], body=json.dumps(note, ensure_ascii=False), at=st.now()))
        except IntegrityError:  # 두 사람이 거의 같은 때 열었다. 먼저 적은 것을 둔다
            pass
