"""내 노션 자료(R1)는 로컬에서 켰을 때만 열리고, 꺼져 있으면 모든 주소가 404다."""
import pytest
from fastapi.testclient import TestClient

from app import private_notes
from app.main import create_app

RESUME = """---
title: 경력기술서 (테스트)
kind: resume
edited: 2026-12-16
---
# 경력기술서 (테스트)

## 기술

- SQL

## 경력

광고 성과 데이터를 SQL로 추출해 주간 리포트를 만들었다. 매체별 예산 배분을 제안했다.
"""

COPY = RESUME.replace("경력기술서 (테스트)", "경력기술서 (다른 회사)")

INTERVIEW = """---
title: 테스트회사
kind: interview
company: 테스트회사
interview_1: 2026-12-01
---
# 테스트회사

## 잘한 점 · 아쉬운 점

- 아쉬운 점: 지원 동기를 수동적으로 말했다.
"""


@pytest.fixture
def notes(tmp_path, monkeypatch):
    for kind, name, text in [("resume", "a", RESUME), ("resume", "b", COPY), ("interview", "c", INTERVIEW)]:
        (tmp_path / kind).mkdir(exist_ok=True)
        (tmp_path / kind / f"{name}.md").write_text(text, encoding="utf-8")
    (tmp_path / "project").mkdir()
    monkeypatch.setenv("PRIVATE_NOTES_DIR", str(tmp_path))
    monkeypatch.setenv("PRIVATE_NOTES", "true")
    return tmp_path


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings), client=("127.0.0.1", 53000)) as client:
        session = client.post("/sessions").json()["session_id"]
        client.headers["Authorization"] = f"Bearer {session}"
        yield client


def test_off_by_default(client, notes, monkeypatch):
    monkeypatch.delenv("PRIVATE_NOTES")
    assert client.get("/private/notes").status_code == 404
    assert client.get("/private/notes/resume-a").status_code == 404
    assert client.post("/private/ask", json={"question": "SQL"}).status_code == 404


def test_off_without_folder(client, tmp_path, monkeypatch):
    monkeypatch.setenv("PRIVATE_NOTES", "true")
    monkeypatch.setenv("PRIVATE_NOTES_DIR", str(tmp_path / "없음"))
    assert client.get("/private/notes").status_code == 404


def test_needs_session(settings, notes):
    with TestClient(create_app(settings)) as anonymous:
        assert anonymous.get("/private/notes").status_code == 401


def test_local_library_rejects_non_loopback_session(settings, notes):
    with TestClient(create_app(settings), client=("192.0.2.10", 53000)) as remote:
        session = remote.post("/sessions").json()["session_id"]
        remote.headers["Authorization"] = f"Bearer {session}"
        assert remote.get("/private/notes").status_code == 404


def test_list_and_read(client, notes):
    docs = client.get("/private/notes").json()["documents"]
    assert {doc["id"] for doc in docs} == {"resume-a", "resume-b", "interview-c"}
    assert next(doc for doc in docs if doc["id"] == "interview-c")["interview_1"] == "2026-12-01"
    assert "text" not in docs[0]
    assert "SQL로 추출" in client.get("/private/notes/resume-a").json()["text"]
    assert client.get("/private/notes/없는-자료").status_code == 404


def test_short_paragraphs_are_grouped():
    pieces = private_notes.chunks(RESUME)
    assert pieces[0] == "[기술] SQL"
    assert pieces[1].startswith("[경력] 광고 성과")


def test_ask_returns_passages_without_using_configured_model(client, notes):
    client.app.state.service.model = object()
    assert client.get("/private/notes").json()["has_model"] is False
    body = client.post("/private/ask", json={"question": "SQL 추출 경험"}).json()
    assert body["ai"] is False and body["answer"] is None
    texts = [hit["text"] for hit in body["evidence"]]
    assert len(texts) == len(set(texts))  # 회사별 버전의 같은 문장은 한 번만
    assert any("SQL로 추출" in text for text in texts)


def test_ask_filters_kind(client, notes):
    body = client.post("/private/ask", json={"question": "지원 동기", "kinds": ["interview"]}).json()
    assert body["evidence"] and all(hit["kind"] == "interview" for hit in body["evidence"])
    assert client.post("/private/ask", json={"question": "x", "kinds": ["secret"]}).status_code == 422


def test_hide_and_show(client, notes):
    assert client.post("/private/hidden", json={"ids": ["resume-a", "resume-b", "없는-자료"], "hidden": True}).json() == {"hidden": ["resume-a", "resume-b"]}
    docs = {doc["id"]: doc["hidden"] for doc in client.get("/private/notes").json()["documents"]}
    assert docs == {"resume-a": True, "resume-b": True, "interview-c": False}
    # 숨긴 자료는 검색에 나오지 않는다
    assert client.post("/private/ask", json={"question": "SQL 추출"}).json()["evidence"] == []
    assert client.post("/private/hidden", json={"ids": ["resume-a"], "hidden": False}).json() == {"hidden": ["resume-b"]}
    assert client.post("/private/ask", json={"question": "SQL 추출"}).json()["evidence"]


def test_hidden_list_survives_reload(client, notes):
    client.post("/private/hidden", json={"ids": ["interview-c"], "hidden": True})
    assert (notes / "hidden.json").exists()
    assert private_notes.hidden() == {"interview-c"}
