"""SEARCH_METHOD=hybrid: 키워드로 후보를 고르고 벡터 순위로 다시 줄 세운다. 벡터만으로 후보를 더하지 않는다."""
from langchain_core.embeddings import DeterministicFakeEmbedding

from app import data, vector_search
from app.steps import search as steps_search


def fake_store(monkeypatch):
    store = vector_search.VectorSearch(embeddings=DeterministicFakeEmbedding(size=32))
    monkeypatch.setattr(vector_search, "vector_search", lambda: store)


def test_hybrid_only_reorders_keyword_candidates(monkeypatch):
    fake_store(monkeypatch)
    keyword = {d.metadata["ref"] for d in steps_search.KeywordRetriever(user_id="U1", k=50).invoke("SQL 추출")}
    found = steps_search.HybridRetriever(user_id="U1", k=5).invoke("SQL 추출")
    assert found and {d.metadata["ref"] for d in found} <= keyword
    assert all(d.metadata["ref"].startswith("U1/") for d in found)


def test_hybrid_stays_empty_without_keyword_overlap(monkeypatch):
    fake_store(monkeypatch)
    assert steps_search.HybridRetriever(user_id="U1").invoke("zzqx") == []  # 그래야 다시 찾기와 HOLD(규칙 6)가 돈다


def test_graph_uses_hybrid_only_for_example_users(monkeypatch):
    monkeypatch.setenv("SEARCH_METHOD", "hybrid")
    assert isinstance(steps_search.retriever("U1"), steps_search.HybridRetriever)
    monkeypatch.setattr(data, "is_example_user", lambda user_id: False)
    assert isinstance(steps_search.retriever("someone"), steps_search.KeywordRetriever)  # 로그인 계정은 벡터 색인이 없다
    monkeypatch.setenv("SEARCH_METHOD", "keyword")
    assert isinstance(steps_search.retriever("U1"), steps_search.KeywordRetriever)


def test_resume_lines_link_to_their_project():
    links = steps_search.resume_links("U1")
    assert links["U1/resume#3"] == "U1/P-01"  # 월간 매출 보고 자동화
    rows = {row["ref"]: row["text"] for row in data.career("U1")}
    company = next(ref for ref, text in rows.items() if ref.startswith("U1/resume#") and "재직 중" in text)
    assert company not in links  # 회사·기간 줄은 잇지 않는다
    future = next(ref for ref, text in {r["ref"]: r["text"] for r in data.career("U4")}.items() if "예정" in text)
    assert future not in steps_search.resume_links("U4")  # 앞으로 할 일은 잇지 않는다


def test_expand_keeps_resume_line_and_adds_project_detail():
    from langchain_core.documents import Document

    rows = {row["ref"]: row for row in data.career("U1")}
    line = Document(rows["U1/resume#3"]["text"], metadata={"ref": "U1/resume#3", "title": "경력기술서", "score": 1.0})
    other = Document(rows["U1/P-08#1"]["text"], metadata={"ref": "U1/P-08#1", "title": rows["U1/P-08#1"]["title"], "score": 0.5})
    out = steps_search.HybridRetriever(user_id="U1", expand=True)._expand([line, other], vector_rank={})
    refs = [d.metadata["ref"] for d in out]
    assert refs[0] == "U1/resume#3"  # 이력서 줄은 그대로 둔다
    assert refs[1].startswith("U1/P-01#") and out[1].metadata["via"] == "U1/resume#3"  # 바로 뒤에 프로젝트 상세 문단
    assert refs[2] == "U1/P-08#1"
    assert len(refs) == len(set(refs))


def test_expand_is_off_unless_asked(monkeypatch):
    monkeypatch.setenv("SEARCH_METHOD", "hybrid")
    monkeypatch.delenv("SEARCH_EXPAND", raising=False)
    assert steps_search.retriever("U1").expand is False
    monkeypatch.setenv("SEARCH_EXPAND", "1")
    assert steps_search.retriever("U1").expand is True


def test_vector_chunks_carry_title_but_results_do_not():
    from app import index_careers

    rows = {row["ref"]: row for row in data.career("U1")}
    for doc in index_careers.career_chunks():
        if doc.metadata["user_id"] != "U1":
            continue
        row = rows[doc.id]
        assert doc.page_content == f'{row["title"]}\n{row["text"]}'  # 임베딩할 글에는 제목 한 줄
        assert doc.metadata["body"] == row["text"]
    store = vector_search.VectorSearch(embeddings=DeterministicFakeEmbedding(size=32))
    for found in store.search("U1", "SQL", ["career"], k=5):
        assert found["text"] == rows[found["ref"]]["text"]  # 검색 결과는 제목 없는 원래 문단


def test_keyword_search_has_no_title_header():
    # 키워드 검색에 제목을 붙이면 A12(제품팀이 설계한 A/B 테스트)가 ACTION으로 바뀐다(data/eval/search_comparison.md 1절)
    found = steps_search.KeywordRetriever(user_id="U1", k=50).invoke("매출 현황 화면 제작")
    assert all(not d.page_content.startswith(d.metadata["title"]) for d in found)
