"""A와 B가 함께 쓰는 약속. 바꿀 때는 둘이 합의한다.

그래프의 각 단계는 State를 읽고 바꿀 값만 돌려준다.
DB, 검색, 모델처럼 바깥과 닿는 일은 Deps로만 한다.
"""
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal, TypedDict

from langchain_core.language_models import BaseChatModel

DRAFTING, SUBMITTED, WITHDRAWN = "작성 중", "지원 완료", "지원 포기"
MAX_RESEARCH = 2  # 첫 검색 뒤 다시 검색하는 최대 횟수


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
    rule: int  # 기획서 판단 기준의 순서 번호 1~7
    reason: str


class Draft(TypedDict):
    kind: Literal["resume_revision", "interview_questions"]
    made_by: Literal["template", "agent"]
    recipient: str
    subject: str
    body: str
    files: dict[str, str]  # 에이전트가 남긴 중간 파일


class State(TypedDict, total=False):
    # 시작할 때 채워지는 값
    run_id: str
    user_id: str
    job_id: str
    version: int
    content_hash: str
    application_status: str
    posting: str
    history: list[Seen]
    # 단계마다 채우는 값
    facts: Facts
    evidence: dict[str, list[Evidence]]  # 요건 문장 -> 근거
    searches: int
    missing: list[str]  # HOLD일 때 부족한 정보
    gaps: list[str]  # 근거가 없는 우대 요건
    decision: Decision
    draft: Draft
    outcome: Literal["sent", "rejected", "invalid"]
    outcome_reason: str


@dataclass
class Deps:
    search: Callable[[str, str], list[Evidence]]  # (user_id, query) -> 근거 후보
    invalid_reason: Callable[[str], str | None]  # run_id -> 발송하면 안 되는 이유
    send: Callable[[str, Draft], None]  # 모의 발송함 기록. 같은 run_id는 한 번만 남는다.
    model: BaseChatModel | None = None


def decide(action: str, rule: int, reason: str) -> dict:
    return {"decision": {"action": action, "rule": rule, "reason": reason}}
