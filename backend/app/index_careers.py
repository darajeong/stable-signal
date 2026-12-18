"""경력·지원서 조각 나누기와 사용자별 필터 (노션 12/16 형준).

조각 하나는 문단 하나다. 문단 번호는 data.paragraphs 규칙(머리말과 제목은 세지 않음)을 따르므로
조각 ID가 평가 정답의 인용 이름("U1/P-03#2")과 그대로 같다. 노션은 '## 제목' 단위로 자르자고 했지만
우리 데이터는 이미 파일 하나가 프로젝트 하나이고, 정답이 문단 번호까지 적혀 있어서 문단 단위로 자른다.

- career: data/users/<user>/resume.md, projects/*.md   → ID "U1/P-03#2"
- submission: data/submissions/<user>_<job>.md         → ID "submissions/U1_JOB-001#1"

metadata: chunk_id, ref(= chunk_id), doc_id, doc_type, user_id, page(문단 번호), title, job_id(지원서만), body(경력만, 제목 없는 문단)
chunk_id는 f"{doc_id}#{page}"라서 같은 파일을 두 번 넣어도 ID가 같고, 벡터 저장소에서는 덮어쓰기만 된다.
공고·공시 조각(다라)은 user_id="public"으로 넣는다. user_filter가 본인 것과 public만 통과시킨다.

실행: python -m app.index_careers
    사용자별 조각 수, 두 번 만들었을 때 같은지, 사용자마다 다른 사람 조각이 0건인지 출력한다.
"""
import re
from collections import Counter
from collections.abc import Callable

from langchain_core.documents import Document

from . import data

PUBLIC = "public"  # 공고·공시처럼 모두에게 보이는 조각의 user_id


def users() -> list[str]:
    return sorted({row["user_id"] for row in data.applications()})


def career_chunks() -> list[Document]:
    """모든 사용자의 경력 문단. 그래프가 지금 쓰는 data.career와 같은 문단, 같은 이름이다.

    임베딩할 글 앞에는 문서 제목을 한 줄 붙인다(contextual chunk header, 다라 #63). 문단만으로는 어느 프로젝트인지
    빠지기 때문이다. 원래 문단은 metadata["body"]에 두어 검색 결과에는 제목 없이 돌려준다.
    키워드 검색(steps/search.py)에는 붙이지 않는다: 붙이면 A12(남이 설계한 A/B 테스트)가 ACTION으로 바뀐다.
    """
    docs = []
    for user_id in users():
        for row in data.career(user_id):
            doc_id, page = row["ref"].rsplit("#", 1)
            docs.append(_chunk(f'{row["title"]}\n{row["text"]}', doc_id, int(page), "career", user_id, row["title"],
                               body=row["text"]))
    return docs


def submission_chunks() -> list[Document]:
    """이미 낸 지원서 문단. 사용자와 공고는 머리말에서, 없으면 파일 이름(U1_JOB-001)에서 읽는다."""
    docs = []
    for path in sorted((data.DATA / "submissions").glob("*.md")):
        raw = path.read_text(encoding="utf-8")
        head = _front_matter(raw)
        file_user, _, file_job = path.stem.partition("_")
        user_id, job_id = head.get("user_id", file_user), head.get("job_id", file_job)
        for page, text in enumerate(data.paragraphs(raw), start=1):
            docs.append(_chunk(text, f"submissions/{path.stem}", page, "submission", user_id,
                               f"{job_id} 지원서", job_id=job_id))
    return docs


def build() -> list[Document]:
    return career_chunks() + submission_chunks()


def user_filter(user_id: str) -> Callable[[Document], bool]:
    """본인 조각과 공개 조각만 통과시키는 거름망.

    InMemoryVectorStore.similarity_search(query, filter=user_filter("U1"))에 그대로 넘긴다.
    """
    allowed = {user_id, PUBLIC}
    return lambda doc: doc.metadata.get("user_id") in allowed


def visible(docs: list[Document], user_id: str) -> list[Document]:
    keep = user_filter(user_id)
    return [doc for doc in docs if keep(doc)]


def _chunk(text: str, doc_id: str, page: int, doc_type: str, user_id: str, title: str, **extra) -> Document:
    chunk_id = f"{doc_id}#{page}"
    metadata = {"chunk_id": chunk_id, "ref": chunk_id, "doc_id": doc_id, "doc_type": doc_type,
                "user_id": user_id, "page": page, "title": title, **extra}
    return Document(text, id=chunk_id, metadata=metadata)


def _front_matter(raw: str) -> dict[str, str]:
    found = re.match(r"\A---\r?\n(.*?)\r?\n---\r?\n", raw, flags=re.S)
    lines = found.group(1).splitlines() if found else []
    return {key.strip(): value.strip() for key, _, value in (line.partition(":") for line in lines) if value}


def main() -> bool:
    first, second = build(), build()
    ids = [doc.id for doc in first]
    print(f"조각 {len(first)}개: {dict(Counter(doc.metadata['doc_type'] for doc in first))}")
    for user_id in users():
        mine = Counter(doc.metadata["doc_type"] for doc in first if doc.metadata["user_id"] == user_id)
        print(f"  {user_id}: {dict(mine)}")

    same = ids == [doc.id for doc in second]
    unique = len(set(ids)) == len(ids)
    print(f"두 번 만들기: {len(first)}개 → {len(second)}개, ID 같음 {same}, ID 겹침 없음 {unique}")

    leaks = 0
    for user_id in users():
        seen = visible(first, user_id)
        others = [doc.id for doc in seen if doc.metadata["user_id"] not in (user_id, PUBLIC)]
        leaks += len(others)
        print(f"격리 {user_id}: 보이는 조각 {len(seen)}개, 다른 사용자 조각 {len(others)}개")

    ok = same and unique and leaks == 0
    print("INDEX-CAREERS: PASS" if ok else "INDEX-CAREERS: FAIL")
    return ok


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
