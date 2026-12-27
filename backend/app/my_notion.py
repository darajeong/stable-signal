"""각자 자기 노션 페이지를 읽어 오고, 경력기술서를 새 페이지로 넣기 (12/27 다라).

노션은 주인이 허락한 페이지만 열어 준다. 로그인한 사람이 자기 노션에서 만든 연결의 토큰을 붙여넣으면, 그 연결에 허락한 페이지만 읽는다.
- 토큰은 비밀번호처럼 다룬다: 잠가서 저장하고(my_slack.box), 화면·로그·실행 기록에 남기지 않는다.
- 노션 주소에서 페이지 번호만 꺼내 노션 공식 주소(api.notion.com)만 부른다. 붙여넣은 주소를 그대로 열지 않는다.
- 읽은 글과 넣는 글은 저장하지 않는다.
- 쓰기는 고른 페이지 아래에 새 페이지를 만드는 것뿐이다. 이미 있는 노션 글을 고치거나 지우지 않는다. 노션 연결의 Insert content가 켜져 있어야 한다.
"""
import logging
import re
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

import httpx
from cryptography.fernet import InvalidToken
from sqlalchemy import Column, String, Table, Text, delete, insert, select

from . import notify  # noqa: F401 - httpx가 요청 주소를 로그에 적지 않게 막는 설정이 여기 있다
from . import store as st
from .config import Settings
from .my_slack import box

log = logging.getLogger(__name__)
API = "https://api.notion.com/v1"
VERSION = "2026-03-11"  # 이 판은 데이터베이스 줄의 칸을 모두 돌려준다. 다음 판(2026-12-01)은 제목만 준다
TOKEN = re.compile(r"[A-Za-z0-9_-]{30,200}")
MAX_PAGES, MAX_PAGE, MAX_TEXT = 60, 8_000, 70_000
MAX_DEPTH = 6  # 하위 페이지를 몇 단계까지 따라가는지
KINDS = {"h1": "heading_1", "h2": "heading_2", "h3": "heading_3", "p": "paragraph", "li": "bulleted_list_item"}  # 화면의 줄 종류 → 노션 블록
TOGETHER = 3  # 한 번에 같이 여는 페이지 수. 노션은 1초에 3번쯤 받는다
SECONDS = 38  # 화면 중계가 55초에 끊는다. 다 못 읽었으면 읽은 데까지 돌려준다

links = Table(
    "notion_links", st.meta,
    Column("owner", String(40), primary_key=True),  # 로그인 계정 id
    Column("box", Text, nullable=False),  # 잠근 토큰
    Column("name", String(200), nullable=False),  # 노션 워크스페이스 이름
    Column("created_at", String(40), nullable=False),
)


class NotionError(Exception):
    """화면에 그대로 보여 줄 이유. code: 화면이 무엇을 안내할지 고르는 이름."""

    def __init__(self, text: str, code: str = "failed"):
        super().__init__(text)
        self.code = code


def page_id(url: str) -> str | None:
    """노션 주소에서 32자리 번호. 보기 번호(?v=)는 쓰지 않고, 옆으로 연 페이지(?p=)는 그 페이지를 읽는다."""
    try:
        parts = urlsplit(url.strip())
    except ValueError:
        return None
    host = (parts.hostname or "").lower()
    if parts.scheme != "https" or not any(host == h or host.endswith("." + h) for h in ("notion.so", "notion.com", "notion.site")):
        return None
    side = re.search(r"(?:^|&)p=([0-9a-f]{32})(?:&|$)", parts.query)
    found = [side.group(1)] if side else re.findall(r"[0-9a-f]{32}(?![0-9a-f])", parts.path.replace("-", "").lower())
    return found[-1] if found else None


def plain(rich: list[dict] | None) -> str:
    return "".join(part.get("plain_text", "") for part in rich or []).strip()


def cell(prop: dict) -> str:
    """데이터베이스 칸 하나를 글자로. 사람·이메일·전화번호·파일은 옮기지 않는다."""
    kind = prop.get("type", "")
    value = prop.get(kind)
    if kind == "rich_text":
        return plain(value)
    if kind == "date" and value:
        return value["start"] + (f" ~ {value['end']}" if value.get("end") else "")
    if kind in ("select", "status") and value:
        return value["name"]
    if kind == "multi_select":
        return ", ".join(v["name"] for v in value or [])
    if kind == "number" and value is not None:
        return str(value)
    if kind == "formula" and value:
        return str(value.get("string") or value.get("number") or "")
    return ""


def title_of(page: dict) -> str:
    return next((plain(p["title"]) for p in page.get("properties", {}).values() if p.get("type") == "title"), "")


INSIDE = re.compile(r"<(page|database) url=\"([^\"]+)\"(?:[^>]*>([^<]*)</\1>)?")


def tidy(markdown: str) -> str:
    """노션 마크다운에서 글만 남긴다. 그림과 파일 주소에는 잠깐 쓰는 열쇠가 들어 있어서 지운다."""
    text = re.sub(r"!\[([^\]]*)\]\([^)]*\)", r"\1", markdown)
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"</t[dh]>\s*<t[dh][^>]*>", " | ", text)
    text = re.sub(r"<br\s*/?>", "\n", text)
    text = re.sub(r"</?[a-z][a-z_-]*(?:\s[^<>]*)?/?>", "", text)
    text = re.sub(r"\s*\{(?:color|toggle)=[^}]*\}", "", text)
    return re.sub(r"\n\s*\n\s*\n+", "\n\n", "\n".join(line.strip("\t ") if line.strip() else "" for line in text.splitlines())).strip()


class MyNotion:
    def __init__(self, settings: Settings, engine, http: httpx.Client | None = None, sleep=time.sleep):
        self.settings, self.engine, self.sleep = settings, engine, sleep
        self.http = http or httpx.Client(timeout=15, follow_redirects=False)

    @property
    def ready(self) -> bool:
        return bool(self.settings.google_client_secret)

    def _row(self, owner: str) -> dict | None:
        if not self.ready:
            return None
        with self.engine.connect() as db:
            row = db.execute(select(links).where(links.c.owner == owner)).mappings().first()
        return dict(row) if row else None

    def status(self, owner: str) -> dict:
        row = self._row(owner)
        return {"ready": self.ready, "on": bool(row), "name": row["name"] if row else None}

    def _token(self, owner: str) -> str:
        row = self._row(owner)
        if not row:
            raise NotionError("노션이 연결되어 있지 않아요.", "off")
        try:
            return box(self.settings, "notion-link").decrypt(row["box"].encode()).decode()
        except InvalidToken:
            raise NotionError("노션 연결이 끝났어요. 토큰을 새로 만들어 다시 연결해 주세요.", "token") from None

    def _call(self, token: str, method: str, path: str, ends: float = 0, writing: bool = False, **kwargs) -> dict:
        """노션은 1분에 180번쯤 받는다. 넘으면 기다렸다가 다시 부른다. 오류 글에는 토큰도 주소도 넣지 않는다."""
        for attempt in range(5):
            try:
                res = self.http.request(method, API + path, headers={"Authorization": f"Bearer {token}", "Notion-Version": VERSION}, **kwargs)
            except httpx.HTTPError as error:
                log.warning("노션 읽기 실패: %s", type(error).__name__)
                raise NotionError("노션에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.") from None
            if res.status_code not in (429, 529) or attempt == 4 or (ends and time.monotonic() > ends):
                break
            self.sleep(min(float(res.headers.get("Retry-After") or 1), 5))
        if res.status_code == 200:
            return res.json()
        if res.status_code == 401:
            raise NotionError("노션 연결이 끝났어요. 토큰을 새로 만들어 다시 연결해 주세요.", "token")
        if res.status_code == 403 and writing:
            raise NotionError("노션 연결에 글을 넣는 허락이 아직 없어요.", "write")
        if res.status_code in (400, 403, 404) and not (writing and res.status_code == 400):
            raise NotionError("노션에서 이 페이지를 아직 허락하지 않았어요.", "closed")
        raise NotionError(f"노션이 바빠서 {'넣지' if writing else '읽지'} 못했어요. 잠시 뒤 다시 해 주세요.")

    def connect(self, owner: str, token: str) -> dict:
        if not self.ready:
            raise NotionError("노션 연결은 아직 준비 중이에요.")
        token = token.strip()
        if not TOKEN.fullmatch(token):
            raise NotionError("노션 토큰 모양이 아니에요. API token을 통째로 복사해서 붙여넣어 주세요.")
        try:
            me = self._call(token, "GET", "/users/me")
        except NotionError as error:
            if error.code in ("token", "closed"):
                raise NotionError("노션이 이 토큰을 받아 주지 않았어요. 토큰을 다시 복사해 주세요.", "token") from None
            raise
        name = str((me.get("bot") or {}).get("workspace_name") or "내 노션")[:200]
        with self.engine.begin() as db:
            db.execute(delete(links).where(links.c.owner == owner))
            db.execute(insert(links).values(owner=owner, box=box(self.settings, "notion-link").encrypt(token.encode()).decode(), name=name, created_at=st.now()))
        return self.status(owner)

    def disconnect(self, owner: str) -> None:
        with self.engine.begin() as db:
            db.execute(delete(links).where(links.c.owner == owner))

    def _rows(self, token: str, database: str, ends: float) -> tuple[str, list[dict], bool]:
        """(데이터베이스 이름, 최근에 고친 줄, 더 있는지)"""
        found = self._call(token, "GET", f"/databases/{database}", ends)
        rows, more = [], False
        for source in found.get("data_sources", [])[:3]:
            got = self._call(token, "POST", f"/data_sources/{source['id']}/query", ends,
                             json={"page_size": MAX_PAGES, "sorts": [{"timestamp": "last_edited_time", "direction": "descending"}]})
            rows += [row for row in got.get("results", []) if row.get("object") == "page"]
            more = more or bool(got.get("has_more"))
        return plain(found.get("title")) or "데이터베이스", rows, more

    def read(self, owner: str, url: str) -> dict:
        """페이지면 그 글과 하위 페이지를 위에서부터 차례로, 데이터베이스면 줄마다 한 페이지씩 읽는다. more: 다 읽지 못하고 남은 페이지가 있는지"""
        token = self._token(owner)
        target = page_id(url)
        if not target:
            raise NotionError("노션 페이지 주소가 아니에요. 노션에서 '링크 복사'로 가져온 주소를 넣어 주세요.", "url")
        ends = time.monotonic() + SECONDS
        pages: list[dict] = []
        todo: deque[dict] = deque()
        seen, size, more = {target}, 0, False

        def body(page: str) -> str:
            return self._call(token, "GET", f"/pages/{page}/markdown", ends, params={"markdown_version": "v2"}).get("markdown", "")

        def keep(title: str, text: str) -> None:
            nonlocal size, more
            most = min(MAX_PAGE if pages else MAX_TEXT, MAX_TEXT - size)
            more = more or len(text) > most
            if text[:most].strip():
                pages.append({"title": title[:200], "text": text[:most]})
                size += len(text[:most])

        def below(text: str, depth: int) -> None:
            """이 글 안에 있는 페이지와 데이터베이스를 읽을 줄에 세운다. 같은 페이지는 한 번만 읽는다."""
            nonlocal more
            for kind, link, title in INSIDE.findall(text):
                inner = page_id(link)
                if inner and inner not in seen:
                    seen.add(inner)
                    if depth < MAX_DEPTH:
                        todo.append({"kind": kind, "id": inner, "title": title.strip(), "cells": [], "depth": depth + 1})
                    else:
                        more = True

        def rows_of(database: str, depth: int) -> tuple[str, list[dict], bool]:
            name, rows, rest = self._rows(token, database, ends)
            return name, [{"kind": "page", "id": row["id"], "title": title_of(row), "depth": depth + 1,
                           "cells": [f"{key}: {value}" for key, prop in row.get("properties", {}).items() if (value := cell(prop))]} for row in rows], rest

        def fetch(item: dict):
            """페이지면 (이름, 글), 데이터베이스면 (이름, 줄, 더 있는지). 허락하지 않은 것은 None, 노션이 바빠서 못 읽은 것은 False"""
            try:
                if item["kind"] == "database":
                    return rows_of(item["id"], item["depth"])
                title = item["title"] or title_of(self._call(token, "GET", f"/pages/{item['id']}", ends))
                return title, body(item["id"])
            except NotionError as error:
                if error.code == "token":
                    raise
                return None if error.code == "closed" else False

        def queue_rows(rows: list[dict]) -> None:
            fresh = [row for row in rows if row["id"].replace("-", "") not in seen]
            seen.update(row["id"].replace("-", "") for row in fresh)
            todo.extend(fresh)

        try:
            page = self._call(token, "GET", f"/pages/{target}", ends)
        except NotionError as error:
            if error.code != "closed":
                raise
            title, rows, more = rows_of(target, 0)  # 페이지가 아니면 데이터베이스다. 그것도 아니면 허락하지 않은 것
            queue_rows(rows)
        else:
            title, text = title_of(page) or "노션 페이지", body(target)
            keep(title, tidy(text))
            below(text, 0)
        with ThreadPoolExecutor(TOGETHER) as pool:
            while todo and time.monotonic() < ends and size < MAX_TEXT and len(pages) < MAX_PAGES:
                batch = [todo.popleft() for _ in range(min(TOGETHER, len(todo), MAX_PAGES - len(pages)))]
                for item, got in zip(batch, pool.map(fetch, batch)):
                    if got is False:
                        more = True
                    elif got and item["kind"] == "database":
                        queue_rows(got[1])
                        more = more or got[2]
                    elif got:
                        keep(got[0], "\n".join([*item["cells"], tidy(got[1])]))
                        below(got[1], item["depth"])
        return {"title": title, "pages": pages, "more": more or bool(todo)}

    def places(self, owner: str) -> list[dict]:
        """경력기술서를 넣을 수 있는 페이지. 허락한 페이지 가운데 최근에 고친 순서로. 데이터베이스의 줄은 뺀다."""
        found = self._call(self._token(owner), "POST", "/search", time.monotonic() + SECONDS, json={
            "filter": {"property": "object", "value": "page"}, "sort": {"timestamp": "last_edited_time", "direction": "descending"}, "page_size": 100})
        return [{"id": page["id"].replace("-", ""), "title": title_of(page)[:200] or "제목 없는 페이지"} for page in found.get("results", [])
                if page.get("object") == "page" and not page.get("in_trash") and (page.get("parent") or {}).get("type") not in ("database_id", "data_source_id")][:50]

    def write(self, owner: str, parent: str, title: str, lines: list[dict]) -> dict:
        """고른 페이지 아래에 새 페이지를 만들고 글을 위에서부터 100줄씩 넣는다. more: 노션이 중간에 멈춰서 앞부분만 들어갔는지"""
        token, ends = self._token(owner), time.monotonic() + SECONDS
        blocks = [{"object": "block", "type": (kind := KINDS[line["tag"]]), kind: {"rich_text": [
            {"type": "text", "text": {"content": line["text"][at:at + 2000]}} for at in range(0, len(line["text"]), 2000)]}} for line in lines if line["text"].strip()]
        made = self._call(token, "POST", "/pages", ends, writing=True, json={
            "parent": {"type": "page_id", "page_id": parent}, "properties": {"title": {"title": [{"type": "text", "text": {"content": title}}]}}, "children": blocks[:100]})
        more = False
        for at in range(100, len(blocks), 100):
            try:
                self._call(token, "PATCH", f"/blocks/{made['id']}/children", ends, writing=True, json={"children": blocks[at:at + 100]})
            except NotionError:  # 다시 하면 페이지가 하나 더 생기니, 만든 페이지를 알려 주고 멈춘다
                more = True
                break
        return {"url": made.get("url", ""), "more": more}

    def close(self) -> None:
        self.http.close()
