"""환경 설정. 값은 환경변수(또는 backend/.env)에서만 읽는다. 키를 코드·로그에 남기지 않는다."""
from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

try:  # 선택: 로컬 개발 때만 .env를 읽는다. 배포 환경은 플랫폼 환경변수를 쓴다.
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parents[1] / ".env", override=False)
except ImportError:  # pragma: no cover
    pass


def _env(name: str, default: str = "") -> str:
    v = os.getenv(name, default).strip()
    return "" if v.startswith("<") else v  # "<자리표시>" 값은 비어 있는 것으로 본다


def _bool(name: str, default: bool) -> bool:
    v = _env(name, "true" if default else "false").lower()
    return v in ("1", "true", "yes", "on")


@dataclass(frozen=True)
class Settings:
    # offline: LLM·임베딩·DB 없이 대본 모델 + 메모리 저장소로 전 과정을 재현(테스트·데모 장애 대비)
    # live: OpenAI + Postgres(pgvector) + Deep Agents
    mode: str
    openai_api_key: str
    chat_model: str
    embedding_model: str
    embedding_dim: int
    database_url: str
    # 검색: baseline = 필터 없는 벡터 검색, filtered = 사용자·공고·버전 메타데이터 필터(Advanced RAG)
    retrieval_mode: str
    top_k: int
    min_score: float
    max_evidence_retries: int
    approval_ttl_days: int
    # 공개 체험 보호: 게스트 1명당 하루 Live 실행 수, 실행 1회 토큰 상한
    guest_daily_live_runs: int
    max_tokens_per_run: int
    # 슬랙 시연 채널(노션 9. 알림 정책). 시연 키가 맞는 승인 요청만 보낸다.
    slack_enabled: bool
    slack_webhook_url: str
    slack_timeout_sec: float
    demo_key: str
    langsmith_tracing: bool
    langsmith_project: str
    allowed_origins: tuple[str, ...]

    @property
    def live(self) -> bool:
        return self.mode == "live"


@lru_cache
def get_settings() -> Settings:
    mode = _env("SS_MODE", "offline").lower()
    if mode not in ("offline", "live"):
        raise ValueError("SS_MODE는 offline 또는 live여야 합니다.")
    s = Settings(
        mode=mode,
        openai_api_key=_env("OPENAI_API_KEY"),
        chat_model=_env("SS_CHAT_MODEL", "gpt-6-luna"),
        embedding_model=_env("SS_EMBEDDING_MODEL", "text-embedding-3-small"),
        embedding_dim=int(_env("SS_EMBEDDING_DIM", "1536")),
        database_url=_env("SS_DATABASE_URL"),
        retrieval_mode=_env("SS_RETRIEVAL_MODE", "filtered"),
        top_k=int(_env("SS_TOP_K", "4")),
        # 오프라인 해시 임베딩은 점수 분포가 낮아 기준을 따로 둔다(실측: 관련 0.28~0.36, 무관 0.14 이하)
        min_score=float(_env("SS_MIN_SCORE", "0.30" if mode == "live" else "0.20")),
        max_evidence_retries=int(_env("SS_MAX_EVIDENCE_RETRIES", "2")),
        approval_ttl_days=int(_env("SS_APPROVAL_TTL_DAYS", "7")),
        guest_daily_live_runs=int(_env("SS_GUEST_DAILY_LIVE_RUNS", "5")),
        max_tokens_per_run=int(_env("SS_MAX_TOKENS_PER_RUN", "120000")),
        slack_enabled=_bool("SLACK_ENABLED", False),
        slack_webhook_url=_env("SLACK_WEBHOOK_URL"),
        slack_timeout_sec=float(_env("SLACK_TIMEOUT_SEC", "3")),
        demo_key=_env("SS_DEMO_KEY"),
        langsmith_tracing=_bool("LANGSMITH_TRACING", False),
        langsmith_project=_env("LANGSMITH_PROJECT", "stable-signal"),
        allowed_origins=tuple(o for o in _env("SS_ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o),
    )
    if s.live and not (s.openai_api_key and s.database_url):
        raise ValueError("SS_MODE=live에는 OPENAI_API_KEY와 SS_DATABASE_URL이 필요합니다.")
    if s.retrieval_mode not in ("baseline", "filtered"):
        raise ValueError("SS_RETRIEVAL_MODE는 baseline 또는 filtered여야 합니다.")
    return s
