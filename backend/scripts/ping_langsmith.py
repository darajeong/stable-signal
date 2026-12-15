"""LangSmith 연결 확인: 기록 1건을 보내고 프로젝트에 생겼는지 본다. 키는 출력하지 않는다.

실행: cd backend; .venv\\Scripts\\python scripts\\ping_langsmith.py
"""
import os
import sys
import time
import warnings
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
os.environ.setdefault("LANGSMITH_TRACING", "true")

from langsmith import Client, traceable  # noqa: E402

if not os.environ.get("LANGSMITH_API_KEY"):
    sys.exit("LANGSMITH_API_KEY가 backend/.env에 없습니다.")
project = os.environ.get("LANGSMITH_PROJECT", "default")
client = Client()


@traceable(name="stable-signal 연결 확인", run_type="chain", client=client, project_name=project)
def ping(message: str) -> dict:
    return {"ok": True, "message": message}


ping("LangSmith 첫 기록")
client.flush()
warnings.filterwarnings("ignore", message=".*list_runs.*")  # 확인용 조회라 새 API로 바꾸지 않는다
found = False
for _ in range(10):  # 기록이 화면에 뜨기까지 몇 초 걸린다. 최대 30초 기다린다.
    time.sleep(3)
    if any(run.name == "stable-signal 연결 확인" for run in client.list_runs(project_name=project, limit=10)):
        found = True
        break
if found:
    print(f"LANGSMITH: PASS  (프로젝트 '{project}'에 기록이 생겼어요)")
else:
    print(f"LANGSMITH: 기록을 아직 못 찾았어요. 몇 초 뒤 smith.langchain.com → Projects → {project}에서 확인하세요.")
