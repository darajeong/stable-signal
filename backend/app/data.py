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


def posting(job_id: str, version: int) -> str:
    """공고 원문. 이벤트 목록에 있는 공고만 읽는다."""
    return (DATA / events()[f"{job_id}-v{version}"]["file"]).read_text(encoding="utf-8")


def is_posting(event_id: str) -> bool:
    """공고 사건인지. 지원서 저장 사건은 공고 버전 기록·무효 처리를 쓰지 않는다."""
    return events()[event_id].get("event_type", "NEW_POSTING") == "NEW_POSTING"


def event_text(event: dict) -> str:
    """사건이 가리키는 원문. 공고 사건은 공고, 지원서 저장 사건은 그 지원서."""
    return (DATA / event["file"]).read_text(encoding="utf-8")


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


@cache
def projects(user_id: str) -> list[dict]:
    """한 사용자의 프로젝트 기록. [{"id": "P-04", "title", "role", "text"}]. 사건 3이 역할과 성과 수치를 본다."""
    career(user_id)  # 없는 사용자면 KeyError
    rows = []
    for path in sorted((DATA / "users" / user_id / "projects").glob("*.md")):
        raw = path.read_text(encoding="utf-8")
        meta = dict(re.findall(r"^(\w+): ?(.*)$", raw.split("---")[1], flags=re.M))
        rows.append({"id": path.stem, "title": meta["title"].strip(), "role": meta.get("role", "").strip(),
                     "text": "\n\n".join(paragraphs(raw))})
    return rows


def resume(user_id: str) -> str:
    """경력기술서 원문. 사건 3이 '주요 업무' 순서를 읽는다."""
    career(user_id)
    return (DATA / "users" / user_id / "resume.md").read_text(encoding="utf-8")


@cache
def career(user_id: str) -> list[dict]:
    """한 사용자의 경력 문단. ref는 "U1/P-03#2" 형식이다."""
    if user_id not in {row["user_id"] for row in applications()}:
        raise KeyError(user_id)
    folder = DATA / "users" / user_id
    rows = []
    for path in [folder / "resume.md", *sorted((folder / "projects").glob("*.md"))]:
        raw = path.read_text(encoding="utf-8")
        title = re.search(r"^title: (.+)$", raw, flags=re.M).group(1).strip()
        for number, text in enumerate(paragraphs(raw), start=1):
            rows.append({"ref": f"{user_id}/{path.stem}#{number}", "title": title, "text": text})
    return rows
