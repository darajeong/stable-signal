"""공고·공시 조각 나누기 (노션 12/16 다라)"""
import json
import re

from app import data
from app.index_careers import PUBLIC, user_filter
from app.index_postings import build, disclosure_chunks, posting_chunks


def test_metadata():
    for doc in build():
        meta = doc.metadata
        assert meta["chunk_id"] == meta["ref"] == doc.id == f"{meta['doc_id']}#{meta['page']}"
        assert meta["doc_type"] in ("posting", "disclosure")
        assert meta["user_id"] == PUBLIC
        assert doc.page_content and not doc.page_content.startswith("#")


def test_posting_ids_and_versions():
    docs = posting_chunks()
    assert all(re.fullmatch(r"JOB-\d{3}/v\d+#\d+", doc.id) for doc in docs)
    for doc in docs:
        job_id, version = doc.metadata["doc_id"].split("/v")
        assert doc.metadata["job_id"] == job_id and doc.metadata["version"] == int(version)
    # 이벤트 목록에 있는 공고 버전이 모두 색인된다
    indexed = {doc.metadata["doc_id"] for doc in docs}
    assert {f"{e['job_id']}/v{e['version']}" for e in data.events().values()} <= indexed


def test_disclosure_ids_and_related_job():
    docs = disclosure_chunks()
    assert {doc.metadata["doc_id"] for doc in docs} == {
        "disclosures/D-001_related", "disclosures/D-002_unrelated", "disclosures/D-003_correction"}
    assert all(doc.metadata["version"] is None for doc in docs)
    related = {doc.metadata["doc_id"]: doc.metadata["job_id"] for doc in docs}
    assert related["disclosures/D-001_related"] == "JOB-001"


def test_building_twice_gives_the_same_ids():
    """노션 '조각 ID 고정'·'중복 확인': 두 번 만들어도 개수와 ID가 같다."""
    first, second = build(), build()
    assert [doc.id for doc in first] == [doc.id for doc in second]
    assert len({doc.id for doc in first}) == len(first)


def test_job_citations_are_in_chunks():
    """평가 정답에 나오는 공고 인용 문구는 그 공고 버전의 조각 하나에 들어 있다."""
    chunks: dict[str, list[str]] = {}
    for doc in posting_chunks():
        chunks.setdefault(doc.metadata["doc_id"], []).append(doc.page_content)
    cites = []
    for line in (data.DATA / "eval" / "action_cases.jsonl").read_text(encoding="utf-8").splitlines():
        cites += json.loads(line).get("job_citations", [])
    assert cites
    for cite in cites:
        texts = chunks[f"{cite['job_id']}/v{cite['version']}"]
        assert any(cite["quote"] in text for text in texts), cite


def test_public_chunks_pass_every_user_filter():
    """형준 user_filter를 그대로 통과한다(게스트 포함)."""
    docs = build()
    for user_id in ("U1", "U4", "guest-1234"):
        assert all(user_filter(user_id)(doc) for doc in docs)
