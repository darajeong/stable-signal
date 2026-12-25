"""예시 데이터 읽기. 표준 라이브러리만 사용한다(scripts/check_data.py도 이 파일을 쓴다)."""
import hashlib
import json
import os
import re
import unicodedata
from functools import cache
from pathlib import Path

DATA = Path(os.environ.get("DATA_DIR") or Path(__file__).resolve().parents[2] / "data")


def content_hash(text: str) -> str:
    """게시일 줄과 줄바꿈 차이를 빼고 해시를 만든다. 재게시는 같은 해시가 된다."""
    lines = unicodedata.normalize("NFC", text).splitlines()
    kept = [line.rstrip() for line in lines if not line.startswith("- 게시일:")]
    return hashlib.sha256("\n".join(kept).strip().encode("utf-8")).hexdigest()


def paragraphs(text: str) -> list[str]:
    """머리말(---)과 제목(#)을 뺀 문단 목록. 글머리표는 한 줄이 한 문단이다."""
    body = re.sub(r"\A---\r?\n.*?\r?\n---\r?\n", "", text, flags=re.S)
    result = []
    for block in re.split(r"\r?\n\s*\r?\n", body):
        lines = [line.strip() for line in block.splitlines() if line.strip()]
        lines = [line for line in lines if not line.startswith("#")]
        if lines and all(line.startswith("- ") for line in lines):
            result.extend(line[2:] for line in lines)
        elif lines:
            result.append(" ".join(lines))
    return result


@cache
def events() -> dict[str, dict]:
    rows = json.loads((DATA / "events.json").read_text(encoding="utf-8"))
    return {row["event_id"]: row for row in rows}


@cache
def applications() -> list[dict]:
    return json.loads((DATA / "applications.json").read_text(encoding="utf-8"))


@cache
def profiles() -> dict[str, dict]:
    rows = json.loads((DATA / "profiles.json").read_text(encoding="utf-8"))
    return {row["user_id"]: row for row in rows}


@cache
def past_applications(user_id: str) -> list[dict]:
    """한 사용자의 지난 지원 결과와 탈락·철회 사유(예시 데이터). 재도전(사건 2)이 같은 회사 기록을 찾는다."""
    rows = json.loads((DATA / "past_applications.json").read_text(encoding="utf-8"))
    return [row for row in rows if row["user_id"] == user_id]


def desired_roles(user_id: str) -> list[str]:
    """사용자의 희망 직무. 등록하지 않은 공고가 관련 있는지 볼 때 쓴다(규칙 8)."""
    return profiles().get(user_id, {}).get("desired_roles", [])


# 실제 공고 (형준 12/24). 예시 공고는 data/events.json, 실제 공고는 DB의 real_postings 표에 있다.
# 경력과 같은 방식으로 DB를 읽는 함수를 끼워 준다(app/real_postings.py).
REAL_EVENT = re.compile(r"(R-[0-9a-f]{12})-v(\d+)")
_real_event = None  # (job_id, version) -> 사건 | None. 사건에는 file 대신 text가 있다


def use_real_postings(source) -> None:
    """실제 공고를 읽는 함수를 끼운다. None이면 예시 공고만 쓴다."""
    global _real_event
    _real_event = source


def is_real(job_id: str) -> bool:
    return job_id.startswith("R-")


def event(event_id: str) -> dict:
    """사건 하나. 예시 사건 목록이나 등록된 실제 공고에 없으면 KeyError."""
    if event_id in events():
        return events()[event_id]
    name = REAL_EVENT.fullmatch(event_id)
    found = _real_event(name.group(1), int(name.group(2))) if name and _real_event else None
    if found is None:
        raise KeyError(event_id)
    return found


def posting(job_id: str, version: int) -> str:
    """공고 원문. 이벤트 목록에 있는 공고만 읽는다."""
    return event_text(event(f"{job_id}-v{version}"))


def is_posting(event_id: str) -> bool:
    """공고 사건인지. 지원서 저장 사건은 공고 버전 기록·무효 처리를 쓰지 않는다."""
    return event(event_id).get("event_type", "NEW_POSTING") == "NEW_POSTING"


def event_text(event: dict) -> str:
    """사건이 가리키는 원문. 공고 사건은 공고, 지원서 저장 사건은 그 지원서."""
    return event["text"] if "text" in event else (DATA / event["file"]).read_text(encoding="utf-8")


@cache
def submissions(user_id: str) -> dict[str, str]:
    """한 사용자가 이미 낸 지원서. {"JOB-003": 원문}. 일관성 경보(사건 6)가 서로 비교한다."""
    folder = DATA / "submissions"
    return {path.stem.split("_", 1)[1]: path.read_text(encoding="utf-8") for path in sorted(folder.glob(f"{user_id}_*.md"))}


@cache
def interviews() -> dict[tuple[str, str], dict]:
    """서류 합격한 지원 건의 면접 일정·형식(예시 데이터). {(user_id, job_id): 줄}. 사건 5가 읽는다."""
    rows = json.loads((DATA / "interviews.json").read_text(encoding="utf-8"))
    return {(row["user_id"], row["job_id"]): row for row in rows}


def projects(user_id: str) -> list[dict]:
    """한 사용자의 프로젝트 기록. [{"id": "P-04", "title", "role", "text"}]. 사건 3이 역할과 성과 수치를 본다."""
    return [
        {"id": doc_id, "title": _meta(raw).get("title", doc_id).strip(), "role": _meta(raw).get("role", "").strip(),
         "text": "\n\n".join(paragraphs(raw))}
        for doc_id, raw in _documents(user_id) if doc_id != "resume"
    ]


def resume(user_id: str) -> str:
    """경력기술서 원문. 사건 3이 '주요 업무' 순서를 읽는다."""
    found = [raw for doc_id, raw in _documents(user_id) if doc_id == "resume"]
    if not found:
        raise KeyError(user_id)
    return found[0]


def career(user_id: str) -> list[dict]:
    """한 사용자의 경력 문단. ref는 "U1/P-03#2"(예제 사용자) 또는 "<계정 id>/resume#3"(로그인 계정) 형식이다."""
    rows = []
    for doc_id, raw in _documents(user_id):
        title = _meta(raw).get("title", doc_id).strip()
        for number, text in enumerate(paragraphs(raw), start=1):
            rows.append({"ref": f"{user_id}/{doc_id}#{number}", "title": title, "text": text})
    if not rows:
        raise KeyError(user_id)
    return rows


def has_career(user_id: str) -> bool:
    try:
        return bool(career(user_id))
    except KeyError:
        return False


# 로그인 계정의 경력 (다라 12/18 계획 3번)
# 예제 사용자(U1~U4)는 data/users/ 파일을 읽고, 로그인 계정은 DB의 careers 표를 읽는다.
# DB는 이 파일이 직접 열지 않는다(표준 라이브러리만 쓰기 때문). Service가 읽는 함수를 끼워 준다.
ACCOUNT_ID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")  # Supabase 로그인 계정 id
DOC_ID = re.compile(r"[A-Za-z0-9_.-]{1,80}")  # 출처 이름에 들어가므로 글자를 제한한다
_account_documents = None  # user_id -> [{"doc_id", "title", "body"}]


def use_account_careers(source) -> None:
    """로그인 계정의 경력 문서를 읽는 함수를 끼운다. None이면 예제 사용자만 쓴다."""
    global _account_documents
    _account_documents = source


def is_example_user(user_id: str) -> bool:
    return user_id in {row["user_id"] for row in applications()}


def _documents(user_id: str) -> list[tuple[str, str]]:
    """(문서 id, 원문) 목록. 경력기술서는 "resume", 프로젝트는 "P-03" 같은 id다."""
    if is_example_user(user_id):
        return _example_documents(user_id)
    if _account_documents is None or not ACCOUNT_ID.fullmatch(user_id):
        raise KeyError(user_id)
    docs = []
    for row in _account_documents(user_id):
        if not DOC_ID.fullmatch(row["doc_id"]):
            raise ValueError(f"문서 id에는 영문, 숫자, _ . - 만 쓸 수 있습니다: {row['doc_id']!r}")
        raw = row["body"]
        if row.get("title") and "title" not in _meta(raw):
            # 표의 title을 머리말에 넣는다. 머리말이 이미 있으면 그 안에 한 줄 더한다.
            head = re.match(r"\A---\r?\n", raw)
            raw = (f"---\ntitle: {row['title']}\n{raw[head.end():]}" if head
                   else f"---\ntitle: {row['title']}\n---\n{raw}")
        docs.append((row["doc_id"], raw))
    return docs


@cache
def _example_documents(user_id: str) -> tuple[tuple[str, str], ...]:
    folder = DATA / "users" / user_id
    paths = [folder / "resume.md", *sorted((folder / "projects").glob("*.md"))]
    return tuple((path.stem, path.read_text(encoding="utf-8")) for path in paths)


def _meta(raw: str) -> dict[str, str]:
    """머리말(--- 사이)의 "이름: 값" 줄."""
    head = re.match(r"\A---\r?\n(.*?)\r?\n---", raw, flags=re.S)
    return dict(re.findall(r"^(\w+): ?(.*)$", head.group(1), flags=re.M)) if head else {}
