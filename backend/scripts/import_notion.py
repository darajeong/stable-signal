"""내 노션의 실제 경력기술서·면접 기록·프로젝트를 내 컴퓨터에만 가져온다 (R1, 로컬 전용).

튜터 규칙: 실제 경력 자료는 로컬에서만 쓴다. 그래서
- 저장 위치 backend/private/notion/ 은 .gitignore로 막혀 있어 GitHub에 올라가지 않는다.
- 배포 서버(Render)에는 이 폴더가 없고 PRIVATE_NOTES도 꺼져 있어 아무것도 보이지 않는다.

사용법 (backend 폴더에서, backend/.env에 NOTION_TOKEN이 있어야 한다)
    .venv\\Scripts\\python scripts\\import_notion.py

노션 통합(Integration)이 연결된 페이지만 가져온다. 안 보이는 페이지는 노션에서
그 페이지 ··· → 연결(Connections) → 우리 통합을 추가한 뒤 다시 실행한다.
실행할 때마다 폴더를 새로 채운다(노션에서 지운 페이지는 여기서도 사라진다). 화면에서 숨긴 목록은 남는다.
"""
import os
import re
import shutil
import sys
import time
from pathlib import Path

import httpx
from dotenv import load_dotenv

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.private_notes import KINDS, notes_dir  # noqa: E402

API = "https://api.notion.com/v1"
# 노션의 어떤 부모 아래에 있는지로 종류를 정한다.
RESUME_FOLDER = "경력기술서"      # 이 제목의 페이지 바로 아래 페이지 = 경력기술서
INTERVIEW_DB = "기업별 지원 현황"  # 이 데이터베이스의 줄 = 회사별 면접 기록
PROJECT_DB = "프로젝트 아카이브"    # 이 데이터베이스의 줄 = 프로젝트
SKIP_TITLES = ("복사용 양식",)


class Notion:
    def __init__(self, token: str):
        self.http = httpx.Client(
            base_url=API, timeout=30,
            headers={"Authorization": f"Bearer {token}", "Notion-Version": "2022-06-28"},
        )

    def call(self, method: str, path: str, **kwargs) -> dict:
        # 노션은 1초에 3번 정도까지만 받는다. 넘으면 429와 Retry-After(초)를 준다.
        for _ in range(8):
            time.sleep(0.35)
            res = self.http.request(method, path, **kwargs)
            if res.status_code != 429:
                res.raise_for_status()
                return res.json()
            time.sleep(float(res.headers.get("Retry-After", 2)))
        res.raise_for_status()
        return res.json()

    def paged(self, method: str, path: str, body: dict | None = None) -> list[dict]:
        rows, cursor = [], None
        while True:
            if method == "GET":
                params = {"page_size": 100, **({"start_cursor": cursor} if cursor else {})}
                page = self.call("GET", path, params=params)
            else:
                page = self.call("POST", path, json={**(body or {}), "page_size": 100, **({"start_cursor": cursor} if cursor else {})})
            rows += page["results"]
            if not page.get("has_more"):
                return rows
            cursor = page["next_cursor"]

    def children(self, block_id: str) -> list[dict]:
        return self.paged("GET", f"/blocks/{block_id}/children")


def plain(rich: list[dict]) -> str:
    return "".join(part.get("plain_text", "") for part in rich).strip()


def title_of(obj: dict) -> str:
    if obj["object"] == "database":
        return plain(obj.get("title", []))
    for prop in obj["properties"].values():
        if prop["type"] == "title":
            return plain(prop["title"])
    return ""


def prop_text(prop: dict) -> str:
    """데이터베이스 칸 하나를 글자로. 날짜·글·링크·선택만 쓴다."""
    kind = prop["type"]
    value = prop.get(kind)
    if kind in ("rich_text", "title"):
        return plain(value)
    if kind == "date" and value:
        return value["start"] + (f" ~ {value['end']}" if value.get("end") else "")
    if kind == "url":
        return value or ""
    if kind == "select" and value:
        return value["name"]
    if kind == "multi_select":
        return ", ".join(v["name"] for v in value)
    if kind == "number" and value is not None:
        return str(value)
    return ""


def table_lines(cells: list[list[str]]) -> list[str]:
    """표 한 줄 = 한 문단. "질문: … / 실제 답변: …"처럼 머리칸 이름을 붙인다. 빈 양식 줄("입력")은 뺀다."""
    if not cells:
        return []
    header, rest = cells[0], cells[1:]
    lines = []
    for row in rest or [header]:
        if all(c in ("", "입력", "-") for c in row):
            continue
        pairs = [f"{h}: {c}" if rest and h else c for h, c in zip(header, row) if c]
        if pairs:
            lines.append("- " + " / ".join(pairs))
    return ["", *lines, ""] if lines else []


HTML_TABLE = re.compile(r"<table[^>]*>(.*?)</table>", re.S)


def html_table(text: str) -> list[list[str]] | None:
    """노션에 글자로 붙여 넣은 <table> 마크업을 칸 목록으로. 표가 아니면 None."""
    match = HTML_TABLE.fullmatch(text.strip())
    if not match:
        return None
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", match.group(1), flags=re.S)
    return [[re.sub(r"<[^>]+>", "", c).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, flags=re.S)] for row in rows]


def block_lines(notion: Notion, block: dict, depth: int = 0) -> list[str]:
    """블록 하나를 마크다운 줄로. 문단 나누기는 data.paragraphs 규칙(빈 줄, 글머리표 한 줄 = 한 문단)을 따른다."""
    kind = block["type"]
    body = block.get(kind, {})
    text = plain(body.get("rich_text", []))
    pad = "  " * depth
    lines: list[str] = []
    if kind in ("heading_1", "heading_2", "heading_3"):
        lines = ["", "#" * int(kind[-1]) + " " + text, ""]
    elif kind in ("bulleted_list_item", "numbered_list_item", "to_do"):
        lines = [f"{pad}- {text}"] if text else []
    elif kind in ("paragraph", "quote", "callout", "toggle"):
        cells = html_table(text) if text.startswith("<table") else None
        lines = table_lines(cells) if cells is not None else (["", text, ""] if text else [])
    elif kind == "code":
        lines = ["", text, ""] if text else []
    elif kind == "table":
        rows = notion.children(block["id"])
        cells = [[plain(cell) for cell in row["table_row"]["cells"]] for row in rows if row["type"] == "table_row"]
        return table_lines(cells)
    elif kind in ("child_page", "child_database"):
        return []  # 하위 페이지는 따로 가져온다(검색 결과에 같이 나온다)
    if block.get("has_children") and kind not in ("child_page", "child_database"):
        for child in notion.children(block["id"]):
            lines += block_lines(notion, child, depth + (1 if kind.endswith("list_item") else 0))
    return lines


def page_text(notion: Notion, page_id: str) -> str:
    lines: list[str] = []
    for block in notion.children(page_id):
        lines += block_lines(notion, block)
    text = "\n".join(line.rstrip() for line in lines)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def slug(page_id: str) -> str:
    """파일 이름: 노션 페이지 ID 전체(32자리). 같은 곳에서 만든 페이지는 앞자리가 겹친다."""
    return page_id.replace("-", "")


def frontmatter(meta: dict) -> str:
    lines = ["---"]
    for key, value in meta.items():
        if value:
            lines.append(f"{key}: {str(value).replace(chr(10), ' ')}")
    return "\n".join(lines + ["---", ""])


def main() -> int:
    load_dotenv(BACKEND / ".env")
    token = os.environ.get("NOTION_TOKEN", "").strip()
    if not token:
        print("backend/.env에 NOTION_TOKEN이 없습니다.")
        return 1
    notion = Notion(token)
    found = notion.paged("POST", "/search", {})
    titles = {obj["id"]: title_of(obj) for obj in found}

    def parent_title(obj: dict) -> tuple[str, str]:
        parent = obj["parent"]
        key = parent["type"]
        return key, titles.get(parent.get(key, ""), "")

    target = notes_dir()
    # 종류별 폴더만 새로 채운다. 화면에서 고른 숨김 목록(hidden.json)은 그대로 둔다.
    for kind in KINDS:
        if (target / kind).exists():
            shutil.rmtree(target / kind)
    for kind in KINDS:
        (target / kind).mkdir(parents=True, exist_ok=True)

    counts = dict.fromkeys(KINDS, 0)
    for obj in found:
        if obj["object"] != "page" or obj.get("archived") or obj.get("in_trash"):
            continue
        title = title_of(obj)
        if not title or any(skip in title for skip in SKIP_TITLES):
            continue
        key, parent = parent_title(obj)
        if key == "page_id" and RESUME_FOLDER in parent:
            kind = "resume"
        elif key == "database_id" and parent == INTERVIEW_DB:
            kind = "interview"
        elif key == "database_id" and parent == PROJECT_DB:
            kind = "project"
        else:
            continue
        props = {name: prop_text(prop) for name, prop in obj["properties"].items() if prop["type"] != "title"}
        meta = {
            "title": title, "kind": kind, "notion_id": obj["id"],
            "edited": obj["last_edited_time"][:10], "url": obj.get("url", ""),
        }
        if kind == "interview":
            meta |= {
                "company": title, "role": props.get("지원 직무"),
                "interview_1": props.get("1차 면접일"), "interview_2": props.get("2차 면접일"),
            }
        elif kind == "project":
            meta |= {"role": props.get("담당 역할"), "stack": props.get("기술 스택"), "date": props.get("진행일")}
        body = page_text(notion, obj["id"])
        summary = "\n".join(f"- {name}: {value}" for name, value in props.items() if value and name not in ("정렬 기준일",))
        text = frontmatter(meta) + f"# {title}\n\n" + (summary + "\n\n" if summary else "") + body + "\n"
        (target / kind / f"{slug(obj['id'])}.md").write_text(text, encoding="utf-8")
        counts[kind] += 1
        print(f"  {kind:9} {title}")

    print(f"\n완료: 경력기술서 {counts['resume']}개, 면접 기록 {counts['interview']}개, 프로젝트 {counts['project']}개")
    print(f"저장 위치: {target} (GitHub에 올라가지 않음)")
    print("화면에서 보려면 backend/.env에 PRIVATE_NOTES=true를 넣고 백엔드를 다시 켜세요.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
