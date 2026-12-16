"""벡터 검색 (노션 12/16 공동 '검색기 하나로 합치기'). OpenAI를 부르지 않는 가짜 임베딩으로 확인한다."""
import math
import zlib

import pytest
from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings

from app import data, index_careers, search
from app.contracts import Evidence
from app.steps.search import tokens
from app.vector_search import VectorSearch


class TokenEmbeddings(Embeddings):
    """두 글자 단위 낱말을 칸에 세는 가짜 임베딩. 같은 낱말이 많을수록 가깝다."""

    size = 512

    def _embed(self, text: str) -> list[float]:
        vector = [0.0] * self.size
        for token in tokens(text):
            vector[zlib.crc32(token.encode()) % self.size] += 1.0
        norm = math.sqrt(sum(v * v for v in vector)) or 1.0
        return [v / norm for v in vector]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._embed(text) for text in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._embed(text)


POSTING_V1 = Document("필수 요건: 데이터 분석 경력 2년 이상", id="JOB-001/v1#3",
                      metadata={"doc_type": "posting", "user_id": "public", "job_id": "JOB-001", "version": 1,
                                "ref": "JOB-001/v1#3", "title": "JOB-001 v1"})
POSTING_V2 = Document("필수 요건: SQL 실무 경험", id="JOB-001/v2#3",
                      metadata={"doc_type": "posting", "user_id": "public", "job_id": "JOB-001", "version": 2,
                                "ref": "JOB-001/v2#3", "title": "JOB-001 v2"})
DISCLOSURE = Document("SQL 기반 데이터 플랫폼에 투자한다는 공시", id="disclosures/D-001#1",
                      metadata={"doc_type": "disclosure", "user_id": "public", "ref": "disclosures/D-001#1"})


@pytest.fixture(scope="module")
def searcher() -> VectorSearch:
    return VectorSearch(TokenEmbeddings(), index_careers.build() + [POSTING_V1, POSTING_V2, DISCLOSURE])


def test_result_shape_and_order(searcher):
    rows = searcher.search("U1", "SQL 실무 경험", ["career"], k=3)
    assert rows and len(rows) <= 3
    assert all(set(row) == set(Evidence.__annotations__) for row in rows)
    assert [row["score"] for row in rows] == sorted((row["score"] for row in rows), reverse=True)


def test_same_text_comes_first(searcher):
    """문단 원문으로 찾으면 그 문단이 1위다. 실제 검색 품질은 evals.hit_at_3 --method vector로 잰다."""
    row = next(r for r in data.career("U1") if r["ref"] == "U1/P-03#2")
    assert searcher.search("U1", row["text"], ["career"])[0]["ref"] == "U1/P-03#2"


@pytest.mark.parametrize("user_id", ["U1", "U2", "U3", "U4"])
def test_only_own_career(user_id, searcher):
    rows = searcher.search(user_id, "데이터 분석 SQL 대시보드 실험 고객", ["career"], k=50)
    assert rows and all(row["ref"].startswith(f"{user_id}/") for row in rows)


def test_submissions_and_other_types_stay_out_unless_asked(searcher):
    rows = searcher.search("U1", "결제 비율 18.2% 19.6% 21.4%", ["career"], k=50)
    assert not [row for row in rows if row["ref"].startswith("submissions/")]


def test_public_chunks_are_shared_and_mixed_by_score(searcher):
    for user_id in ("U1", "U4"):
        rows = searcher.search(user_id, "SQL 실무 경험", ["career", "posting", "disclosure"], k=50)
        refs = [row["ref"] for row in rows]
        assert {"JOB-001/v2#3", "disclosures/D-001#1"} <= set(refs)
        assert all(ref.startswith(f"{user_id}/") or not ref.startswith("U") for ref in refs)
        assert [row["score"] for row in rows] == sorted((row["score"] for row in rows), reverse=True)


def test_job_and_version_filter_only_postings(searcher):
    rows = searcher.search("U1", "필수 요건", ["posting", "disclosure"], job_id="JOB-001", version=2, k=50)
    refs = {row["ref"] for row in rows}
    assert "JOB-001/v2#3" in refs and "JOB-001/v1#3" not in refs
    assert "disclosures/D-001#1" in refs


def test_search_evidence_uses_vector_when_asked(monkeypatch, searcher):
    monkeypatch.setattr("app.vector_search.vector_search", lambda: searcher)
    rows = search.search_evidence("U1", "SQL 실무 경험", ["career", "posting"], method="vector")
    assert rows and {row["ref"] for row in rows} & {"U1/P-03#2", "JOB-001/v2#3"}

    monkeypatch.setenv("SEARCH_METHOD", "vector")
    assert search.search_evidence("U1", "SQL 실무 경험", ["career", "posting"]) == rows


def test_keyword_stays_the_default(monkeypatch):
    def fail():
        raise AssertionError("키워드 검색에서 벡터 저장소를 만들면 안 된다")

    monkeypatch.setattr("app.vector_search.vector_search", fail)
    assert search.search_evidence("U1", "SQL 실무 경험", ["career"])


def test_unknown_method_is_rejected():
    with pytest.raises(ValueError):
        search.search_evidence("U1", "SQL", ["career"], method="magic")
