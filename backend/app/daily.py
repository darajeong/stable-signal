"""매일 아침 스스로 확인해서 슬랙으로 알리는 기능 (12/22 다라). 문구는 notify.py 한 곳에 있다.

- 받는 곳은 둘이다. 내 슬랙을 연결한 계정은 언제나 자기 슬랙으로만(my_slack.py), 그 밖에는 팀 시연 키가 있는 브라우저만 팀 채널로 받는다.
- 브라우저가 필요한 것만 보내 둔다(POST /alerts/watch): 이름(팀 채널만), 희망 직무, 마감일, 면접일, 지난 지원 결과와 사유.
  내 슬랙으로 받는 사람은 '슬랙으로 받기'를 직접 켰을 때만 맡긴다(slack_alerts). 끄면 맡긴 것을 바로 지운다.
- 서버가 깨어 있으면 아침 8시 뒤에 스스로 확인한다(Daily.start). 잠든 서버는 Vercel이 매일 아침 깨운다(vercel.json → /api/wake).
  GitHub Actions(.github/workflows/daily-alerts.yml)도 POST /alerts/run으로 깨우지만, 예약이 자주 빠져서 보조로만 쓴다(12/23).
- 알리는 소식: 마감(기본은 3일 전·1일 전·당일), 면접 전날, 새 공고, 지난번에 떨어진 회사의 새 공고(재도전).
  종류마다 켜고 끄기와 마감 며칠 전에 알릴지는 환경설정 › 알림에서 고른다.
- 새 공고와 재도전은 하루에 1건씩만 알린다. 본문의 경력 조건이 안 맞는 공고는 뺀다.
- 새 공고는 회사가 누구나 읽게 공개한 채용 목록(BOARDS)에서 가져온 실제 공고다. 목록에 없는 회사는 확인하지 못한다.
- 서류 합격과 지원서 승인은 화면에서 누른 순간 알린다(POST /alerts/now).
- 맡긴 실제 공고와 메일 속 관심 공고가 바뀐 소식은 my_alerts.py가 여기의 tell로 보낸다.
- 같은 소식은 한 번만 보낸다. alerts 표의 기본 키를 먼저 차지한 실행만 보내므로 여러 번 불러도 겹치지 않는다.
- 재도전은 전략을 실제로 만든 뒤에만 알린다. 만들지 못하면 보내지 않고 다음 확인 때 다시 한다.
"""
import hashlib
import html
import logging
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta, timezone
from typing import Literal

import httpx
from langchain_core.language_models import BaseChatModel
from langsmith import tracing_context
from pydantic import BaseModel, Field
from sqlalchemy import JSON, Column, String, Table, Text, delete, insert, select, update
from sqlalchemy.exc import IntegrityError

from . import my_slack, notify, store as st
from .site_ai import _numbers_note, _write
from .usage import track

log = logging.getLogger(__name__)
KST = timezone(timedelta(hours=9))
MORNING = 8  # 한국 시간 8시 전에는 알리지 않는다
KEEP_DAYS = 30  # 이 기간 동안 사이트를 열지 않은 브라우저의 정보는 지운다
TOLD_DAYS = 60  # 내 슬랙으로 보낸 기록을 두는 기간. 새 공고(NEW_DAYS)를 다시 알리지 않을 만큼 길어야 한다
NEW_DAYS = 30  # 올라온 지 30일이 넘은 공고는 알리지 않는다
RETRY_DAYS = 7  # 재도전은 '새 공고가 나왔어요'라고 말하므로 7일 안의 것만
DEADLINE_DAYS = (3, 1, 0)

watches = Table(
    "alert_watches", st.meta,
    Column("id", String(64), primary_key=True),  # 브라우저가 만든 임의의 id
    Column("body", JSON, nullable=False),
    Column("jobs_on", String(10)),  # 새 공고까지 확인을 마친 날(하루 한 번)
    Column("updated_at", String(40), nullable=False),
)
alerts = Table(
    "alerts", st.meta,
    Column("id", String(64), primary_key=True),  # 같은 소식이면 같은 값
    Column("person", String(64), nullable=False, index=True),
    Column("kind", String(20), nullable=False),
    Column("text", Text, nullable=False),
    Column("detail", JSON, nullable=False),
    Column("status", String(100), nullable=False),
    Column("created_at", String(40), nullable=False),
)
agreed = Table(
    "slack_alerts", st.meta,  # '슬랙으로 받기'를 켠 계정. 내 슬랙을 연결한 사람만 켤 수 있다
    Column("owner", String(40), primary_key=True),
    Column("agreed_at", String(40), nullable=False),
)
SENDING, SENT = "보내는 중", "보냄"
LISTED = 40  # 시그 레이더 › 내 알림에 보일 만큼


class Item(BaseModel):
    company: str = Field(min_length=1, max_length=100)
    title: str = Field(default="", max_length=200)
    date: date
    ref: str = Field(default="", pattern=r"^[\w-]{0,120}$")  # 지원 건. 내 슬랙의 단추가 여는 화면


class Past(BaseModel):
    company: str = Field(min_length=1, max_length=100)
    title: str = Field(default="", max_length=200)
    reason: str = Field(min_length=1, max_length=1000)


class Watch(BaseModel):
    name: str = Field(default="", max_length=20)
    roles: list[str] = Field(default=[], max_length=20)
    years: int | None = Field(default=None, ge=0, le=60)
    jobs: bool = True  # 공고 목록을 볼지. 새 공고와 재도전을 둘 다 끄면 False
    new: bool = True
    retry: bool = True
    change: bool = True  # 맡긴 공고나 메일 속 관심 공고가 바뀐 소식
    due: bool = True  # 메일로 온 관심 공고의 마감 소식. 지원 준비 중인 공고는 끄면 deadlines가 비어서 온다
    days: list[Literal[0, 1, 3, 7]] = Field(default=list(DEADLINE_DAYS), max_length=4)  # 마감 며칠 전에 알릴지
    deadlines: list[Item] = Field(default=[], max_length=100)
    interviews: list[Item] = Field(default=[], max_length=100)
    past: list[Past] = Field(default=[], max_length=30)


class SaveWatch(BaseModel):
    id: str = Field(pattern=r"^[\w-]{8,64}$")
    watch: Watch
    check: bool = False  # '지금 확인하기'를 눌렀는지
    agree: bool = False  # 내 슬랙으로 받겠다고 방금 켰는지


class TellNow(BaseModel):
    id: str = Field(pattern=r"^[\w-]{8,64}$")
    name: str = Field(default="", max_length=20)
    kind: str = Field(pattern="^(passed|ready)$")
    company: str = Field(min_length=1, max_length=100)
    ref: str = Field(min_length=1, max_length=200)  # 지원 건. 같은 지원 건은 한 번만 알린다


# 공개 채용 목록. (회사 이름, 종류, 목록 이름)
BOARDS = [
    ("쿠팡", "greenhouse", "coupang"), ("당근", "greenhouse", "daangn"), ("크래프톤", "greenhouse", "krafton"),
    ("센드버드", "greenhouse", "sendbird"), ("몰로코", "greenhouse", "moloco"), ("포티투닷", "ashby", "42dot"),
    ("퓨리오사AI", "greenhouse", "furiosaai"), ("서울로보틱스", "greenhouse", "seoulrobotics"), ("네오위즈", "greenhouse", "neowiz"),
    ("트웰브랩스", "ashby", "twelve-labs"), ("프렌들리AI", "ashby", "friendliai"),
]
KOREA = re.compile(r"korea|seoul|pangyo|서울|판교|성남|한국", re.I)


def plain(raw: str) -> str:
    """공고 HTML → 글. Greenhouse는 HTML을 한 번 더 감싸서 준다."""
    text = re.sub(r"<(?:br|/p|/li|/h\d|/div)[^>]*>", "\n", html.unescape(raw))
    text = html.unescape(re.sub(r"<[^>]+>", "", text)).replace("\xa0", " ")
    return re.sub(r"\n\s*\n+", "\n", text).strip()


def read_board(board: tuple[str, str, str]) -> list[dict]:
    company, kind, name = board
    if kind == "greenhouse":
        rows = httpx.get(f"https://boards-api.greenhouse.io/v1/boards/{name}/jobs?content=true", timeout=30).raise_for_status().json()["jobs"]
        return [{"company": company, "board": name, "id": str(x["id"]), "title": x["title"].strip(), "url": x["absolute_url"],
                 "place": (x.get("location") or {}).get("name") or "", "on": x.get("first_published") or "", "text": x.get("content") or ""} for x in rows]
    rows = httpx.get(f"https://api.ashbyhq.com/posting-api/job-board/{name}", timeout=20).raise_for_status().json()["jobs"]
    return [{"company": company, "board": name, "id": str(x["id"]), "title": x["title"].strip(), "url": x["jobUrl"],
             "place": x.get("location") or "", "on": x.get("publishedAt") or "", "text": x.get("descriptionPlain") or ""} for x in rows]


def fetch_jobs() -> tuple[list[dict], int]:
    """공개 목록을 모두 읽는다. (공고, 읽지 못한 회사 수)"""
    def one(board):
        try:
            return read_board(board)
        except Exception as error:  # noqa: BLE001 - 한 회사가 안 되어도 나머지는 본다
            log.warning("채용 목록을 읽지 못함 %s: %s", board[2], type(error).__name__)
            return None
    with ThreadPoolExecutor(len(BOARDS)) as pool:
        found = list(pool.map(one, BOARDS))
    return [job for rows in found if rows for job in rows], sum(rows is None for rows in found)


def recent(jobs: list[dict], now: datetime, days: int = NEW_DAYS) -> list[dict]:
    """한국 근무이고 최근에 올라온 공고, 새 것부터."""
    kept = []
    for job in jobs:
        try:
            on = datetime.fromisoformat(job["on"])
        except ValueError:
            continue
        on = on if on.tzinfo else on.replace(tzinfo=UTC)
        if KOREA.search(job["place"]) and timedelta(0) <= now - on <= timedelta(days=days):
            kept.append((on, {**job, "text": plain(job["text"])}))
    return [job for _, job in sorted(kept, key=lambda row: row[0], reverse=True)]


def job_name(title: str) -> str:
    """'[쿠팡] 셀러 광고 영업 담당자 (Ads) - 10년이상' → '셀러 광고 영업 담당자'"""
    name = re.sub(r"^\s*(?:\[[^\]]*\]\s*)+", "", title)
    while (cut := re.sub(r"\s*(?:\([^()]*\)|[-–]\s*\d+\s*년\s*이상|채용|모집)\s*$", "", name)) != name:
        name = cut
    return name.strip() or title.strip()


class Pick(BaseModel):
    number: int = Field(description="가장 잘 맞는 공고 번호. 맞는 공고가 없으면 0")


PICK_PROMPT = """새로 올라온 공고 가운데 이 사람의 희망 직무와 가장 잘 맞는 공고를 하나 고른다.
- 희망 직무가 여러 개면 그중 하나의 일이 그 공고의 중심 업무이면 된다. 직무 이름이 똑같지 않아도 하는 일로 판단한다.
- 중심 업무가 희망 직무와 다르면 고르지 않는다. 맞는 공고가 하나도 없으면 0을 고른다.
- 제목에 경력 연수나 직급(인턴, 신입, 시니어, 임원)이 있으면 이 사람의 경력에 맞는지도 본다."""
VAGUE = {"기획", "전략", "관리", "운영", "서비스", "담당자", "매니저", "ai"}


def too_senior(text: str, years: int | None) -> bool:
    """공고가 요구하는 가장 낮은 경력이 이 사람보다 긴지. 적혀 있지 않으면 거르지 않는다."""
    asked = [int(n) for pair in re.findall(r"(\d{1,2})\s*년\s*(?:차\s*)?이상|(\d{1,2})\s*\+?\s*(?:or more\s+)?years", text, re.I) for n in pair if n]
    return years is not None and bool(asked) and min(asked) > years


def duties(text: str) -> str:
    """공고에서 하는 일 부분만 짧게."""
    found = re.search(r"업무\s*내용|주요\s*업무|담당\s*업무|하는 일|하게 될|What You.{0,10}Do|Responsibilit", text, re.I)
    return re.sub(r"\s+", " ", text[found.start() if found else 0:])[:300]


def pick(jobs: list[dict], watch: Watch, model: BaseChatModel | None) -> dict | None:
    """희망 직무와 가장 잘 맞는 공고. 본문의 경력 조건이 안 맞는 공고는 먼저 뺀다."""
    jobs = [job for job in jobs if not too_senior(job["text"], watch.years)][:80]
    if not jobs or not watch.roles:
        return None
    if model is None:  # 모델이 없으면 희망 직무의 낱말이 모두 제목에 있는 공고만
        roles = [words for role in watch.roles if set(words := role.lower().split()) - VAGUE]
        return next((job for job in jobs if any(all(word in job["title"].lower() for word in words) for words in roles)), None)
    years = f"{watch.years}년" if watch.years is not None else "모름"
    listed = "\n".join(f"{i}. {job['company']} | {job['title']} | {duties(job['text'])}" for i, job in enumerate(jobs, 1))
    made = _write(model, Pick, PICK_PROMPT, f"희망 직무: {', '.join(watch.roles)}\n경력: {years}\n\n공고 (회사 | 제목 | 하는 일)\n{listed}")
    return jobs[made.number - 1] if 1 <= made.number <= len(jobs) else None


class Point(BaseModel):
    quote: str = Field(description="공고에 있는 문장을 그대로 옮긴 것")
    prepare: str = Field(description="지난번 사유를 바탕으로 이번에 무엇을 어떻게 준비할지. 한두 문장")


class Retry(BaseModel):
    summary: str = Field(description="지난번과 무엇을 다르게 할지 한 문장")
    points: list[Point] = Field(description="준비할 것 3가지")


RETRY_PROMPT = """전에 떨어진 회사에 새 공고가 나왔다. 지난번 사유와 새 공고만 보고 재도전 전략을 쓴다.
- 지난번 사유에 없는 경험이나 성과를 이 사람이 했다고 쓰지 않는다. "지어내지 마세요" 같은 주의도 결과에 쓰지 않는다.
- quote는 공고 문장을 한 글자도 바꾸지 않고 옮긴다."""


def retry_strategy(job: dict, past: Past, model: BaseChatModel) -> dict:
    text = job["text"][:8000]
    squash = lambda value: re.sub(r"\s+", "", value)  # noqa: E731
    source = squash(text)
    human = f"회사: {job['company']}\n지난번 지원: {past.title}\n지난번 사유: {past.reason}\n\n새 공고: {job['title']}\n{text}"

    def valid(point: Point) -> bool:
        return len(squash(point.quote)) >= 5 and squash(point.quote) in source and not _numbers_note(point.prepare, human)

    def problems(made: Retry) -> list[str]:
        wrong = [] if len(made.points) >= 3 else ["준비할 것을 3가지 쓴다."]
        return wrong + ["quote가 공고에 없거나 자료에 없는 숫자를 썼다." for point in made.points if not valid(point)]

    made = _write(model, Retry, RETRY_PROMPT, human, problems)
    points = [point.model_dump() for point in made.points if valid(point)][:3]
    if len(points) < 2 or _numbers_note(made.summary, human):
        raise ValueError("재도전 전략을 확인하지 못함")
    return {"summary": made.summary, "points": points, "reason": past.reason}


def owner_of(watch_id: str) -> str | None:
    """내 슬랙으로 받는 줄이면 그 계정 id."""
    return watch_id.split(":")[1] if watch_id.startswith(my_slack.mark("")) else None


class Daily:
    def __init__(self, service, fetch=fetch_jobs, slack: my_slack.MySlack | None = None):
        self.service, self.fetch, self.slack = service, fetch, slack
        self.engine = service.store.engine
        self.lock = threading.Lock()
        self.ran_at = 0.0
        self.checked_on: date | None = None  # 스스로 하는 확인을 마친 날
        self.stop = threading.Event()
        self.thread: threading.Thread | None = None

    # 스스로 확인하기
    def start(self) -> None:
        self.thread = threading.Thread(target=self._loop, name="daily", daemon=True)
        self.thread.start()

    def close(self) -> None:
        self.stop.set()
        if self.thread:
            self.thread.join(timeout=5)

    def _loop(self) -> None:
        pause = 60.0  # 막 켜진 서버가 화면 요청부터 받게 1분 뒤에 시작한다
        while not self.stop.wait(pause):
            try:
                pause = 300.0 if self.morning() else 1800.0  # 못 한 것이 있으면 30분 뒤에 다시
            except Exception as error:  # noqa: BLE001 - 확인은 멈추지 않는다
                log.warning("아침 확인 실패: %s", type(error).__name__)
                pause = 1800.0

    def morning(self, now: datetime | None = None) -> bool:
        """아침 8시가 지났고 오늘 아직 안 했으면 한 번 확인한다. 다시 할 것이 남았으면 False."""
        now = now or datetime.now(UTC)
        today = now.astimezone(KST).date()
        if self.checked_on == today or now.astimezone(KST).hour < MORNING:
            return True
        result = self.run(now)
        if result["ok"] and "reason" not in result:
            self.checked_on = today
        return result["ok"]

    # 브라우저가 보낸 정보. owner가 있으면 내 슬랙을 연결한 계정이다
    def save(self, watch_id: str, watch: Watch, owner: str | None = None, agree: bool = False) -> bool:
        """켠 적이 없거나 슬랙 연결이 끊긴 계정이면 저장하지 않고 False."""
        body = watch.model_dump(mode="json")
        with self.engine.begin() as db:
            if owner:
                db.execute(delete(watches).where(watches.c.id == watch_id))  # 이 브라우저가 팀 채널로 맡겨 둔 것. 두 곳으로 가지 않게
                if not db.execute(select(my_slack.links.c.owner).where(my_slack.links.c.owner == owner)).first():
                    return False
                if not db.execute(select(agreed.c.owner).where(agreed.c.owner == owner)).first():
                    if not agree:
                        return False
                    db.execute(insert(agreed).values(owner=owner, agreed_at=st.now()))
                # 지원 현황은 브라우저마다 다를 수 있어서 따로 둔다. 같은 소식은 계정에 한 번만 간다
                watch_id = f"{my_slack.mark(owner)}:{hashlib.sha256(watch_id.encode()).hexdigest()[:20]}"
            if not db.execute(update(watches).where(watches.c.id == watch_id).values(body=body, updated_at=st.now())).rowcount:
                db.execute(insert(watches).values(id=watch_id, body=body, updated_at=st.now()))
        return True

    def remove(self, watch_id: str, owner: str | None = None) -> None:
        """끄기. 내 슬랙이면 모든 브라우저가 맡긴 것을 지운다. 보낸 기록은 같은 소식을 또 보내지 않게 남긴다."""
        with self.engine.begin() as db:
            if owner:
                db.execute(delete(agreed).where(agreed.c.owner == owner))
                db.execute(delete(watches).where(watches.c.id.startswith(f"{my_slack.mark(owner)}:", autoescape=True)))
                return
            db.execute(delete(watches).where(watches.c.id == watch_id))
            db.execute(delete(alerts).where(alerts.c.person == watch_id))

    def forget(self, owner: str) -> None:
        """슬랙 연결을 끊었다. 맡긴 것과 보낸 기록을 모두 지운다."""
        self.remove("", owner)
        with self.engine.begin() as db:
            db.execute(delete(alerts).where(alerts.c.person == my_slack.mark(owner)))

    def agreed_at(self, owner: str) -> str | None:
        with self.engine.connect() as db:
            return db.execute(select(agreed.c.agreed_at).where(agreed.c.owner == owner)).scalar()

    def _open(self, owner: str) -> bool:
        """켜 두었고, 슬랙이 아직 받아 주는 주소인지. 막힌 주소로는 다시 연결할 때까지 보내지 않는다."""
        if not self.slack or not self.agreed_at(owner):
            return False
        link = self.slack.status(owner)
        return link["on"] and not link["error"]

    def wants(self, owner: str) -> Watch | None:
        """내 슬랙으로 받는 사람이 마지막으로 고른 종류. 받지 않으면 None."""
        if not self._open(owner):
            return None
        mine = watches.c.id.startswith(f"{my_slack.mark(owner)}:", autoescape=True)
        with self.engine.connect() as db:
            body = db.execute(select(watches.c.body).where(mine).order_by(watches.c.updated_at.desc()).limit(1)).scalar()
        return Watch.model_validate(body or {})

    def listed(self, watch_id: str, owner: str | None = None) -> list[dict]:
        with self.engine.connect() as db:
            body = None if owner else db.execute(select(watches.c.body).where(watches.c.id == watch_id)).scalar()
        person = my_slack.mark(owner) if owner else (body or {}).get("name") or watch_id
        query = select(alerts.c.id, alerts.c.kind, alerts.c.text, alerts.c.detail, alerts.c.status, alerts.c.created_at)
        with self.engine.connect() as db:
            rows = db.execute(query.where(alerts.c.person == person, alerts.c.text != "").order_by(alerts.c.created_at.desc()).limit(LISTED)).mappings()
            return [dict(row) for row in rows]

    # 보내기
    @staticmethod
    def key(person: str, *parts: str) -> str:
        return hashlib.sha256("|".join((person, *parts)).encode()).hexdigest()

    def done(self, key: str) -> bool:
        with self.engine.connect() as db:
            status = db.execute(select(alerts.c.status).where(alerts.c.id == key)).scalar()
        return status in (SENDING, SENT)

    def told_today(self, person: str, kind: str, today: date) -> bool:
        with self.engine.connect() as db:
            times = db.execute(select(alerts.c.created_at).where(
                alerts.c.person == person, alerts.c.kind == kind, alerts.c.status.in_((SENDING, SENT)))).scalars().all()
        return any(datetime.fromisoformat(at).astimezone(KST).date() == today for at in times)

    def tell(self, person: str, kind: str, parts: tuple[str, ...], text: str, detail: dict | None = None,
             owner: str | None = None, message: dict | None = None) -> str | None:
        """한 번만 보낸다. 이미 보낸 소식이면 None, 아니면 "보냄" 또는 "보내지 못함(이유)". 실패한 소식은 다음에 다시 보낸다.

        owner: 내 슬랙으로 보낼 계정. message는 그 슬랙에 보일 모양이고 text는 사이트에 남는 기록이다. 없으면 팀 채널에 text를 보낸다.
        """
        key = self.key(person, kind, *parts)
        row = {"text": text, "detail": detail or {}, "status": SENDING, "created_at": st.now()}
        try:
            with self.engine.begin() as db:
                if owner and not db.execute(select(agreed.c.owner).where(agreed.c.owner == owner)).first():
                    return None  # 그사이 껐거나 계정을 지웠다
                db.execute(insert(alerts).values(id=key, person=person, kind=kind, **row))
        except IntegrityError:
            with self.engine.begin() as db:
                failed = (alerts.c.id == key) & alerts.c.status.startswith("보내지 못함")
                if not db.execute(update(alerts).where(failed).values(**row)).rowcount:
                    return None
        try:
            error = self.slack.send(owner, message or {"text": my_slack.safe(text)}) if owner else self.service.notifier(self.service.settings, text)
        except Exception as problem:  # noqa: BLE001 - 주소가 오류 글에 섞일 수 있어 종류만 남긴다
            error = type(problem).__name__
        status = f"보내지 못함({error})"[:100] if error else SENT
        with self.engine.begin() as db:
            db.execute(update(alerts).where(alerts.c.id == key).values(status=status))
        return status

    def tell_now(self, body: TellNow, owner: str | None = None) -> str | None:
        text = notify.passed_text(body.company) if body.kind == "passed" else notify.ready_text(body.company)
        if not owner:
            return self.tell(body.name or body.id, body.kind, (body.ref,), text)
        if body.kind == "passed":  # 로그인한 사람의 준비 자료는 저절로 만들지 않으니, 만들어 뒀다고 말하지 않는다
            text = f"{body.company} 서류 합격을 축하해요!\n면접 일정을 적어 두고 예상 질문으로 연습해 보세요."
        target = body.ref.rsplit(":", 1)[-1]
        page = f"/applications/{target}" if body.kind == "passed" and re.fullmatch(r"[\w-]{1,120}", target) else "/applications"
        message = self.card("🎉" if body.kind == "passed" else "✅", text, (), [("면접 준비하기" if body.kind == "passed" else "지원서 보기", page)])
        return self.tell(my_slack.mark(owner), body.kind, (body.ref,), text, owner=owner, message=message)

    def card(self, emoji: str, text: str, facts, buttons: list[tuple[str, str]]) -> dict:
        """두 줄 문구(notify.py)를 내 슬랙 모양으로. 첫 줄은 제목, facts는 굵은 공고 이름과 날짜, '/'로 시작하는 단추 주소는 우리 사이트다."""
        head, _, rest = text.partition("\n")
        name, *more = [my_slack.safe(fact) for fact in facts if fact] or [""]
        site = self.service.settings.site_url.rstrip("/")
        return my_slack.card(f"{emoji} {head}", ["\n".join([f"*{name}*", *more]) if name else "", my_slack.safe(rest)],
                             [(label, site + url if url.startswith("/") else url) for label, url in buttons])

    # 매일 확인
    def run(self, now: datetime | None = None, force: bool = False, gap: float = 0, owner: str | None = None) -> dict:
        """맡긴 사람마다 소식을 확인한다. force가 아니면 아침 8시(한국) 전에는 하지 않는다. gap초 안에 또 부르면 쉰다.

        owner: 방금 켜거나 '지금 확인하기'를 누른 계정. 그 사람 것만 보고, 앞선 확인이 끝나기를 잠깐 기다린다.
        """
        now = now or datetime.now(UTC)
        if not force and now.astimezone(KST).hour < MORNING:
            return {"ok": True, "reason": "too_early"}
        if not self.lock.acquire(timeout=60 if owner else 0):
            return {"ok": True, "reason": "busy"}
        try:
            if not owner:
                if self.ran_at and time.monotonic() - self.ran_at < gap:
                    return {"ok": True, "reason": "just_ran"}
                self.ran_at = time.monotonic()
            rows = self._rows(now, owner)
            if not rows and not notify.slack_ready(self.service.settings):
                return {"ok": False, "reason": "slack_off"}
            today = now.astimezone(KST).date()
            waiting = [row for row in rows if row["body"].get("jobs") and (force or row["jobs_on"] != today.isoformat())]
            jobs, missed = self.fetch() if waiting else ([], 0)
            count = {"watches": len(rows), "sent": 0, "failed": 0, "boards_missed": missed}
            month, week = recent(jobs, now), recent(jobs, now, RETRY_DAYS)
            # 날짜 소식을 모두 보낸 뒤에 공고를 고른다. 고르는 데 시간이 걸려도 마감 알림이 늦지 않게
            steps = [(self._dates, row) for row in rows] + [(self._jobs, row) for row in waiting if missed < len(BOARDS)]
            for step, row in steps:
                try:
                    step(row, month, week, today, count)
                except Exception as error:  # noqa: BLE001 - 한 사람 때문에 나머지가 멈추지 않게
                    log.warning("자동 알림 확인 실패: %s", type(error).__name__)
                    count["failed"] += 1
            return {"ok": count["failed"] == 0 and missed < len(BOARDS), **count}
        finally:
            self.lock.release()

    def _rows(self, now: datetime, owner: str | None) -> list[dict]:
        """오래된 것을 지우고, 지금 보낼 수 있는 줄만."""
        old = lambda days: (now - timedelta(days=days)).isoformat()  # noqa: E731
        with self.engine.begin() as db:
            db.execute(delete(watches).where(watches.c.updated_at < old(KEEP_DAYS)))
            db.execute(delete(alerts).where(alerts.c.person.startswith(my_slack.mark("")), alerts.c.created_at < old(TOLD_DAYS)))
            rows = [dict(row) for row in db.execute(select(watches)).mappings()]
        team, mine = notify.slack_ready(self.service.settings), {}
        for row in rows:
            row["owner"] = person = owner_of(row["id"])
            if person and person not in mine:
                mine[person] = owner in (None, person) and self._open(person)
        return [row for row in rows if (mine[row["owner"]] if row["owner"] else team and not owner)]

    def _teller(self, row: dict, watch: Watch, count: dict):
        owner = row["owner"]
        person = my_slack.mark(owner) if owner else watch.name or row["id"]

        def tell(kind: str, parts: tuple[str, ...], text: str, detail: dict, *shape) -> bool:
            status = self.tell(person, kind, parts, text, detail, owner, self.card(shape[0], text, *shape[1:]) if owner else None)
            count["sent"] += status == SENT
            count["failed"] += status not in (None, SENT)
            return status in (None, SENT)

        return person, tell

    def _dates(self, row: dict, _month, _week, today: date, count: dict) -> None:
        watch = Watch.model_validate(row["body"])
        _, tell = self._teller(row, watch, count)
        page = lambda item: f"/applications/{item.ref}" if item.ref else "/applications"  # noqa: E731
        day = lambda item: f"{item.date.month}월 {item.date.day}일"  # noqa: E731
        for item in watch.deadlines:
            left = (item.date - today).days
            if left in watch.days:
                tell("deadline", (item.company, item.title, str(item.date), str(left)), notify.deadline_text(item.company, left), {"title": item.title},
                     "⏰", (item.title, f"{day(item)} 마감"), [("이어서 준비하기", page(item))])
        for item in watch.interviews:
            if (item.date - today).days == 1:
                tell("eve", (item.company, item.title, str(item.date)), notify.eve_text(item.company), {"title": item.title},
                     "🗓️", (item.title, f"{day(item)} 면접"), [("면접 준비하기", page(item))])

    def _jobs(self, row: dict, jobs: list[dict], newest: list[dict], today: date, count: dict) -> None:
        watch = Watch.model_validate(row["body"])
        person, tell = self._teller(row, watch, count)
        past = {name: found for name, _, _ in BOARDS if (found := next((p for p in watch.past if name in p.company), None))}

        def unsent(kind: str, rows: list[dict]) -> list[dict]:
            return [job for job in rows if not self.done(self.key(person, kind, job["board"], job["id"]))]

        others = unsent("new", [job for job in jobs if job["company"] not in past])
        again = unsent("retry", [job for job in newest if job["company"] in past])
        model = self.service.model_light or self.service.model
        ok = True
        with tracing_context(enabled=False), track(self.service.settings.run_token_limit):
            # 새 공고와 재도전은 하루에 1건씩만
            job = pick(others, watch, model) if watch.new and not self.told_today(person, "new", today) else None
            if job:
                text = notify.new_text(watch.name, job["company"], job_name(job["title"]))
                ok = tell("new", (job["board"], job["id"]), text, {"title": job["title"], "url": job["url"]},
                          "✨", (job["title"], job["place"]), [("공고 보기", job["url"]), ("지난 알림 보기", "/inbox?tab=notifications")])
            # 모델이 없으면 전략을 만들 수 없으니 재도전은 알리지 않는다
            job = pick(again, watch, model) if watch.retry and model and not self.told_today(person, "retry", today) else None
            if job:
                strategy = retry_strategy(job, past[job["company"]], model)
                detail = {"title": job["title"], "url": job["url"], "strategy": strategy}
                ok = tell("retry", (job["board"], job["id"]), notify.retry_text(job["company"]), detail,
                          "💪", (job["title"], strategy["summary"]), [("재도전 전략 보기", "/inbox?tab=notifications"), ("공고 보기", job["url"])]) and ok
        if ok:
            with self.engine.begin() as db:
                db.execute(update(watches).where(watches.c.id == row["id"]).values(jobs_on=today.isoformat()))
