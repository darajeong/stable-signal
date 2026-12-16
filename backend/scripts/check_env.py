"""백엔드 환경 점검. 키 값은 출력하지 않고 있음/없음만 보여 준다. 외부 API는 부르지 않는다."""
import importlib
import os
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
PACKAGES = ["fastapi", "uvicorn", "langchain", "langchain_openai", "langgraph", "deepagents", "langsmith", "sqlalchemy", "psycopg", "dotenv"]
failed = False


def line(ok: bool, name: str, note: str = "") -> None:
    global failed
    failed |= not ok
    print(f"{'OK  ' if ok else 'FAIL'}  {name}{'  - ' + note if note else ''}")


line(sys.version_info[:2] == (3, 12), "Python 3.12", sys.version.split()[0])
for package in PACKAGES:
    try:
        importlib.import_module(package)
        line(True, f"패키지 {package}")
    except Exception as error:  # noqa: BLE001 - 어떤 이유든 설치 문제로 보여 준다
        line(False, f"패키지 {package}", f"{type(error).__name__}: setup.ps1을 다시 실행하세요")

env_file = BACKEND / ".env"
line(env_file.exists(), ".env 파일", "" if env_file.exists() else "setup.ps1이 .env.example을 복사해 만든다")
from dotenv import dotenv_values  # noqa: E402

values = {**(dotenv_values(env_file) if env_file.exists() else {}), **os.environ}
model = values.get("MODEL") or ""
light = (values.get("MODEL_LIGHT") or "") if model else ""  # MODEL이 없으면 작업자 모델도 쓰지 않는다
models = (model, light)
tracing = (values.get("LANGSMITH_TRACING") or "").lower() == "true"
search = (values.get("SEARCH_METHOD") or "keyword").lower()
# (이름, 지금 꼭 필요한가, 설명)
NAMES = [
    ("MODEL", False, "상위 모델(조정·최종 작성). 비우면 모델 없이 임시 초안"),
    ("MODEL_LIGHT", False, "작업자 모델(공고 분석·경력 대조). 비우면 MODEL 하나로 모든 역할"),
    ("RUN_TOKEN_LIMIT", False, "실행 하나의 토큰 상한. 비우면 200000"),
    ("OPENAI_API_KEY", any(m.startswith("openai:") for m in models) or search == "vector",
     "MODEL·MODEL_LIGHT가 openai:로 시작하거나 SEARCH_METHOD=vector면 필요"),
    ("ANTHROPIC_API_KEY", any(m.startswith("anthropic:") for m in models), "MODEL·MODEL_LIGHT가 anthropic:으로 시작하면 필요"),
    ("SEARCH_METHOD", False, "keyword(기본) 또는 vector(OpenAI 임베딩)"),
    ("LANGSMITH_TRACING", False, "true면 LangSmith에 기록"),
    ("LANGSMITH_API_KEY", tracing, "LANGSMITH_TRACING=true면 필요"),
    ("LANGSMITH_PROJECT", False, "예: stable-signal"),
    ("DATABASE_URL", False, "비우면 backend/local.db(SQLite)"),
]
for name, required, note in NAMES:
    present = bool(values.get(name))
    line(present or not required, name, ("있음" if present else "없음") + ("" if present or required else " (선택)") + f" - {note}")

print(f"CHECK-ENV: {'FAIL' if failed else 'PASS'}")
sys.exit(1 if failed else 0)
