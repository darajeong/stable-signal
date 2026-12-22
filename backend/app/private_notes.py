"""내 노션 실제 자료(R1) 읽기·검색·질문. 로컬 전용.

scripts/import_notion.py가 backend/private/notion/{resume,interview,project}/*.md 로 가져온 자료를 쓴다.
- PRIVATE_NOTES=true 이고 폴더가 있을 때만 켜진다. 배포 서버에는 둘 다 없어서 항상 꺼져 있다.
- 폴더는 .gitignore로 막혀 있다. 질문할 때도 LangSmith 기록을 끈다(공유 화면에 실제 경력이 나오지 않게).
- 예시 사용자(U1~U4)의 경력 검색과 평가에는 섞지 않는다. 이 자료는 '내 경력 물어보기' 화면 전용이다.
"""
import json
import os
import re
from functools import cache
from pathlib import Path


from .data import paragraphs

CHUNK = 400  # 조각 하나의 최대 글자 수. 한 단어짜리 문단(표 칸)이 혼자 검색되지 않게 묶는다.

KINDS = ("resume", "interview", "project")
KIND_LABELS = {"resume": "경력기술서", "interview": "면접 기록", "project": "프로젝트"}


def notes_dir() -> Path:
    return Path(os.environ.get("PRIVATE_NOTES_DIR") or Path(__file__).resolve().parents[1] / "private" / "notion")


def hidden_file() -> Path:
    return notes_dir() / "hidden.json"


def hidden() -> set[str]:
    """화면에서 '적용 안 함'으로 고른 자료 ID. 이 자료는 검색·질문·대시보드에 쓰지 않는다."""
    try:
        return set(json.loads(hidden_file().read_text(encoding="utf-8")))
    except (FileNotFoundError, ValueError):
        return set()


def set_hidden(ids: list[str], hide: bool) -> set[str]:
    known = {doc["id"] for doc in load()[0]}
    current = hidden() & known  # 노션에서 사라진 자료는 정리한다
    chosen = set(ids) & known
    current = current | chosen if hide else current - chosen
    hidden_file().write_text(json.dumps(sorted(current), ensure_ascii=False), encoding="utf-8")
    return current


def enabled() -> bool:
    return os.environ.get("PRIVATE_NOTES", "").strip().lower() in ("1", "true", "yes") and notes_dir().is_dir()


def _meta(raw: str) -> dict:
    head = re.match(r"\A---\r?\n(.*?)\r?\n---", raw, flags=re.S)
    if not head:
        return {}
    return dict(line.split(": ", 1) for line in head.group(1).splitlines() if ": " in line)


@cache
def _load(folder: str, stamp: float) -> tuple[list[dict], list[dict]]:
    """문서 목록과 검색용 문단. stamp(폴더 수정 시각)가 바뀌면 다시 읽는다."""
    docs, rows = [], []
    for kind in KINDS:
        for path in sorted((Path(folder) / kind).glob("*.md")):
            raw = path.read_text(encoding="utf-8")
            meta = _meta(raw)
            doc_id = f"{kind}-{path.stem}"
            title = meta.get("title", path.stem)
            parts = chunks(raw)
            docs.append({
                "id": doc_id, "kind": kind, "title": title, "edited": meta.get("edited", ""),
                "company": meta.get("company", ""), "role": meta.get("role", ""),
                "interview_1": meta.get("interview_1", ""), "interview_2": meta.get("interview_2", ""),
                "url": meta.get("url", ""), "paragraphs": len(parts), "text": raw,
            })
            rows += [
                {"ref": f"{doc_id}#{n}", "doc_id": doc_id, "kind": kind, "title": title, "text": text}
                for n, text in enumerate(parts, start=1)
            ]
    return docs, rows


def chunks(raw: str) -> list[str]:
    """제목(#)으로 나눈 구역마다 문단을 CHUNK 글자까지 묶는다. 조각 앞에 구역 제목을 붙여 무슨 내용인지 알게 한다."""
    body = re.sub(r"\A---\r?\n.*?\r?\n---\r?\n", "", raw, flags=re.S)
    result: list[str] = []
    for section in re.split(r"(?m)^(?=#{1,3} )", body):
        heading = re.match(r"#{1,3} (.+)", section)
        label = f"[{heading.group(1).strip()}] " if heading else ""
        current = ""
        for part in paragraphs(section):
            if current and len(current) + len(part) > CHUNK:
                result.append(label + current)
                current = ""
            current = f"{current} {part}".strip()
        if current:
            result.append(label + current)
    return result


def _stamp(folder: Path) -> float:
    return max((p.stat().st_mtime for p in folder.rglob("*.md")), default=0.0)


def load() -> tuple[list[dict], list[dict]]:
    folder = notes_dir()
    return _load(str(folder), _stamp(folder))


def documents() -> list[dict]:
    off = hidden()
    return [{**{k: v for k, v in doc.items() if k != "text"}, "hidden": doc["id"] in off} for doc in load()[0]]


def document(doc_id: str) -> dict | None:
    return next((doc for doc in load()[0] if doc["id"] == doc_id), None)


def search(query: str, kinds: list[str] | None = None, k: int = 6) -> list[dict]:
    """키워드 점수(BM25)로 문단을 찾는다. 공고·공시 검색과 같은 계산(search._rank)을 쓴다."""
    from .search import _rank

    off = hidden()
    rows = [row for row in load()[1] if (not kinds or row["kind"] in kinds) and row["doc_id"] not in off]
    by_ref = {row["ref"]: row for row in rows}
    found, seen = [], set()
    # 경력기술서는 회사별 버전마다 같은 문장이 많다. 같은 글은 한 번만 보여 준다.
    for hit in _rank(rows, query, k * 4):
        key = re.sub(r"\W+", "", hit["text"])
        if key in seen:
            continue
        seen.add(key)
        found.append({**hit, "kind": by_ref[hit["ref"]]["kind"], "doc_id": by_ref[hit["ref"]]["doc_id"]})
    return found[:k]


def ask(question: str, kinds: list[str] | None) -> dict:
    """외부 모델이나 추적 서비스에 보내지 않고 로컬 문단만 반환한다."""
    return {"answer": None, "refs": [], "evidence": search(question, kinds, k=6), "ai": False}
