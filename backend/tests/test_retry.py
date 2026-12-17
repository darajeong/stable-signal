"""사건 2 재도전 (노션 12/17 ③).

지난번 불합격·지원 철회한 회사(쿠팡)에 새 공고(JOB-005 쿠팡이츠 광고 매니저)가 오면
- 다른 유형의 직무이고 사유 기록이 있으면 ACTION: 재도전 전략서 → 승인 대기 (U1)
- 사유 기록이 비어 있으면 HOLD (U2)
- 지난번과 같은 유형의 직무면 SILENT (U3)
- 같은 회사의 지난 기록이 없으면 보통 공고처럼 처리한다 (U4 같은 사용자, 다른 회사 공고)
"""
from app.steps.retry import company, retry
from app.steps.write import retry_template
from tests.conftest import play

POSTING = "# 광고 매니저 채용\n\n- 회사: 쿠팡 (회사 이름만 실제)\n"


def state(**past) -> dict:
    row = {"company": "쿠팡", "role": "광고주 컨설팅 AM", "role_key": "ad-account-consulting", "result": "불합격",
           "stage": "1차 면접", "result_at": "2025-06-27", "reason": "직무 FIT 불일치", "job_id": "JOB-006"} | past
    return {"posting": POSTING, "job_id": "JOB-005", "role_key": "eats-ad-account", "past_applications": [row]}


def test_company_name_from_posting():
    assert company(POSTING) == "쿠팡"
    assert company("# 제목만 있음") == ""


def test_rules():
    assert retry(state())["retry"]["role_key"] == "ad-account-consulting"
    assert retry(state(role_key="eats-ad-account"))["decision"]["reason_code"] == "RETRY_SAME_ROLE"
    held = retry(state(reason="  "))
    assert held["decision"]["reason_code"] == "RETRY_REASON_MISSING" and held["missing"] == ["지난 지원 탈락 사유"]
    assert retry(state(result="지원 철회", reason=""))["missing"] == ["지난 지원 철회 사유"]


def test_not_a_retry():
    assert retry(state(company="토스")) == {}  # 다른 회사
    assert retry(state(result="최종 합격")) == {}  # 끝난 결과가 불합격·철회가 아님
    assert retry(state(job_id="JOB-005")) == {}  # 지금 공고에 낸 기록은 재도전이 아니다
    assert retry({"posting": POSTING, "job_id": "JOB-005", "past_applications": []}) == {}


def test_latest_record_wins():
    old = {"company": "쿠팡", "role": "예전 직무", "role_key": "eats-ad-account", "result": "불합격", "result_at": "2024-01-01",
           "reason": "", "job_id": ""}
    s = state()
    s["past_applications"].append(old)
    assert retry(s)["retry"]["role"] == "광고주 컨설팅 AM"  # 2025 기록이 더 최근이다


def test_u1_gets_retry_strategy_and_sends_once(service):
    session = service.store.create_session()
    run = play(service, session, "U1", "JOB-005-v1")
    assert run["status"] == "승인 대기"
    result = run["result"]
    assert result["decision"]["action"] == "ACTION" and result["decision"]["reason_code"] == "RETRY_NEW_ROLE"
    assert result["retry"]["company"] == "쿠팡" and result["retry"]["result"] == "불합격"
    draft = result["draft"]
    assert draft["kind"] == "retry_strategy"
    assert draft["recipient"] == "u1@example.com" and draft["subject"].startswith("[재도전 전략]")
    body = draft["body"]
    assert "직무 FIT 불일치" in body and "## 이번 전략" in body
    assert "[U1/P-03#2]" in body  # 성과 데이터 요건의 경력 출처

    assert service.decide(session, run["id"], True)["status"] == "발송됨"
    [sent] = service.store.outbox(session, "U1")
    assert sent["subject"].startswith("[재도전 전략]")
    again = play(service, session, "U1", "JOB-005-v1")
    assert again["result"]["decision"]["reason_code"] == "DUPLICATE_EVENT"  # 같은 공고를 다시 보내면 중복


def test_u2_without_reason_is_held(service):
    session = service.store.create_session()
    run = play(service, session, "U2", "JOB-005-v1")
    assert run["status"] == "완료"
    decision = run["result"]["decision"]
    assert (decision["action"], decision["rule"], decision["reason_code"]) == ("HOLD", 5, "RETRY_REASON_MISSING")
    assert run["result"]["missing"] == ["지난 지원 철회 사유"] and not run["result"].get("draft")


def test_u3_same_role_is_silent(service):
    session = service.store.create_session()
    run = play(service, session, "U3", "JOB-005-v1")
    decision = run["result"]["decision"]
    assert (decision["action"], decision["reason_code"]) == ("SILENT", "RETRY_SAME_ROLE")
    assert service.store.outbox(session, "U3") == []


def test_template_lists_gaps_as_things_to_prepare():
    """근거가 빈 요건도 보류하지 않고 '보완할 점'으로 적는다."""
    s = state() | {"posting": "# 광고 매니저 채용\n", "retry": state()["past_applications"][0],
                   "facts": {"required": ["광고 영업 경력 3년"], "preferred": ["SQL 사용 경험"], "deadline": {"kind": "rolling", "value": "상시"}},
                   "evidence": {"SQL 사용 경험": [{"ref": "U1/P-03#2", "title": "t", "text": "SQL로 추출했다.", "score": 1.0}]}}
    body = retry_template(s)
    assert '"광고 영업 경력 3년" → 근거 없음 (보완할 점)' in body
    assert "SQL로 추출했다. [U1/P-03#2]" in body
    assert "2. 근거가 있는 요건을 앞에 둔다" in body and "3. 근거가 없는 요건은" in body
