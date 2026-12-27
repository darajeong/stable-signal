import json
import os

os.environ["LANGSMITH_TRACING"] = "false"  # 테스트는 바깥으로 기록을 보내지 않는다
os.environ["LANGSMITH_API_KEY"] = ""  # .env에 키가 있어도 계정 삭제 테스트가 실제 LangSmith에 연결하지 않는다
os.environ["MODEL"] = ""
os.environ["MODEL_LIGHT"] = ""  # 테스트는 실제 모델을 부르지 않는다
os.environ["SEARCH_METHOD"] = "keyword"  # 테스트는 OpenAI 임베딩을 부르지 않는다
os.environ["RAG_EMBEDDINGS"] = "0"  # 내 자료 RAG도 키워드로만 찾는다
os.environ["DRAFT_CHECK"] = "0"  # 결과물 검사는 모델을 더 부르므로 정해진 답을 내는 가짜 모델과 맞지 않는다(test_draft_check.py에서 켠다)
os.environ["MODEL_EFFORT"] = ""

import pytest

from app import data
from app.config import Settings
from app.service import Service
from app.steps.extract import read_facts

EVAL = data.DATA / "eval"


def load_cases() -> list[dict]:
    return [json.loads(line) for line in (EVAL / "action_cases.jsonl").read_text(encoding="utf-8").splitlines()]


def load_scenarios() -> list[dict]:
    return json.loads((EVAL / "scenarios.json").read_text(encoding="utf-8"))


@pytest.fixture
def settings(tmp_path):
    return Settings(database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}", model="")


@pytest.fixture
def service(settings):
    service = Service(settings)
    yield service
    service.close()


def prepare(service: Service, user_id: str, job_id: str, status: str, versions: list[int]) -> str:
    """지원 상태와 이미 처리한 버전을 맞춘 새 게스트 세션"""
    session = service.store.create_session()
    service.store.set_application_status(session, user_id, job_id, status)
    for version in versions:
        row = {"session_id": session, "user_id": user_id, "job_id": job_id, "version": version, "application_status": status}
        text = data.posting(job_id, version)
        service.store.claim_seen(row, data.content_hash(text))
        service.store.save_seen(row, read_facts(text), material=True)
    return session


def play(service: Service, session: str, user_id: str, event_id: str) -> dict:
    return service.execute(service.start(session, user_id, event_id)["id"])
