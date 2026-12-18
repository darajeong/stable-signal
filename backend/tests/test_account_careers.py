"""로그인 계정의 경력 분리 (다라 12/18 계획 3번).

경력 검색과 출처 검사가 로그인한 계정의 경력만 본다. 형준 계정으로 돌리면 다라 경력은 절대 나오지 않는다.
경력 문서는 DB의 careers 표에서 읽는다(화면이 본인 계정으로 쓰고, 백엔드는 확인된 계정 id의 줄만 읽는다).
"""
import pytest
from sqlalchemy import insert

from app import data
from app import store as st
from app.search import search_evidence
from app.steps.write import REF, SourceError, check_refs

DARA = "0b6f2c1e-1111-4a5b-9c3d-0000000000aa"
HYEONG = "7d3e9a40-2222-4c6d-8e1f-0000000000bb"

DARA_DOCS = [
    {"doc_id": "resume", "title": "다라 경력기술서", "body": "카프카 스트리밍 파이프라인을 설계해 지연을 40% 줄였다.\n\n쿠버네티스 배포 자동화를 맡았다."},
    {"doc_id": "P-01", "title": "실시간 추천", "body": "---\nrole: 백엔드 리드\n---\n추천 API 응답 시간을 120ms로 낮췄다."},
]
HYEONG_DOCS = [
    {"doc_id": "resume", "title": "형준 경력기술서", "body": "엑셀 매출 대시보드를 만들어 주간 보고 시간을 절반으로 줄였다.\n\nSQL로 주문 데이터를 추출했다."},
]


@pytest.fixture
def accounts(service):
    with service.store.engine.begin() as db:
        for user_id, docs in ((DARA, DARA_DOCS), (HYEONG, HYEONG_DOCS)):
            for doc in docs:
                db.execute(insert(st.careers).values(user_id=user_id, updated_at=st.now(), **doc))
    yield service
    data.use_account_careers(None)


def test_account_reads_only_own_rows(accounts):
    rows = data.career(HYEONG)
    assert rows and all(row["ref"].startswith(f"{HYEONG}/") for row in rows)
    assert not any("카프카" in row["text"] or "쿠버네티스" in row["text"] for row in rows)
    assert [row["ref"] for row in data.career(DARA)] == [f"{DARA}/P-01#1", f"{DARA}/resume#1", f"{DARA}/resume#2"]


@pytest.mark.parametrize("query", ["카프카 스트리밍 파이프라인", "쿠버네티스 배포 자동화", "추천 API 응답 시간"])
def test_hyeongjun_search_never_returns_dara(accounts, query):
    """다라 경력에만 있는 말로 찾아도 형준 계정에서는 다라 문단이 0건이다(그래프 검색 단계와 검색 API 둘 다)."""
    from_graph = accounts.deps.search(HYEONG, query)
    from_api = search_evidence(HYEONG, query, ["career"], k=10)
    for found in (from_graph, from_api):
        assert all(row["ref"].startswith(f"{HYEONG}/") for row in found)
        assert not any(row["ref"].startswith(f"{DARA}/") for row in found)


def test_dara_search_finds_her_own(accounts):
    found = accounts.deps.search(DARA, "카프카 스트리밍 파이프라인")
    assert found[0]["ref"] == f"{DARA}/resume#1"


def test_vector_method_falls_back_to_keyword_for_accounts(accounts):
    """벡터 색인은 예제 사용자로만 만든다. 로그인 계정은 임베딩을 부르지 않고 키워드로 찾는다."""
    found = search_evidence(DARA, "카프카 스트리밍", ["career"], method="vector")
    assert found and found[0]["ref"] == f"{DARA}/resume#1"


def test_source_check_rejects_other_accounts_ref(accounts):
    allowed = {row["ref"] for row in data.career(HYEONG)}
    check_refs(f"SQL 추출 경험을 앞에 둡니다 [{HYEONG}/resume#2]", allowed)
    with pytest.raises(SourceError):
        check_refs(f"카프카 경험을 강조합니다 [{DARA}/resume#1]", allowed)
    with pytest.raises(SourceError):
        check_refs(f"섞어 쓴 출처 [{HYEONG}/resume#2] [{DARA}/P-01#1]", allowed)


def test_ref_pattern_reads_example_and_account_refs_only():
    body = f"[U1/P-03#2] [{DARA}/resume#1] [{HYEONG}/P-01.v2#3] [submissions/U1_JOB-001#1] [not-a-user/resume#1]"
    assert REF.findall(body) == ["U1/P-03#2", f"{DARA}/resume#1", f"{HYEONG}/P-01.v2#3"]


def test_projects_and_resume_for_accounts(accounts):
    """사건 3(숨은 강점)이 읽는 경력기술서와 프로젝트도 계정 것만 나온다."""
    assert data.resume(DARA).startswith("---\ntitle: 다라 경력기술서")
    assert data.projects(DARA) == [{"id": "P-01", "title": "실시간 추천", "role": "백엔드 리드", "text": "추천 API 응답 시간을 120ms로 낮췄다."}]
    assert data.projects(HYEONG) == []


def test_unknown_or_malformed_accounts(accounts):
    with pytest.raises(KeyError):
        data.career("9a9a9a9a-0000-4000-8000-000000000000")  # 경력을 아직 안 넣은 계정
    with pytest.raises(KeyError):
        data.career("U9")  # 예제 사용자도 계정 id도 아님
    data.use_account_careers(lambda user_id: [{"doc_id": "../etc", "title": "x", "body": "y"}])
    with pytest.raises(ValueError):
        data.career(DARA)


def test_example_users_unchanged(service):
    assert data.career("U1")[0]["ref"] == "U1/resume#1"
    assert data.is_example_user("U1") and not data.is_example_user(DARA)
    data.use_account_careers(None)
    with pytest.raises(KeyError):
        data.career(DARA)  # 서버가 DB를 끼우지 않으면 계정 경력은 없다


def test_user_id_columns_fit_account_ids():
    """로그인 계정 id(uuid 36글자)가 모든 표의 user_id 칸에 들어간다. SQLite는 길이를 검사하지 않아서 정의로 확인한다."""
    sizes = {name: table.c.user_id.type.length for name, table in st.meta.tables.items() if "user_id" in table.c}
    assert set(sizes) >= {"applications", "seen", "runs", "outbox", "careers"}
    assert all(size >= len(DARA) == 36 for size in sizes.values())

