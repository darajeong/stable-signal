"""실행 하나 읽기(/runs/{id})와 모의 발송함 읽기(/outbox). 다른 게스트의 것은 보이지 않아야 한다."""
from fastapi.testclient import TestClient

from app.main import create_app


def test_run_and_outbox(settings):
    with TestClient(create_app(settings)) as client:
        mine = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        other = {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}
        run_id = client.post("/events", json={"user_id": "U1", "event_id": "JOB-003-v1"}, headers=mine).json()["id"]

        run = client.get(f"/runs/{run_id}", headers=mine).json()
        assert run["status"] == "승인 대기"
        assert run["result"]["decision"]["reason_code"] == "NEW_RELEVANT_POSTING"
        assert "session_id" not in run
        assert client.get(f"/runs/{run_id}", headers=other).status_code == 404

        assert client.get("/outbox", params={"user_id": "U1"}, headers=mine).json() == []
        client.post(f"/runs/{run_id}/decision", json={"approved": True}, headers=mine)
        assert len(client.get("/outbox", params={"user_id": "U1"}, headers=mine).json()) == 1
        assert client.get("/outbox", params={"user_id": "U1"}, headers=other).json() == []
