"""지켜보던 공고가 바뀌거나 마감이 다가온 소식을 내 슬랙으로 (12/27 다라).

찾는 일은 이미 하고 있던 곳이 한다. 여기서는 찾은 것을 '무엇이 바뀌었는지, 며칠 남았는지'로 적어 보내기만 한다.
- 맡긴 실제 공고: 아침에 다시 읽은 결과(recheck.py). 글자만 바뀐 공고는 시그가 조용히 넘기므로 보내지 않는다.
- 메일로 온 관심 공고: 읽은 메일의 '바뀜'과 '마감 임박'(alert_mails.py). 메일 한 통에 한 건만, 켠 뒤에 온 3일 안의 메일만 보낸다.

환경설정의 '슬랙으로 받기'를 켜고 내 슬랙을 연결한 사람만 받는다. 팀 시연 채널로는 보내지 않는다.
두 번 보내지 않는 것과 보낸 기록은 daily.Daily.tell이 맡는다. 메일에 적힌 것 말고는 지어내지 않는다.
"""
import logging
import re
from datetime import UTC, date, datetime

from sqlalchemy import select

from . import data, notify
from .alert_mails import key_of, last_day, notes
from .daily import KST, Daily
from .mail_pick import FRESH, name_of
from .my_slack import card, mark, safe
from .steps.deadline import company, title

log = logging.getLogger(__name__)
MAX_SHOWN = 5  # 슬랙 한 건에 적을 공고. 나머지는 홈에서 본다


def bullets(name: str, lines: list[str]) -> str:
    return f"*{name}*\n" + "\n".join(f"• {safe(line)}" for line in lines)


# 맡긴 실제 공고
def tell_change(daily: Daily, owner: str, run: dict, now: datetime | None = None) -> str | None:
    """시그가 스스로 다시 판단한 공고 하나(service.execute의 결과). 달라진 점이 없으면 보내지 않는다."""
    watch, result = daily.wants(owner), run["result"] or {}
    closed = (result.get("decision") or {}).get("reason_code") == "POSTING_CLOSED"
    changes = result.get("changes") or []
    if not watch or not watch.change or not (closed or changes):
        return None
    posting = data.event_text(data.event(run["event_id"]))
    name, job = company(posting), title(posting)
    site, row = daily.service.settings.site_url.rstrip("/"), daily.service.store.real_latest(run["job_id"]) or {}
    link = [("공고 보기", row["url"])] if row.get("url") else []
    if closed:
        head, body = f"{name} 공고가 마감됐어요", "회사 채용 목록에서 내려갔어요. 이제 지원할 수 없어요."
        message = card(f"🔕 {head}", [f"*{safe(job)}*", body], [("다른 공고 보기", f"{site}/jobs")])
        lines = [body]
    else:
        head, lines = f"{name} 공고가 바뀌었어요", notify.change_lines(changes)
        after = []
        due = re.search(r"\d{4}-\d{2}-\d{2}", ((result.get("facts") or {}).get("deadline") or {}).get("value") or "")
        left = (date.fromisoformat(due[0]) - (now or datetime.now(UTC)).astimezone(KST).date()).days if due else -1
        if left >= 0:
            after.append(f"{notify.left_text(left)}.")
        made = (result.get("draft") or {}).get("kind") == "resume_revision"
        if made:
            after.append("바뀐 조건에 맞춘 경력기술서 수정안도 준비했어요.")
        page = f"{site}/inbox?tab={'approvals' if made else 'activity'}"
        message = card(f"🔔 {head}", [f"*{safe(job)}*", bullets("무엇이 바뀌었나요?", lines), "\n".join(after)], [("이어서 준비하기", page), *link])
        lines = lines + after
    return daily.tell(mark(owner), "change", (run["job_id"], str(run["version"])), "\n".join([head, *lines]),
                      {"title": job} | ({"url": row["url"]} if link else {}), owner, message)


# 메일로 온 관심 공고
def _due(item: dict, received: date) -> date | None:
    """마감일. 따로 적혀 있지 않으면 '마감일 12/31 → 1/10'처럼 달라진 점의 마지막 날짜에서 찾는다."""
    change = item.get("change") or ""
    return last_day(item.get("deadline") or "", received) or (last_day(re.split(r"→|->|⇒|➔", change)[-1], received) if re.search(r"마감|D-", change) else None)


def _lines(item: dict, due: date | None, today: date) -> list[str]:
    lines = []
    if item["kind"] == "바뀜":
        lines.append(f"달라진 점: {item['change']}" if item.get("change") else "무엇이 바뀌었는지는 메일에 없어요. 공고에서 확인해 주세요.")
    if due and due >= today:
        lines.append(f"{due.month}월 {due.day}일 마감 · {notify.left_text((due - today).days)}")
    elif item["kind"] == "마감 임박":
        lines.append(item.get("change") or item.get("deadline") or "마감이 다가와요. 마감일은 공고에서 확인해 주세요.")
    return lines


def _mail(mail: dict, kinds: set[str], today: date, site: str) -> tuple[str, dict, dict] | None:
    """(사이트에 남길 글, 자세한 것, 슬랙 글). 알릴 공고가 없으면 None."""
    received, found = datetime.fromisoformat(mail["received_at"]).astimezone(KST).date(), {}
    for item in mail["items"]:
        due = _due(item, received)
        if item["kind"] in kinds and not (item["kind"] == "마감 임박" and due and due < today):
            found.setdefault(key_of(item), (item, _lines(item, due, today)))
    if not found:
        return None
    rows = list(found.values())
    first, _ = rows[0]
    if len(rows) == 1:
        head = f"{first['company'] or '관심'} 공고{'가 바뀌었어요' if first['kind'] == '바뀜' else ' 마감이 다가와요'}"
    else:
        changed = sum(item["kind"] == "바뀜" for item, _ in rows)
        what = "가 바뀌었어요" if changed == len(rows) else "의 마감이 다가와요" if not changed else "에 새 소식이 있어요"
        head = f"관심 공고 {len(rows)}개{what}"
    parts = ["\n".join([f"*{safe(name_of(item))}*", *map(safe, lines)]) for item, lines in rows[:MAX_SHOWN]]
    if len(rows) > MAX_SHOWN:
        parts.append(f"그 밖의 {len(rows) - MAX_SHOWN}개는 사이트에서 볼 수 있어요.")
    parts.append(f"{safe(mail['source'])} 메일에서 찾았어요.")
    link = first["link"] if len(rows) == 1 else None
    message = card(f"{'🔔' if first['kind'] == '바뀜' else '⏰'} {head}", parts,
                   [("이어서 준비하기", f"{site.rstrip('/')}/dashboard#mail-news"), *([("공고 보기", link)] if link else [])])
    text = "\n".join([head, *(f"{name_of(item)}: {' · '.join(lines)}" for item, lines in rows[:MAX_SHOWN])])
    return text, {"title": first["title"]} | ({"url": link} if link else {}), message


def tell_mails(daily: Daily, owner: str, now: datetime | None = None) -> None:
    """새로 읽은 메일의 소식을 보낸다. 오류는 내지 않는다. 메일은 이미 읽었고 홈에는 보인다."""
    now = now or datetime.now(UTC)
    try:
        watch = daily.wants(owner)
        kinds = {kind for kind, on in (("바뀜", watch.change), ("마감 임박", watch.due)) if on} if watch else set()
        if not kinds:
            return
        since = max(daily.agreed_at(owner) or now.isoformat(), (now - FRESH).isoformat())
        with daily.engine.connect() as db:
            rows = db.execute(select(notes).where(notes.c.owner == owner, notes.c.received_at >= since).order_by(notes.c.received_at)).mappings().all()
        for mail in rows:
            if made := _mail(dict(mail), kinds, now.astimezone(KST).date(), daily.service.settings.site_url):
                text, detail, message = made
                daily.tell(mark(owner), "mail", (mail["mail_id"],), text, detail, owner, message)
    except Exception as error:  # noqa: BLE001 - 메일 내용이 오류 글에 섞일 수 있어 종류만 남긴다
        log.warning("메일 속 관심 공고 알림 실패: %s", type(error).__name__)
