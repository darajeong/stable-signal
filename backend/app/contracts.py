"""A와 B가 함께 쓰는 약속. 바꿀 때는 둘이 합의한다.

그래프의 각 단계는 State를 읽고 바꿀 값만 돌려준다.
DB, 검색, 모델처럼 바깥과 닿는 일은 Deps로만 한다.
"""
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Literal, TypedDict

from langchain_core.language_models import BaseChatModel

DRAFTING, SUBMITTED, WITHDRAWN = "작성 중", "지원 완료", "지원 포기"
UNREGISTERED = "미등록"  # 관심 공고로 등록하지 않은 공고. 희망 직무와 관련 있을 때만 처리한다(규칙 8).
DOC_PASSED = "서류 합격"  # 사건 5: 이 상태로 바뀌면 면접 패키지를 준비한다
MAX_RESEARCH = 2  # 첫 검색 뒤 다시 검색하는 최대 횟수

# 사건 종류. 노션 state 초안의 이름을 쓴다. 사건 8개를 정하면 여기에 더한다.
# 지금 그래프가 처리하는 것은 공고 도착(NEW_POSTING), 지원 상태 변경(STAGE_CHANGED, 사건 5 서류 합격),
# 지원서 저장(RESUME_SAVED, 사건 6 일관성 경보), 최근 공고 흐름(MARKET_TREND, 사건 3 숨은 강점),
# 면접 전날(INTERVIEW_EVE, 사건 8 면접 전날 브리핑), 새 공시(DISCLOSURE, 사건 4 공시 면접 포인트), 마감 확인(DEADLINE_CHECK, 사건 7 마감 D-3)이다. 재도전(사건 2)은 공고 도착(NEW_POSTING) 안에서 지난 지원 기록으로 가른다.
# 새 공고와 공고의 새 버전은 모두 NEW_POSTING에 든다.
EVENT_TYPES = ("NEW_POSTING", "RESUME_SAVED", "STAGE_CHANGED", "MARKET_TREND", "INTERVIEW_EVE", "DISCLOSURE", "DEADLINE_CHECK")

# 판단 사유 코드. 화면 src/features/agent/engine.ts의 REASONS와 같은 이름을 써서 화면 문구를 그대로 쓴다.
# tests/test_reason_codes.py가 화면 목록에 있는 이름인지 확인한다.
REASON_CODES = {
    "NEW_RELEVANT_POSTING": "ACTION",  # 처음 처리하는 공고에 근거가 다 있음
    "MATERIAL_CHANGE": "ACTION",  # 이전 버전보다 요건이나 마감이 바뀌었고 근거가 다 있음
    "DUPLICATE_EVENT": "SILENT",  # 규칙 1: 이미 처리한 버전, 내용이 같은 재게시
    "STALE_VERSION": "SILENT",  # 규칙 2: 더 새로운 버전을 이미 처리함
    "NO_ACTION_NEEDED": "SILENT",  # 규칙 3 지원 포기, 규칙 4 요건과 마감이 같음
    "NOT_RELEVANT": "SILENT",  # 규칙 8: 등록하지 않은 공고가 희망 직무와 관련 없음
    "POSTING_CLOSED": "SILENT",  # 규칙 9: 접수가 끝난 공고
    "USER_MUTED": "SILENT",  # 규칙 10: 사용자가 그만 알려 달라고 한 공고(시그의 기억)
    "MISSING_REQUIRED_INFO": "HOLD",  # 규칙 5: 공고에 마감이나 필수 요건이 없음
    "INSUFFICIENT_EVIDENCE": "HOLD",  # 규칙 6: 경력 자료에 근거가 없음
    "NO_CAREER": "HOLD",  # 규칙 6: 로그인 계정이 서버에 경력을 넣지 않아 맞춰 볼 수 없음(실제 공고). 공고가 바뀌는지는 본다
    # 사건 6 일관성 경보 (화면 src/features/agent/signals.ts의 SIGNAL_REASONS와 같은 이름)
    "CONSISTENCY_CONFLICT": "ACTION",  # 같은 프로젝트를 지원서마다 다르게 적었고 원본에서 맞는 값을 찾음
    "CONSISTENCY_OK": "SILENT",  # 같은 프로젝트의 수치가 모두 같음
    "CONSISTENCY_SOURCE_MISSING": "HOLD",  # 수치가 다른데 원본에서도 어느 값이 맞는지 못 찾음
    # 사건 5 서류 합격 (화면 src/features/agent/engine.ts의 REASONS와 같은 이름)
    "STAGE_DOC_PASSED": "ACTION",  # 서류 합격이고 면접 일정·형식이 있음 → 면접 패키지
    "INTERVIEW_PACKAGE_READY": "SILENT",  # 이 지원 건의 면접 패키지를 이미 만들었음
    "INTERVIEW_INFO_MISSING": "HOLD",  # 면접 일정이나 형식이 비어 있음
    # 사건 3 숨은 강점 (화면 src/features/agent/signals.ts의 SIGNAL_REASONS와 같은 이름)
    "MARKET_BURIED": "ACTION",  # 최근 공고가 자주 찾는 경험이 경력기술서 뒤쪽(3번째 이후)이나 밖에 있음
    "MARKET_ALREADY_FRONT": "SILENT",  # 그 경험이 이미 경력기술서 앞쪽(1~2번째)에 있음
    "MARKET_NOT_IN_CAREER": "SILENT",  # 자주 나오는 요건이 경력에 없음 (숨은 강점이 아니라 보완할 역량)
    "MARKET_NO_TREND": "SILENT",  # 5건 중 3건 이상 나온 요건이 없음
    "MARKET_PROOF_MISSING": "HOLD",  # 경험은 있지만 그 프로젝트에 성과 수치나 역할이 없음
    "SIGNAL_DUPLICATE": "SILENT",  # 같은 공고 흐름으로 만든 제안이 승인을 기다리고 있음
    # 사건 8 면접 전날 (화면 signals.ts의 SIGNAL_REASONS)
    "INTERVIEW_EVE_BRIEFING": "ACTION",  # 내일 면접이 있고 브리핑이 없음 → 1페이지 브리핑
    "INTERVIEW_BRIEFING_READY": "SILENT",  # 이 면접의 브리핑을 이미 만들었음
    "INTERVIEW_TIME_PLACE_MISSING": "HOLD",  # 면접 시간이나 장소가 비어 있음
    # 사건 2 재도전 (화면 signals.ts의 SIGNAL_REASONS)
    "RETRY_NEW_ROLE": "ACTION",  # 지난번 불합격·철회한 회사에 다른 유형의 직무가 열림 → 재도전 전략서
    "RETRY_SAME_ROLE": "SILENT",  # 지난번과 같은 유형의 직무
    "RETRY_REASON_MISSING": "HOLD",  # 지난 지원의 탈락·철회 사유 기록이 없음
    # 사건 4 새 공시 (화면 signals.ts의 SIGNAL_REASONS)
    "DISCLOSURE_RELEVANT": "ACTION",  # 지원 중인 회사의 공시가 지원 직무 키워드와 관련 있음 → 면접 포인트
    "DISCLOSURE_UNRELATED": "SILENT",  # 지원 직무 키워드로 찾은 공시 점수가 기준보다 낮음
    "DISCLOSURE_NOT_APPLIED": "SILENT",  # 진행 중인 지원 건이 없는 회사의 공시
    "DISCLOSURE_CONFLICT": "HOLD",  # 정정 공시이고 앞 공시와 숫자가 다름
    # 사건 7 마감 D-3 (화면 signals.ts의 SIGNAL_REASONS)
    "DEADLINE_SOON": "ACTION",  # 접수 마감이 3일 안이고 아직 작성 중 → 남은 할 일 체크리스트
    "DEADLINE_SUBMITTED": "SILENT",  # 이미 지원서를 냄(지원 완료, 서류 합격)
    "DEADLINE_NOT_YET": "SILENT",  # 마감까지 4일 넘게 남음
    "DEADLINE_PASSED": "SILENT",  # 마감이 지남
    "DEADLINE_UNCLEAR": "HOLD",  # 상시 채용이거나 마감일이 없음
}


class Deadline(TypedDict):
    kind: Literal["date", "rolling", "missing"]
    value: str


class Facts(TypedDict):
    """공고에서 뽑은 사실. required와 preferred는 원문에 있는 문장 그대로 담는다."""

    deadline: Deadline
    required: list[str]
    preferred: list[str]


class Evidence(TypedDict):
    ref: str  # "U1/P-03#2"
    title: str
    text: str
    score: float


class Seen(TypedDict):
    """이미 처리한 공고 버전"""

    version: int
    content_hash: str
    application_status: str
    facts: Facts | None


class Decision(TypedDict):
    action: Literal["ACTION", "SILENT", "HOLD"]
    rule: int  # 기획서 판단 기준의 순서 번호 1~7, 대회 기준에 맞춰 더한 8(선호 무관)·9(마감)
    reason: str  # 이번 실행에 맞춘 설명
    reason_code: str  # REASON_CODES의 이름. 화면은 이 코드로 문구를 고른다.


class Draft(TypedDict):
    kind: Literal["resume_revision", "interview_questions", "interview_package", "interview_briefing", "retry_strategy", "disclosure_points", "deadline_checklist"]
    made_by: Literal["template", "agent"]
    recipient: str
    subject: str
    body: str
    files: dict[str, str]  # 에이전트가 남긴 중간 파일


class Matching(TypedDict):
    """요건별 근거, 적합도, 앞에 둘 프로젝트 순위. 모델 없이 계산한다(steps/match.py)."""

    fit: dict  # {"score": 0~100, "required": [근거 있는 수, 전체], "preferred": [근거 있는 수, 전체]}
    requirements: list[dict]  # [{"requirement", "kind": "필수"|"우대", "refs": [출처]}]
    top_projects: list[dict]  # 최대 5개 [{"project": "U1/P-03", "title", "requirements", "refs", "points", "score"}]


class State(TypedDict, total=False):
    """그래프가 읽고 쓰는 값. 노션 state 초안의 이름과는 이렇게 대응한다.

    event_id, event_type, user_id, job_id, version: 같은 이름
    evidence: evidence / attempts: searches / decision, reason_code: decision["action"], decision["reason_code"]
    outputs: draft / approval_id: run_id (승인 요청은 실행 하나에 하나)
    """

    # 시작할 때 채워지는 값
    run_id: str
    event_id: str
    event_type: str  # EVENT_TYPES 중 하나
    user_id: str
    job_id: str
    version: int
    content_hash: str
    application_status: str
    posting: str
    received_at: str  # 사건이 도착한 시각(ISO). 마감 판단의 기준이다(규칙 9).
    desired_roles: list[str]  # 사용자의 희망 직무(data/profiles.json). 등록하지 않은 공고를 거를 때 쓴다(규칙 8).
    history: list[Seen]
    muted: bool  # 사용자가 이 공고를 그만 알려 달라고 했는지(시그의 기억, 규칙 10)
    wishes: list[str]  # 사용자가 전에 결과물을 거절하며 남긴 부탁(시그의 기억). 글쓰기에만 쓴다
    interview: dict | None  # 사건 5: 면접 일정·형식 (data/interviews.json)
    prepared: bool  # 사건 5: 이 지원 건의 면접 패키지를 이미 만들었는지
    briefed: bool  # 사건 8: 이 면접의 전날 브리핑을 이미 만들었는지 (면접 일정·장소는 interview)
    role_key: str  # 사건 2: 이 공고의 직무 유형(data/events.json). 지난 지원과 같은 유형인지 볼 때 쓴다.
    past_applications: list[dict]  # 사건 2: 이 사용자의 지난 지원 결과와 사유(data/past_applications.json)
    disclosure_id: str  # 사건 4: 공시 파일 이름(data/disclosures/<이름>.md, 예 "D-001_related")
    job_posting: str  # 사건 4: 공시와 비교할 지원 공고 원문 (posting에는 공시 원문이 들어간다)
    disclosure_done: bool  # 사건 4: 이 공시로 만든 면접 포인트가 이미 승인 대기 중이거나 보냈는지
    reminded: bool  # 사건 7: 이 마감 사건으로 만든 체크리스트가 이미 승인 대기 중이거나 보냈는지
    documents: list[str]  # 사건 7: 사용자가 가진 제출 서류 이름(예 ["경력기술서"])
    pending_drafts: list[str]  # 사건 7: 같은 지원 건에서 아직 승인하지 않은 수정안 제목
    market_prior: dict  # 사건 3: 앞서 만든 제안 {"pending": 승인 대기 중인지, "moved": 승인해서 앞으로 올린 프로젝트 이름}
    # 단계마다 채우는 값
    facts: Facts
    evidence: dict[str, list[Evidence]]  # 요건 문장 -> 근거
    searches: int
    missing: list[str]  # HOLD일 때 부족한 정보
    gaps: list[str]  # 근거가 없는 우대 요건
    matching: Matching  # 적합도와 프로젝트 순위 (search 단계)
    retry: dict  # 사건 2: 재도전으로 판단한 지난 지원 기록 (steps/retry.py)
    disclosure: dict  # 사건 4: 관련 있다고 본 공시 {"id", "title", "company", "score", "matched"} (steps/disclosure.py)
    deadline_check: dict  # 사건 7: 남은 할 일 체크리스트 {"company", "title", "deadline", "days_left", "documents", "pending_drafts", "apply_to"}
    market: dict  # 사건 3: 최근 공고 5건 집계, 자주 나온 경험, 경력기술서 위치 (steps/market.py)
    decision: Decision
    draft: Draft
    usage: dict  # 모델을 쓴 실행의 비용 장부: 역할별 모델, 모델별 토큰, 추정 비용, 상위 모델 재실행 이유
    outcome: Literal["sent", "rejected", "invalid"]
    outcome_reason: str


@dataclass
class Deps:
    search: Callable[[str, str], list[Evidence]]  # (user_id, query) -> 근거 후보
    invalid_reason: Callable[[str], str | None]  # run_id -> 발송하면 안 되는 이유
    send: Callable[[str, Draft], None]  # 모의 발송함 기록. 같은 run_id는 한 번만 남는다.
    model: BaseChatModel | None = None  # 상위 모델: 조정자와 writer
    model_light: BaseChatModel | None = None  # 작업자 모델: posting-analyst, career-matcher. 없으면 model을 쓴다.
    token_limit: int = 0  # 실행 하나의 토큰 상한. 0이면 상한 없음.
    draft_check: bool = False  # Deep Agents 결과물 검사와 한 번 고치기(steps/draft_check.py)
    effort: dict[str, str] = field(default_factory=dict)  # 역할별 추론 강도 {"writer": "medium"}. 비면 모델 기본값
    judge: BaseChatModel | None = None  # AI 재확인에 쓰는 모델(EVIDENCE_JUDGE=1일 때만). None이면 규칙만 쓴다.
    finder: BaseChatModel | None = None  # AI 근거 찾기에 쓰는 모델(EVIDENCE_FALLBACK=1일 때만). 규칙이 다 못 찾은 요건만 묻는다.
    approved_hash: Callable[[str], str | None] | None = None  # run_id -> 승인할 때 저장한 결과물 지문. None이면 검사하지 않는다.


def decide(action: str, rule: int, reason: str, code: str) -> dict:
    if REASON_CODES.get(code) != action:
        raise ValueError(f"사유 코드 {code}는 {action} 판단에 쓸 수 없습니다.")
    return {"decision": {"action": action, "rule": rule, "reason": reason, "reason_code": code}}
