"""사건 4 새 공시 (노션 12/18 ①).

U1이 무신사 JOB-001(데이터 분석가)을 '작성 중'일 때 무신사 공시가 오면
- 회원 데이터 플랫폼 투자(D-001): 지원 직무 키워드와 점수가 기준 이상 → ACTION 경로(면접 포인트)
- 물류센터 부지 취득(D-002): 점수 0 → SILENT
- D-001의 정정(D-003): 투자 금액·기간 숫자가 바뀜 → HOLD
"""
import pytest

from app import data
from app.steps.disclosure import RELEVANT_SCORE, corrected_numbers, disclosure, is_correction, previous_id
from app.steps.write import SourceError, check_refs, disclosure_paragraphs
from tests.conftest import play


def state(doc: str, **extra) -> dict:
    path = next((data.DATA / "disclosures").glob(f"{doc}_*.md"))
    return {
        "user_id": "U1", "job_id": "JOB-001", "application_status": "작성 중",
        "disclosure_id": path.stem, "posting": path.read_text(encoding="utf-8"),
        "job_posting": data.posting("JOB-001", 2),
    } | extra


def code(result: dict) -> str:
    return result["decision"]["reason_code"]


def test_related_goes_to_action_path():
    result = disclosure(state("D-001"))
    assert "decision" not in result  # 판단은 근거 검색 뒤 accept가 ACTION으로 정한다
    found = result["disclosure"]
    assert found["id"] == "D-001_related" and found["company"] == "무신사"
    assert found["score"] >= RELEVANT_SCORE
    assert all(row["ref"].startswith("disclosures/D-001_related#") for row in found["matched"])
    assert result["facts"]["required"]  # 공고 요건으로 경력 근거를 찾는다


def test_unrelated_is_silent():
    result = disclosure(state("D-002"))
    assert code(result) == "DISCLOSURE_UNRELATED" and result["decision"]["action"] == "SILENT"


def test_correction_with_changed_numbers_holds():
    result = disclosure(state("D-003"))
    assert code(result) == "DISCLOSURE_CONFLICT" and result["decision"]["action"] == "HOLD"
    assert result["missing"] == ["투자 금액: 120억 원 → 85억 원 (자기자본 대비 4.8% → 3.4%)",
                                 "투자 기간: 2027-01-01 ~ 2027-12-31 → 2027-04-01 ~ 2028-03-31"]
    assert "D-001" in result["decision"]["reason"]


def test_correction_helpers():
    text = state("D-003")["posting"]
    assert is_correction(text) and previous_id(text) == "D-001"
    assert not is_correction(state("D-001")["posting"])
    assert corrected_numbers("금액: 정정 전 10억 원 → 정정 후 10억 원") == []  # 값이 같으면 바뀐 것이 아니다


def test_no_active_application_is_silent():
    assert code(disclosure(state("D-001", application_status="지원 포기"))) == "DISCLOSURE_NOT_APPLIED"
    assert code(disclosure(state("D-001", application_status="미등록"))) == "DISCLOSURE_NOT_APPLIED"
    other = "# 데이터 분석가\n\n- 회사: 토스 (예시)\n"
    assert code(disclosure(state("D-001", job_posting=other))) == "DISCLOSURE_NOT_APPLIED"  # 다른 회사 공시


def test_already_made_is_silent():
    assert code(disclosure(state("D-001", disclosure_done=True))) == "SIGNAL_DUPLICATE"


# 처음부터 끝까지: 사건 도착 → 판단 → (ACTION이면) 결과물 → 승인 → 모의 발송함 1건

def test_u1_related_disclosure_makes_points_and_sends_once(service):
    session = service.store.create_session()
    run = play(service, session, "U1", "DIS-D-001")
    assert run["status"] == "승인 대기"
    result = run["result"]
    assert (result["decision"]["action"], result["decision"]["reason_code"]) == ("ACTION", "DISCLOSURE_RELEVANT")
    assert result["disclosure"]["id"] == "D-001_related"
    draft = result["draft"]
    assert draft["kind"] == "disclosure_points" and draft["recipient"] == "u1@example.com"
    assert draft["subject"].startswith("[공시 면접 포인트] 무신사")
    body = draft["body"]
    assert "## 공시 핵심 요약" in body and "## 지원 직무와의 연결" in body and "## 면접에서 쓸 포인트 3개" in body
    assert "[disclosures/D-001_related#" in body and body.count("   - 연결할 내 경력") == 3
    career = {row["ref"] for row in data.career("U1")}
    check_refs(body, career, {ref for ref, _ in disclosure_paragraphs(service_state(result))})  # 템플릿도 출처 검사를 통과한다

    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    [sent] = service.store.outbox(session, "U1")
    assert sent["subject"].startswith("[공시 면접 포인트]")
    again = play(service, session, "U1", "DIS-D-001")
    assert again["result"]["decision"]["reason_code"] == "SIGNAL_DUPLICATE"  # 같은 공시는 다시 만들지 않는다


def test_unrelated_and_correction_end_without_approval(service):
    session = service.store.create_session()
    silent = play(service, session, "U1", "DIS-D-002")
    held = play(service, session, "U1", "DIS-D-003")
    assert (silent["status"], silent["result"]["decision"]["reason_code"]) == ("완료", "DISCLOSURE_UNRELATED")
    assert (held["status"], held["result"]["decision"]["reason_code"]) == ("완료", "DISCLOSURE_CONFLICT")
    assert len(held["result"]["missing"]) == 2 and not held["result"].get("draft")
    assert service.store.outbox(session, "U1") == []


def test_withdrawn_user_is_silent(service):
    session = service.store.create_session()
    run = play(service, session, "U3", "DIS-D-001")  # U3는 JOB-001을 지원 포기
    assert run["result"]["decision"]["reason_code"] == "DISCLOSURE_NOT_APPLIED"


def test_source_check_rejects_paragraph_not_in_this_disclosure():
    allowed = {"disclosures/D-001_related#4"}
    check_refs("포인트 [disclosures/D-001_related#4]", set(), allowed)
    with pytest.raises(SourceError, match="이번 공시에 없는 문단"):
        check_refs("포인트 [disclosures/D-002_unrelated#4]", set(), allowed)
    with pytest.raises(SourceError, match="공시 출처가 없습니다"):
        check_refs("출처 없는 포인트", set(), allowed)
    with pytest.raises(SourceError, match="존재하지 않는 출처"):
        check_refs("포인트 [disclosures/D-001_related#4] [U1/P-99#1]", {"U1/P-03#2"}, allowed)


def service_state(result: dict) -> dict:
    return {"disclosure_id": result["disclosure"]["id"], "posting": state("D-001")["posting"]}


def test_relevance_uses_keyword_even_if_server_uses_vector(monkeypatch):
    """기준 3.0은 BM25 점수라 서버가 vector(점수 0~1)로 바뀌어도 관련 공시를 놓치지 않는다."""
    monkeypatch.setenv("SEARCH_METHOD", "vector")
    assert disclosure(state("D-001"))["disclosure"]["score"] >= RELEVANT_SCORE  # ACTION 경로(결정 없이 다음 단계로)
    assert code(disclosure(state("D-002"))) == "DISCLOSURE_UNRELATED"


def test_points_pair_career_with_the_keyword_that_found_the_paragraph():
    from app.steps.write import pair_requirement
    s = {"facts": {"required": ["A 경력"], "preferred": ["B 경험", "C 경험"]},
         "evidence": {"A 경력": [{"ref": "U1/P-01#1"}], "B 경험": [{"ref": "U1/P-02#1"}], "C 경험": [{"ref": "U1/P-03#1"}]},
         "disclosure": {"matched": [{"query": "C 경험", "ref": "disclosures/D-001_related#5"}, {"query": "공고 제목", "ref": "disclosures/D-001_related#8"}]}}
    assert pair_requirement(s, "disclosures/D-001_related#5", set()) == "C 경험"  # 이 문단을 찾은 키워드
    assert pair_requirement(s, "disclosures/D-001_related#8", {"C 경험"}) == "A 경력"  # 제목으로 찾은 문단은 남은 요건
