"""API·그래프가 주고받는 데이터 형태. 프런트엔드 src/types/index.ts의 이름과 맞춘다."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Decision = Literal["ACTION", "SILENT", "HOLD"]
EventType = Literal["JOB_CREATED", "JOB_UPDATED"]


class Requirement(BaseModel):
    id: str
    text: str


class JobVersion(BaseModel):
    job_id: str
    version: int
    title: str
    company: str
    role: str
    published_at: str
    deadline: str
    responsibilities: list[str] = []
    required: list[Requirement] = []
    preferred: list[Requirement] = []
    documents: list[str] | None = None  # None = 필수 제출 서류 정보 누락
    change_note: str | None = None


class JobEvent(BaseModel):
    """수신 이벤트. 예제 재생이면 source='replay', 실제 연동이면 수집기 이름."""
    model_config = ConfigDict(extra="forbid")
    event_id: str = Field(pattern=r"^[A-Za-z0-9_\-:.]{3,80}$")
    type: EventType
    job_id: str
    version: int = Field(ge=1)
    persona_id: str
    source: str = "replay"
    payload: JobVersion | None = None  # 없으면 시드에 있는 해당 버전을 쓴다


class ResumeSentence(BaseModel):
    id: str           # 예: R-p1-s1
    project: str
    text: str


class Persona(BaseModel):
    persona_id: str
    name: str
    desired_roles: list[str]
    applied: dict[str, int] = {}   # job_id → 지원 완료한 공고 버전
    resume: list[ResumeSentence]


class Evidence(BaseModel):
    chunk_id: str
    doc_type: Literal["job", "resume"]
    job_id: str | None = None
    version: int | None = None
    text: str
    score: float


class DraftChange(BaseModel):
    """경력기술서 수정안의 문장 1개. 근거 chunk_id가 반드시 붙는다."""
    sentence_id: str
    before: str
    after: str
    reason: str
    evidence_ids: list[str]


class Draft(BaseModel):
    summary: str
    changes: list[DraftChange]


class DecisionIn(BaseModel):
    comment: str | None = Field(default=None, max_length=500)
