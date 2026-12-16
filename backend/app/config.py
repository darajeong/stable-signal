"""환경변수 설정. 값의 예시는 backend/.env.example에 있다."""
from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings

# 모델 키와 LANGSMITH_* 값은 라이브러리가 os.environ에서 직접 읽으므로 먼저 올려 둔다.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


class Settings(BaseSettings):
    database_url: str = "sqlite:///local.db"
    # Postgres일 때만 쓴다. public 스키마 대신 이 스키마에 표를 만든다(수업 규칙: public에 실습 표를 만들지 않는다).
    database_schema: str = "stable_signal"
    model: str = ""  # "제공사:모델" 형식. 비어 있으면 모델 없이 임시 초안을 만든다.
    # 상위 모델(MODEL)은 조정과 최종 작성, 작업자 모델(MODEL_LIGHT)은 공고 분석과 경력 대조를 맡는다.
    # 비우거나 MODEL과 같으면 MODEL 하나로 모든 역할을 한다.
    model_light: str = ""
    run_token_limit: int = 200_000  # 실행 하나가 쓸 수 있는 토큰(재시도 포함). 0이면 상한 없음.
    run_limit: int = 30  # 게스트 세션 하나가 실행할 수 있는 횟수
    approval_ttl_hours: int = 72
    allowed_origins: str = "http://localhost:3000"
