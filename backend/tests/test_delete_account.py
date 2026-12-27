"""계정 전체 삭제 (튜터 피드백 12/24).

- 지운 뒤 DB 전체를 뒤져 계정 id·세션 id·실행 id·적은 글이 한 곳에도 없는지 본다(표를 하나씩 세지 않는다).
- 다른 계정과 게스트의 자료는 그대로다. 모든 기기에서 로그아웃된다.
- 지우는 순간 돌고 있던 실행이나 처리 중이던 요청이 뒤늦게 저장한 것도 남지 않는다.
- 새 표가 생기면 어떻게 지울지 app/erase.py에 적기 전까지 실패한다.
"""
import os
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect, text

from app import auth, erase
from app import store as st
from app.config import Settings
from app.main import create_app
from tests.test_login import DARA, OTHER, client, guest, login, login_settings  # noqa: F401 - 고정 재료
from tests.test_reminders import FakeGoogle

SECRET = "비밀스러운-문장"


def dump(engine, schema=None) -> str:
    """DB의 모든 표(체크포인트 포함)를 글자로. 여기에 없으면 정말 없는 것이다."""
    found = []
    with engine.connect() as db:
        for name in inspect(db).get_table_names(schema=schema):
            for row in db.execute(text(f'SELECT * FROM "{schema}"."{name}"' if schema else f'SELECT * FROM "{name}"')):
                found += [name] + [bytes(v).decode("utf-8", "ignore") if isinstance(v, bytes | memoryview) else str(v) for v in row]
    return "\n".join(found)


def fill(client, head, user_id) -> list[str]:  # noqa: F811
    """한 계정의 자료를 표마다 하나씩 만든다. 지운 뒤 없어야 하는 글자를 돌려준다."""
    service = client.app.state.service
    session = service.store.open_session(head["Authorization"].removeprefix("Bearer "))
    assert client.put("/careers/resume", json={"title": "경력", "body": f"{SECRET} SQL로 매출 데이터를 분석했다. {user_id}"}, headers=head).status_code == 200
    assert client.post("/applications/add", json={"job_id": "JOB-001"}, headers=head).status_code == 200
    assert client.post("/memories", json={"user_id": user_id, "text": f"{SECRET} {user_id}"}, headers=head).status_code == 200
    run = client.post("/events", json={"user_id": user_id, "event_id": "JOB-001-v1"}, headers=head).json()
    assert client.get(f"/runs/{run['id']}", headers=head).json()["status"] != "처리 중"
    service.log.save_approval(run["id"], "지문")
    with service.store.engine.begin() as db:
        db.execute(st.insert(st.outbox).values(run_id=run["id"], session_id=session, user_id=user_id, recipient="나", subject=SECRET, body=SECRET, created_at=st.now()))
        db.execute(st.insert(st.meta.tables["google_links"]).values(owner=user_id, email="me@example.com", token="x", scopes="", created_at=st.now()))
        db.execute(st.insert(st.meta.tables["mail_notes"]).values(owner=user_id, mail_id="m1", source="사람인", received_at=st.now(), items=[{"title": SECRET}]))
        db.execute(st.insert(st.meta.tables["mail_checks"]).values(owner=user_id, checked_at=st.now()))
        db.execute(st.insert(st.meta.tables["mail_readers"]).values(owner=user_id, version=1))
        db.execute(st.insert(st.meta.tables["pick_profiles"]).values(owner=user_id, box=SECRET, agreed_at=st.now(), saved_at=st.now()))
        db.execute(st.insert(st.meta.tables["mail_picks"]).values(id=f"p-{user_id[:8]}", owner=user_id, mail_id="m1", source="사람인", received_at=st.now(), created_at=st.now(), total=1, decision="고름", result={"why": SECRET}))
        db.execute(st.insert(st.meta.tables["apply_readers"]).values(owner=user_id, agreed_at=st.now(), until={}))
        db.execute(st.insert(st.meta.tables["apply_mails"]).values(id=f"a-{user_id[:8]}", owner=user_id, mail_id="m1", received_at=st.now(), box=SECRET))
        db.execute(st.insert(st.meta.tables["slack_links"]).values(owner=user_id, box=SECRET, created_at=st.now()))
        db.execute(st.insert(st.meta.tables["naver_links"]).values(owner=user_id, name="sample_user", box=SECRET, created_at=st.now()))
        db.execute(st.insert(st.meta.tables["notion_links"]).values(owner=user_id, box=SECRET, name="내 노션", created_at=st.now()))
        db.execute(st.insert(st.meta.tables["career_opt_outs"]).values(owner=user_id, at=st.now()))
        db.execute(st.insert(st.meta.tables["career_boxes"]).values(owner=user_id, box=SECRET, rev=1, agreed_at=st.now(), saved_at=st.now()))
        db.execute(st.insert(st.meta.tables["slack_alerts"]).values(owner=user_id, agreed_at=st.now()))
        db.execute(st.insert(st.meta.tables["alert_watches"]).values(id=f"me:{user_id}:browser", body={"past": SECRET}, updated_at=st.now()))
        db.execute(st.insert(st.meta.tables["alerts"]).values(id=f"a-{user_id[:8]}", person=f"me:{user_id}", kind="deadline", text=SECRET, detail={}, status="보냄", created_at=st.now()))
        db.execute(st.insert(st.meta.tables["reminders"]).values(id=f"r-{user_id[:8]}", owner=user_id, title=SECRET, at="2099-01-01T00:00:00+00:00", channels=["gmail"], results={}, status="대기", created_at=st.now()))
    return [user_id, session, run["id"]]


def test_every_table_has_a_delete_rule():
    rules = [erase.BY_RUN, erase.BY_SESSION, erase.BY_ACCOUNT, erase.BY_MARK, erase.NOT_BY_ACCOUNT]
    assert sorted(name for rule in rules for name in rule) == sorted(st.meta.tables), "새 표를 어떻게 지울지 app/erase.py에 적어 주세요."
    for rule in rules[:4]:
        assert all(column in st.meta.tables[name].c for name, column in rule.items())


def test_delete_leaves_nothing_and_touches_no_one_else(client):  # noqa: F811
    phone, laptop, other, visitor = login(client), login(client), login(client, "other-token"), guest(client)
    mine, theirs = fill(client, phone, DARA), fill(client, other, OTHER)
    engine = client.app.state.service.store.engine
    before = dump(engine)
    tables = {line for line in before.splitlines() if line in st.meta.tables or line.startswith("checkpoint") or line == "writes"}
    assert tables >= {*erase.BY_RUN, *erase.BY_SESSION, *erase.BY_ACCOUNT, *erase.BY_MARK, "checkpoints"}  # 표마다 지울 것이 실제로 있었다
    assert all(word in before for word in mine)

    assert client.delete("/account", headers=phone).json() == {"ok": True, "left": ["login"]}  # SQLite에는 Supabase 로그인 표가 없다

    after = dump(engine)
    assert [word for word in mine if word in after] == []
    assert all(word in after for word in theirs) and SECRET in after  # 다른 계정은 그대로
    assert client.get("/account", headers=phone).status_code == client.get("/account", headers=laptop).status_code == 401
    assert client.get("/careers", headers=other).json()[0]["doc_id"] == "resume"
    assert client.get("/state", params={"user_id": "U1"}, headers=visitor).status_code == 200
    again = login(client)  # 다시 로그인하면 빈 새 계정이다
    assert client.get("/careers", headers=again).json() == []
    state = client.get("/state", params={"user_id": DARA}, headers=again).json()
    assert (state["applications"], state["runs"], state["memories"], state["runs_used"]) == ([], [], [], 0)


def test_guest_cannot_delete(client):  # noqa: F811
    visitor = guest(client)
    assert client.delete("/account", headers=visitor).status_code == 403
    assert client.get("/state", params={"user_id": "U1"}, headers=visitor).json()["applications"]


def test_google_connection_is_revoked(tmp_path, monkeypatch):
    monkeypatch.setattr(auth, "verify", lambda settings, token, timeout=5.0: {"id": DARA, "email": ""})
    settings = Settings(database_url=f"sqlite:///{(tmp_path / 'g.db').as_posix()}", model="", google_client_id="id", google_client_secret="secret")
    with TestClient(create_app(settings)) as client:  # noqa: F811
        google = FakeGoogle()
        client.app.state.service.google.http = httpx.Client(transport=httpx.MockTransport(google))
        me = login(client)
        assert client.post("/google/connect", json={"code": "code", "redirect_uri": "http://localhost:3000/settings/google"}, headers=me).status_code == 200
        client.delete("/account", headers=me)
        assert [call[2] for call in google.paths("revoke")] == ["token=refresh-secret"]


@pytest.mark.parametrize("wipe", ["account", "reset"])
def test_run_in_progress_leaves_nothing(client, wipe):  # noqa: F811
    """실행이 도는 도중에 지우면, 그 실행이 마저 쌓은 진행 기록과 체크포인트도 남지 않는다."""
    me, service, seen = login(client), client.app.state.service, []
    client.put("/careers/resume", json={"title": "경력", "body": "SQL로 매출 데이터를 분석했다."}, headers=me)
    client.post("/applications/add", json={"job_id": "JOB-001"}, headers=me)
    real = service.graph.stream

    def stream(*args, **kwargs):
        for step, update in enumerate(real(*args, **kwargs)):
            if step == 1:
                seen.extend(row["id"] for row in service.store._all(st.select(st.runs.c.id)))
                res = client.delete("/account", headers=me) if wipe == "account" else client.post("/reset", headers=me)
                assert res.status_code == 200
            yield update

    service.graph.stream = stream
    assert client.post("/events", json={"user_id": DARA, "event_id": "JOB-001-v1"}, headers=me).status_code == 202
    left = dump(service.store.engine)
    assert len(seen) == 1 and seen[0] not in left
    assert (DARA in left) == (wipe == "reset")  # 초기화는 계정과 경력을 남긴다


def test_request_in_progress_leaves_nothing(client, monkeypatch):  # noqa: F811
    """부탁을 저장하는 요청이 처리되는 사이에 다른 기기에서 계정을 지웠다."""
    phone, laptop, store = login(client), login(client), client.app.state.service.store
    real = store.remember

    def late(*args):
        assert client.delete("/account", headers=laptop).status_code == 200
        real(*args)

    monkeypatch.setattr(store, "remember", late)
    client.post("/memories", json={"user_id": DARA, "text": SECRET}, headers=phone)
    assert SECRET not in dump(store.engine) and DARA not in dump(store.engine)


def test_failure_keeps_the_account_and_can_be_retried(client_quiet, monkeypatch):
    client, service = client_quiet, client_quiet.app.state.service  # noqa: F811
    me = login(client)
    fill(client, me, DARA)

    def broken(*_):
        raise RuntimeError("DB가 잠시 끊김")

    with monkeypatch.context() as patch:
        patch.setattr(erase, "rows", broken)
        assert client.delete("/account", headers=me).status_code == 500
    assert client.get("/careers", headers=me).json()  # 지우지 못했다고 답했으면 자료도 로그인도 그대로다
    assert service.gone == {}
    assert client.delete("/account", headers=me).status_code == 200
    assert DARA not in dump(service.store.engine)


@pytest.fixture
def client_quiet(login_settings, monkeypatch):  # noqa: F811
    """서버 오류를 예외로 던지지 않고 500으로 받는 클라이언트"""
    monkeypatch.setattr(auth, "verify", lambda settings, token, timeout=5.0: {"id": DARA, "email": ""})
    with TestClient(create_app(login_settings), raise_server_exceptions=False) as client:  # noqa: F811
        yield client


class FakeSmith:
    """LangSmith 대신. 태그가 맞는 기록만 찾아 주고 지워 달라는 요청을 적어 둔다."""
    def __init__(self, found=("t1", "t2"), error=None):
        self.found, self.error, self.deleted, self.asked = found, error, [], []

    def __call__(self, **_):
        return self

    def read_project(self, project_name):
        if self.error:
            raise self.error
        return SimpleNamespace(id="project")

    def list_runs(self, **query):
        self.asked.append(query)
        return iter([SimpleNamespace(trace_id=trace) for trace in self.found])

    def request_with_retries(self, method, path, request_kwargs):
        self.deleted.append((method, path, request_kwargs["json"]))


@pytest.mark.parametrize(("smith", "left", "deleted"), [
    (FakeSmith(), ["login"], [["t1", "t2"]]),
    (FakeSmith(found=()), ["login"], []),
    (FakeSmith(found=[f"{n:04}" for n in range(1500)]), ["login"], [[f"{n:04}" for n in range(1000)], [f"{n:04}" for n in range(1000, 1500)]]),
    (FakeSmith(error=erase.LangSmithNotFoundError("없음")), ["login"], []),
    (FakeSmith(error=RuntimeError("권한 없음")), ["login", "traces"], []),
])
def test_langsmith_traces(client, monkeypatch, smith, left, deleted):  # noqa: F811
    monkeypatch.setattr(erase, "get_env_var", lambda name: "key")
    monkeypatch.setattr(erase, "Client", smith)
    assert client.delete("/account", headers=login(client)).json()["left"] == left
    assert smith.deleted == [("POST", "/runs/delete", {"session_id": "project", "trace_ids": ids}) for ids in deleted]
    assert all(query["filter"] == f'has(tags, "{DARA}")' and query["is_root"] for query in smith.asked)


URL = os.environ.get("DATABASE_URL", "")


@pytest.mark.skipif(not (st.is_postgres(URL) and os.environ.get("POSTGRES_TESTS") == "1"), reason="DATABASE_URL이 Postgres이고 POSTGRES_TESTS=1일 때만 확인한다")
@pytest.mark.parametrize("has_login", [True, False])
def test_postgres_deletes_the_login_account_too(monkeypatch, has_login):
    """배포와 같은 Postgres에서 Supabase 로그인 계정까지 지운다. 그 표가 없거나 못 지워도 우리 자료는 지워진다."""
    monkeypatch.setattr(auth, "verify", lambda settings, token, timeout=5.0: {"id": DARA if token == "dara-token" else OTHER, "email": ""})
    schema = f"erase_{'a' if has_login else 'b'}"
    settings = Settings(database_url=URL, database_schema=schema, model="", supabase_url="https://example.supabase.co", supabase_publishable_key="k")
    with TestClient(create_app(settings)) as client:  # noqa: F811
        engine = client.app.state.service.store.engine
        with engine.begin() as db:
            if db.execute(text("SELECT to_regnamespace('auth')")).scalar():
                pytest.skip("진짜 Supabase DB에서는 하지 않는다")
        try:
            if has_login:
                with engine.begin() as db:
                    db.execute(text("CREATE SCHEMA auth"))
                    db.execute(text("CREATE TABLE auth.users (id uuid PRIMARY KEY, email text)"))
                    db.execute(text("CREATE TABLE auth.identities (user_id uuid REFERENCES auth.users ON DELETE CASCADE)"))
                    for user in (DARA, OTHER):
                        db.execute(text("INSERT INTO auth.users VALUES (CAST(:id AS uuid), 'me')"), {"id": user})
                        db.execute(text("INSERT INTO auth.identities VALUES (CAST(:id AS uuid))"), {"id": user})
            me, other = login(client), login(client, "other-token")
            mine, theirs = fill(client, me, DARA), fill(client, other, OTHER)
            assert all(word in dump(engine, schema) for word in mine)
            assert client.delete("/account", headers=me).json()["left"] == ([] if has_login else ["login"])
            after = dump(engine, schema)
            assert [word for word in mine if word in after] == [] and all(word in after for word in theirs)
            if has_login:
                with engine.connect() as db:
                    assert [str(x) for x in db.execute(text("SELECT id FROM auth.users")).scalars()] == [OTHER]
                    assert [str(x) for x in db.execute(text("SELECT user_id FROM auth.identities")).scalars()] == [OTHER]
        finally:
            with engine.begin() as db:
                db.execute(text("DROP SCHEMA IF EXISTS auth CASCADE" if has_login else "SELECT 1"))
                db.execute(text(f"DROP SCHEMA {schema} CASCADE"))
