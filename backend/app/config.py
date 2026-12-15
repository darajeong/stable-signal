"""환경변수 설정. 값의 예시는 backend/.env.example에 있다."""
from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings

# 모델 키와 LANGSMITH_* 값은 라이브러리가 os.environ에서 직접 읽으므로 먼저 올려 둔다.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


class Settings(BaseSettings):
    database_url: str = "sqlite:///local.db"
    model: str = ""  # "제공사:모델" 형식. 비어 있으면 모델 없이 임시 초안을 만든다.
    run_limit: int = 30  # 게스트 세션 하나가 실행할 수 있는 횟수
    approval_ttl_hours: int = 72
    allowed_origins: str = "http://localhost:3000"
