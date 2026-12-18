"""로그인 계정 (다라 12/18 '진짜 로그인', 형준 리뷰 반영).

- 게스트는 예제 사용자(U1~U4)만, 로그인 계정 세션은 자기 계정 id만 쓴다(Access 하나로).
- 계정 id는 요청 본문이 아니라 Supabase 토큰 확인 결과로만 정한다. 계정마다 세션은 하나다.
- 경력은 계정 세션만 저장·삭제하고, doc_id 규칙과 길이를 거른다.
- 로그인이 꺼져 있어도(SUPABASE_URL 없음) 게스트·예제 체험은 그대로다.
- LangSmith: 동의한 계정은 그대로, 동의 안 한 계정은 입력·출력을 가린 추적기를 붙인다.
"""
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app import auth, service as service_module
from app import store as st
from app.config import Settings
from app.main import create_app

DARA = "0b6f2c1e-1111-4a5b-9c3d-0000000000aa"
OTHER = "7d3e9a40-2222-4c6d-8e1f-0000000000bb"
TOKENS = {"dara-token": DARA, "other-token": OTHER}

RESUME = ("주문 테이블에서 최근 6개월 데이터를 SQL로 추출해 월별 매출을 정리했다.\n\n"
          "Looker Studio로 매출 대시보드를 만들어 주간 보고 시간을 절반으로 줄였다.")


@pytest.fixture
def login_settings(tmp_path):
    return Settings(database_url=f"sqlite:///{(tmp_path / 'login.db').as_posix()}", model="",
                    supabase_url="https://example.supabase.co", supabase_publishable_key="sb_publishable_test")


@pytest.fixture
def client(login_settings, monkeypatch):
    def fake_verify(settings, token, timeout=5.0):  # Supabase에 묻지 않고 토큰 → 계정 id
        if not auth.login_ready(settings):
            raise auth.LoginOff
        if token not in TOKENS:
            raise auth.BadToken
        return {"id": TOKENS[token], "email": "me@example.com"}

    monkeypatch.setattr(auth, "verify", fake_verify)
    with TestClient(create_app(login_settings)) as client:
        yield client


def login(client, token="dara-token") -> dict:
    res = client.post("/sessions/account", json={"access_token": token})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['session_id']}"}


def guest(client) -> dict:
    return {"Authorization": f"Bearer {client.post('/sessions').json()['session_id']}"}


def test_guest_cannot_use_account_id(client):
    """게스트가 user_id에 계정 uuid를 넣으면 403 (그 계정 경력으로 검색하던 구멍)."""
    me = guest(client)
    assert client.get("/state", params={"user_id": DARA}, headers=me).status_code == 403
    assert client.get("/outbox", params={"user_id": DARA}, headers=me).status_code == 403
    assert client.post("/events", json={"user_id": DARA, "event_id": "JOB-001-v2"}, headers=me).status_code == 403
    assert client.post("/applications", json={"user_id": DARA, "job_id": "JOB-001", "status": "작성 중"},
                       headers=me).status_code == 403
    assert client.get("/careers", headers=me).status_code == 403
    assert client.put("/careers/resume", json={"title": "t", "body": "b"}, headers=me).status_code == 403
    assert client.get("/state", params={"user_id": "U1"}, headers=me).status_code == 200  # 예제 사용자는 그대로


def test_account_session_is_fixed_and_uses_token_id(client):
    first, again = login(client), login(client)
    assert first == again  # 계정마다 세션 하나
    assert client.get("/account", headers=first).json() == {"user_id": DARA, "trace_consent": False}
    state = client.get("/state", params={"user_id": DARA}, headers=first)
    assert state.status_code == 200 and state.json()["applications"] == []  # 처음엔 지원 건이 없다
    # 다른 계정 id나 예제 사용자는 못 쓴다
    assert client.get("/state", params={"user_id": OTHER}, headers=first).status_code == 403
    assert client.get("/state", params={"user_id": "U1"}, headers=first).status_code == 403
    assert login(client, "other-token") != first


def test_bad_token_and_login_off(client, settings):
    assert client.post("/sessions/account", json={"access_token": "nope"}).status_code == 401
    off_settings = settings.model_copy(update={"supabase_url": "", "supabase_publishable_key": ""})  # .env에 값이 있어도 꺼진 상태로
    with TestClient(create_app(off_settings)) as off:
        assert off.get("/health").json() == {"ok": True, "login": False}
        assert off.post("/sessions/account", json={"access_token": "dara-token"}).status_code == 503
        me = guest(off)
        assert off.get("/state", params={"user_id": "U1"}, headers=me).status_code == 200  # 데모는 그대로


def test_careers_crud_and_limits(client):
    me, other = login(client), login(client, "other-token")
    assert client.put("/careers/resume", json={"title": "경력기술서", "body": RESUME}, headers=me).status_code == 200
    assert client.put("/careers/resume", json={"title": "경력기술서 v2", "body": RESUME}, headers=me).status_code == 200
    [doc] = client.get("/careers", headers=me).json()
    assert doc["title"] == "경력기술서 v2"
    assert client.get("/careers", headers=other).json() == []  # 다른 계정 경력은 안 보인다
    assert client.put("/careers/../x", json={"title": "t", "body": "b"}, headers=me).status_code in (404, 422)
    assert client.put("/careers/한글", json={"title": "t", "body": "b"}, headers=me).status_code == 422
    assert client.put("/careers/big", json={"title": "t", "body": "가" * 20_001}, headers=me).status_code == 422
    assert client.delete("/careers/resume", headers=other).status_code == 404
    assert client.delete("/careers/resume", headers=me).status_code == 200
    assert client.get("/careers", headers=me).json() == []


def test_account_runs_with_own_careers(client):
    me = login(client)
    client.put("/careers/resume", json={"title": "경력기술서", "body": RESUME}, headers=me)
    assert client.post("/applications/add", json={"job_id": "JOB-404"}, headers=me).status_code == 404
    assert client.post("/applications/add", json={"job_id": "JOB-001"}, headers=me).json() == {"ok": True, "added": True}
    assert client.post("/applications/add", json={"job_id": "JOB-001"}, headers=me).json()["added"] is False
    run = client.post("/events", json={"user_id": DARA, "event_id": "JOB-001-v2"}, headers=me).json()
    run = client.get(f"/runs/{run['id']}", headers=me).json()
    refs = {row["ref"] for found in (run["result"]["evidence"] or {}).values() for row in found}
    assert refs and all(ref.startswith(f"{DARA}/") for ref in refs)  # 자기 경력만 근거가 된다
    # 기록 지우기: 실행은 지우고 지원 건은 남긴다
    client.post("/reset", headers=me)
    state = client.get("/state", params={"user_id": DARA}, headers=me).json()
    assert state["runs"] == [] and state["applications"] == [{"job_id": "JOB-001", "status": "작성 중"}]


def test_consent_and_masked_tracer(client, monkeypatch):
    me = login(client)
    client.put("/careers/resume", json={"title": "경력기술서", "body": RESUME}, headers=me)
    client.post("/applications/add", json={"job_id": "JOB-001"}, headers=me)
    run_id = client.post("/events", json={"user_id": DARA, "event_id": "JOB-001-v2"}, headers=me).json()["id"]
    service = client.app.state.service

    assert service._masked_tracer(run_id) == []  # 추적이 꺼져 있으면 아무것도 붙이지 않는다
    monkeypatch.setattr(service_module, "tracing_on", lambda: True)
    monkeypatch.setenv("LANGSMITH_API_KEY", "test")
    [tracer] = service._masked_tracer(run_id)  # 동의 전: 가린 추적기
    assert tracer.client._hide_run_inputs({"career": RESUME}) == {}
    assert tracer.client._hide_run_outputs({"draft": "본문"}) == {}

    assert client.post("/account/consent", json={"trace": True}, headers=me).json() == {"trace_consent": True}
    assert service._masked_tracer(run_id) == []  # 동의하면 지금처럼 다 남긴다

    guest_run = client.post("/events", json={"user_id": "U1", "event_id": "JOB-003-v1"}, headers=guest(client)).json()["id"]
    assert service._masked_tracer(guest_run) == []  # 게스트·예제는 그대로
    assert client.post("/account/consent", json={"trace": False}, headers=guest(client)).status_code == 403


def test_old_sessions_table_gets_account_columns(tmp_path):
    """배포 DB처럼 예전 sessions 표가 있으면 칸만 더하고 기존 줄은 그대로 둔다."""
    path = tmp_path / "old.db"
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE sessions (id VARCHAR(36) PRIMARY KEY, runs_used INTEGER NOT NULL, created_at VARCHAR(40) NOT NULL)")
        db.execute("INSERT INTO sessions VALUES ('old-guest', 3, '2026-12-17')")
    store = st.Store(f"sqlite:///{path.as_posix()}")
    assert store.session("old-guest") == {"id": "old-guest", "runs_used": 3, "created_at": "2026-12-17",
                                          "account_id": None, "trace_consent": None}
    assert store.account_session(DARA) == store.account_session(DARA)


def test_verify_asks_supabase_with_both_headers(login_settings, monkeypatch):
    seen = {}

    class Res:
        status_code = 200

        @staticmethod
        def json():
            return {"id": DARA, "email": "me@example.com"}

    def fake_get(url, headers, timeout):
        seen.update(url=url, headers=headers)
        return Res()

    monkeypatch.setattr(auth.httpx, "get", fake_get)
    assert auth.verify(login_settings, "token-abc") == {"id": DARA, "email": "me@example.com"}
    assert seen["url"] == "https://example.supabase.co/auth/v1/user"
    assert seen["headers"] == {"apikey": "sb_publishable_test", "Authorization": "Bearer token-abc"}

    Res.status_code = 401
    with pytest.raises(auth.BadToken):
        auth.verify(login_settings, "expired")
