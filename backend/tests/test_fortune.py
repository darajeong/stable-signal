import json
from unittest.mock import Mock

from fastapi.testclient import TestClient

from app.config import Settings
from app.fortune import Reading
from app.main import create_app


def test_fortune(tmp_path):
    settings = Settings(database_url=f"sqlite:///{tmp_path}/test.db", model="", model_light="", run_limit=1)
    model = Mock()
    invoke = model.with_structured_output.return_value.invoke
    invoke.return_value = Reading(summary="주제", career="직무", interview="질문", caution="주의", mission="연습")
    body = dict(birth_date="2000-01-07", card="별자리", keyword="관찰", role="기획", goal="분석", skills=["SQL"])
    with TestClient(create_app(settings, model)) as client:
        assert client.post("/fortune", json=body).status_code == 401
        session = client.post("/sessions").json()["session_id"]
        client.headers["Authorization"] = f"Bearer {session}"
        assert client.post("/fortune", json={**body, "birth_date": "2000-02-31"}).status_code == 422
        result = client.post("/fortune", json=body).json()
        assert result["ai"] and result["mission"] == "연습"
        assert result["pillars"]["시주"] is None
        assert result["pillars"]["일주"] == "甲子"
        payload = invoke.call_args.args[0][1][1]
        assert "2000-01-07" not in payload
        assert json.loads(payload)["skills"] == ["SQL"]
        assert client.post("/fortune", json=body).status_code == 429
        invoke.assert_called_once()


def test_no_model(tmp_path):
    settings = Settings(database_url=f"sqlite:///{tmp_path}/test.db", model="", model_light="")
    with TestClient(create_app(settings)) as client:
        session = client.post("/sessions").json()["session_id"]
        client.headers["Authorization"] = f"Bearer {session}"
        body = dict(birth_date="1998-04-03", birth_time="13:30", card="등불", keyword="준비",
                    role="학생", goal="개발자", skills=[])
        result = client.post("/fortune", json=body).json()
        assert not result["ai"] and result["pillars"]["시주"]
        assert "개발자" in result["career"]
