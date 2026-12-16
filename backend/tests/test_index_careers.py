"""경력·지원서 조각 나누기와 사용자별 필터 (노션 12/16 형준)"""
import json

from langchain_core.documents import Document
from langchain_core.embeddings import DeterministicFakeEmbedding
from langchain_core.vectorstores import InMemoryVectorStore

from app import data
from app.index_careers import PUBLIC, build, career_chunks, submission_chunks, user_filter, users, visible


def test_career_chunks_use_the_same_names_as_career_search():
    """조각 ID가 지금 경력 검색의 ref와 같아야 평가 정답과 바로 비교할 수 있다."""
    expected = [row["ref"] for user_id in users() for row in data.career(user_id)]
    assert [doc.id for doc in career_chunks()] == expected


def test_metadata():
    for doc in build():
        meta = doc.metadata
        assert meta["chunk_id"] == meta["ref"] == doc.id == f"{meta['doc_id']}#{meta['page']}"
        assert meta["doc_type"] in ("career", "submission")
        assert meta["user_id"] in users()
        assert doc.page_content and not doc.page_content.startswith("#")


def test_submissions_belong_to_their_writer():
    docs = submission_chunks()
    assert {doc.metadata["doc_id"] for doc in docs} == {"submissions/U1_JOB-001", "submissions/U1_JOB-003"}
    assert {doc.metadata["user_id"] for doc in docs} == {"U1"}
    assert {doc.metadata["job_id"] for doc in docs} == {"JOB-001", "JOB-003"}
    assert any("21.4%" in doc.page_content for doc in docs)  # 일관성 경보(C01)의 틀린 수치


def test_gold_citations_are_chunks():
    """평가 정답에 나오는 경력 인용은 모두 조각 하나와 정확히 맞는다."""
    ids = {doc.id for doc in build()}
    gold = set()
    for line in (data.DATA / "eval" / "retrieval_questions.jsonl").read_text(encoding="utf-8").splitlines():
        gold |= {row["ref"] for row in json.loads(line)["gold"]}
    for line in (data.DATA / "eval" / "action_cases.jsonl").read_text(encoding="utf-8").splitlines():
        gold |= {row["ref"] for row in json.loads(line).get("career_citations", [])}
    assert gold and gold <= ids, sorted(gold - ids)


def test_building_twice_gives_the_same_ids():
    first, second = build(), build()
    assert [doc.id for doc in first] == [doc.id for doc in second]
    assert len({doc.id for doc in first}) == len(first)


def test_each_user_sees_only_own_and_public_chunks():
    """노션 '격리 확인': 다른 사용자의 경력·지원서 조각은 0건이어야 한다."""
    public = Document("공고 조각", id="JOB-001/v2#1", metadata={"user_id": PUBLIC})
    docs = build() + [public]
    for user_id in users():
        seen = visible(docs, user_id)
        assert {doc.metadata["user_id"] for doc in seen} == {user_id, PUBLIC}
        assert public in seen
    assert not [doc for doc in visible(docs, "U1") if doc.metadata["user_id"] == "U4"]


def test_unknown_user_sees_only_public_chunks():
    public = Document("공시 조각", id="disclosures/D-001#1", metadata={"user_id": PUBLIC})
    assert visible(build() + [public], "guest-1234") == [public]


def test_filter_works_in_vector_store():
    """공동 작업(검색기 합치기)에서 쓸 InMemoryVectorStore에 그대로 붙는지 본다. 가짜 임베딩이라 키가 필요 없다."""
    store = InMemoryVectorStore(DeterministicFakeEmbedding(size=32))
    public = Document("SQL 실무 경험이 필요한 공고", id="JOB-001/v2#1", metadata={"user_id": PUBLIC})
    docs = build() + [public]
    store.add_documents(docs)
    store.add_documents(docs)  # 두 번 넣어도 같은 ID라 덮어쓰기만 된다
    assert len(store.store) == len(docs)

    found = store.similarity_search("SQL 실무 경험", k=len(docs), filter=user_filter("U1"))
    assert found and {doc.metadata["user_id"] for doc in found} <= {"U1", PUBLIC}
    assert any(doc.id == public.id for doc in found)
