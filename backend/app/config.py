"""환경변수 설정. 값의 예시는 backend/.env.example에 있다."""
from pathlib import Path

from dotenv import load_dotenv
from pydantic import Field, field_validator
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
    # 결과물 검사(steps/draft_check.py): Deep Agents가 쓴 글을 문장마다 출처 문단과 대조하고, 문제가 있으면 writer 모델이 고친다(최대 2번).
    # 모델이 있을 때만 켜진다. 실행 하나에 모델 호출 2~6번이 늘어난다. 끄려면 DRAFT_CHECK=0
    draft_check: bool = True
    # 역할별 추론 강도(OpenAI 추론 모델만). 예: "coordinator=low,posting-analyst=low,career-matcher=low,writer=medium"
    # 비우면 모델 기본값(권장). 12/19 측정에서 writer=high는 비용 +14%, 시간 +29%에 결과는 같았다. 결과: data/eval/agent_quality.md
    model_effort: str = ""
    # AI 재확인(steps/verify.py): 규칙을 통과한 근거를 작업자 모델(없으면 MODEL)에게 한 번 더 묻는다. 모델이 있어야 켜진다.
    evidence_judge: bool = False
    evidence_fallback: bool = False  # 규칙이 근거를 못 찾은 요건을 AI가 전체 경력에서 한 번 더 찾는다(5차, 기본 꺼짐)
    run_token_limit: int = 200_000  # 실행 하나가 쓸 수 있는 토큰(재시도 포함). 0이면 상한 없음.
    run_limit: int = 30  # 게스트 세션 하나가 실행할 수 있는 횟수
    # 나와의 적합도·AI 매니저(app/career_rag.py)를 하루에 쓸 수 있는 횟수. 세션 하나, 그리고 서버 전체(비용 보호).
    rag_limit: int = 150
    rag_limit_total: int = 2000
    approval_ttl_hours: int = 72
    allowed_origins: str = "http://localhost:3000"
    # 슬랙 시연 채널 알림(노션 9. 알림 정책, app/notify.py). 평소에는 false, 발표 때만 켠다.
    slack_enabled: bool = False
    slack_webhook_url: str = ""
    slack_timeout_sec: float = 3.0
    # 팀 시연 키. 승인 요청의 X-Demo-Key가 이 값과 같을 때만 슬랙을 보낸다. 비어 있으면 아무에게도 보내지 않는다.
    demo_key: str = ""
    # 구글 연결(app/google_link.py): 본인에게 메일 보내기, 본인 캘린더에 일정 넣기. 둘 다 있어야 켜진다.
    google_client_id: str = ""
    google_client_secret: str = ""
    # 채용 사이트 알림 메일 읽기(app/alert_mails.py). Google Cloud 동의 화면에 gmail.readonly를 넣은 뒤에만 켠다. 켜도 사람마다 따로 허락해야 읽는다.
    google_mail_read: bool = False
    # 슬랙 단추가 여는 우리 사이트 주소(app/mail_pick.py)
    site_url: str = "https://stable-signal.vercel.app"
    # 설정 화면에서 더 고를 수 있게 할 모델("제공사:모델", 쉼표로 여러 개). MODEL과 MODEL_LIGHT는 늘 들어간다(app/models.py).
    model_choices: str = ""
    # 금융감독원 OpenDART(app/dart.py): 기업 분석 화면의 재무 숫자와 공시. 비우면 화면이 저장해 둔 자료를 보여 준다.
    opendart_api_key: str = ""
    # 로그인(Supabase Auth). 둘 다 있어야 로그인이 켜진다. 비어 있으면 게스트·예제 체험만 된다.
    # publishable 키는 브라우저용 공개 키라 비밀값은 아니지만 .env와 서버 환경변수에만 둔다. secret 키는 쓰지 않는다.
    supabase_url: str = ""
    supabase_publishable_key: str = ""
    # 로그인 열쇠 하나가 통하는 시간. 지나면 화면이 Supabase 로그인을 다시 확인하고 새 열쇠를 받는다.
    login_ttl_hours: int = Field(default=24, ge=1)

    @field_validator("slack_webhook_url", "demo_key", "supabase_url", "supabase_publishable_key", "google_client_id", "google_client_secret", "site_url", "opendart_api_key")
    @classmethod
    def _strip(cls, value: str) -> str:
        # 대시보드에 붙여넣을 때 끝에 줄바꿈·공백이 딸려 오면 주소가 깨지고 키가 안 맞는다(12/17 실제로 겪음).
        return value.strip()
