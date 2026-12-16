"""공고·공시 조각 나누기 (노션 12/16 다라).

조각 하나는 문단 하나다. index_careers.py(형준)와 같은 규칙이라 경력·공고·공시 조각을 한 저장소에 섞어 넣을 수 있다.
노션은 RecursiveCharacterTextSplitter(500자)로 자르자고 했지만, 우리 공고·공시는 문단이 짧고(가장 긴 것도 500자 미만)
평가 정답과 인용 이름이 문단 번호("JOB-001/v2#11")라서 data.paragraphs 규칙(머리말·제목 제외, 글머리표 한 줄 = 한 문단)을 그대로 쓴다.

- posting:    data/jobs/<JOB>/v<n>.md     → ID "JOB-001/v2#11"
- disclosure: data/disclosures/<파일>.md  → ID "disclosures/D-001_related#5"

metadata: chunk_id, ref(= chunk_id), doc_id, doc_type, user_id("public"), page(문단 번호), title, job_id, version
- 공고: job_id·version은 폴더와 파일 이름에서 읽는다.
- 공시: job_id는 "관련 공고: JOB-001" 줄에서 읽고(없으면 None), version은 None이다.
chunk_id는 f"{doc_id}#{page}"라서 같은 파일을 두 번 넣어도 ID가 같고, 벡터 저장소에서는 덮어쓰기만 된다.

실행: python -m app.index_postings
    종류별 조각 수, 두 번 만들었을 때 개수·ID가 같은지 출력한다.
"""
import re
from collections import Counter

from langchain_core.documents import Document

from . import data
from .index_careers import PUBLIC


def posting_chunks() -> list[Document]:
    docs = []
    files = sorted((data.DATA / "jobs").glob("*/v*.md"), key=lambda p: (p.parent.name, int(p.stem[1:])))
    for path in files:
        job_id, version = path.parent.name, int(path.stem[1:])
        raw = path.read_text(encoding="utf-8")
        title = _heading(raw, f"{job_id} v{version}")
        for page, text in enumerate(data.paragraphs(raw), start=1):
            docs.append(_chunk(text, f"{job_id}/v{version}", page, "posting", title, job_id, version))
    return docs


def disclosure_chunks() -> list[Document]:
    docs = []
    for path in sorted((data.DATA / "disclosures").glob("*.md")):
        raw = path.read_text(encoding="utf-8")
        related = re.search(r"^- 관련 공고: (JOB-\d+)", raw, flags=re.M)
        job_id = related.group(1) if related else None
        title = _heading(raw, path.stem)
        for page, text in enumerate(data.paragraphs(raw), start=1):
            docs.append(_chunk(text, f"disclosures/{path.stem}", page, "disclosure", title, job_id, None))
    return docs


def build() -> list[Document]:
    return posting_chunks() + disclosure_chunks()


def _heading(raw: str, fallback: str) -> str:
    """문서 첫 번째 '# 제목' 줄. 없으면 fallback."""
    found = re.search(r"^# (.+)$", raw, flags=re.M)
    return found.group(1).strip() if found else fallback


def _chunk(text: str, doc_id: str, page: int, doc_type: str, title: str,
           job_id: str | None, version: int | None) -> Document:
    chunk_id = f"{doc_id}#{page}"
    metadata = {"chunk_id": chunk_id, "ref": chunk_id, "doc_id": doc_id, "doc_type": doc_type,
                "user_id": PUBLIC, "page": page, "title": title, "job_id": job_id, "version": version}
    return Document(text, id=chunk_id, metadata=metadata)


def main() -> bool:
    first, second = build(), build()
    ids = [doc.id for doc in first]
    print(f"조각 {len(first)}개: {dict(Counter(doc.metadata['doc_type'] for doc in first))}")
    for doc_id, count in Counter(doc.metadata["doc_id"] for doc in first).items():
        print(f"  {doc_id}: {count}개")

    same = ids == [doc.id for doc in second]
    unique = len(set(ids)) == len(ids)
    public = all(doc.metadata["user_id"] == PUBLIC for doc in first)
    print(f"두 번 만들기: {len(first)}개 → {len(second)}개, ID 같음 {same}, ID 겹침 없음 {unique}, 모두 public {public}")

    ok = same and unique and public
    print("INDEX-POSTINGS: PASS" if ok else "INDEX-POSTINGS: FAIL")
    return ok


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
