"""내 경험을 계정에 저장 (app/my_career.py): 화면이 알린 뒤에만 켜지고, 두 기기가 서로 덮어쓰지 않고, 잠가서 두고, 끄면 지우고 기억한다."""
import dataclasses

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import my_career
from app.main import create_app
from tests.test_login import DARA, client, guest, login, login_settings  # noqa: F401 - 고정 재료

MINE = {"projects": [{"id": "p1", "name": "가입 화면 개편"}], "profile": {"skills": ["SQL"], "birthDate": "1990-01-02", "gender": "여성", "desiredSalary": 5000, "phone": "010-0000-0000"}}


@pytest.fixture
def site(login_settings, monkeypatch, client):  # noqa: F811 - client가 로그인 확인을 가짜로 바꿔 둔다
    settings = dataclasses.replace(login_settings, google_client_secret="secret") if dataclasses.is_dataclass(login_settings) else login_settings.model_copy(update={"google_client_secret": "secret"})
    with TestClient(create_app(settings)) as http:
        yield http


def row(http):
    with http.app.state.service.store.engine.connect() as db:
        return db.execute(select(my_career.boxes)).mappings().first()


def test_nothing_is_kept_until_the_person_agrees(site):
    phone = login(site)
    assert site.get("/my/career", headers=phone).json() == {"ready": True, "on": False, "off": False, "rev": 0, "saved_at": None, "data": None}
    assert site.put("/my/career", json={"rev": 0, "data": MINE}, headers=phone).status_code == 404 and row(site) is None
    assert site.get("/my/career", headers=guest(site)).status_code == 403


def test_another_device_gets_the_same_things_and_other_people_do_not(site):
    computer, phone, other = login(site), login(site), login(site, "other-token")
    saved = site.put("/my/career?first=true", json={"data": MINE}, headers=computer).json()
    got = site.get("/my/career", headers=phone).json()
    # 생년월일, 성별, 연봉, 전화번호는 화면이 실수로 보내도 남기지 않는다
    assert got["data"] == {"projects": MINE["projects"], "profile": {"skills": ["SQL"]}} and got["rev"] == saved["rev"]
    assert site.get(f"/my/career?rev={got['rev']}", headers=phone).json()["data"] is None  # 바뀐 것이 없으면 내용은 다시 받지 않는다
    assert site.get("/my/career", headers=other).json()["on"] is False
    kept = row(site)
    assert kept["owner"] == DARA and "가입" not in kept["box"] and "SQL" not in kept["box"]


def test_an_old_copy_never_replaces_a_newer_one(site):
    computer, phone = login(site), login(site)
    first = site.put("/my/career?first=true", json={"data": MINE}, headers=computer).json()["rev"]
    newer = {**MINE, "projects": [{"id": "p2", "name": "휴대폰에서 고친 것"}]}
    second = site.put("/my/career", json={"rev": first, "data": newer}, headers=phone).json()["rev"]
    assert second > first
    for query in ("", "?first=true"):  # 다시 켜기를 눌러도 마찬가지다
        assert site.put(f"/my/career{query}", json={"rev": first, "data": MINE}, headers=computer).status_code == 409
    assert site.get("/my/career", headers=computer).json()["data"]["projects"] == newer["projects"]


def test_turning_it_off_deletes_the_copy_and_later_saves_do_not_bring_it_back(site, monkeypatch):
    computer, phone = login(site), login(site)
    rev = site.put("/my/career?first=true", json={"data": MINE}, headers=computer).json()["rev"]
    assert site.delete("/my/career", headers=phone).json() == {"ok": True} and row(site) is None
    assert site.put("/my/career", json={"rev": rev, "data": MINE}, headers=computer).status_code == 404 and row(site) is None
    # 다시 켜면 전에 쓰던 번호와 겹치지 않는다. 겹치면 다른 기기가 옛것을 새것으로 안다
    monkeypatch.setattr(my_career.time, "time", lambda: rev + 60)
    assert site.put("/my/career?first=true", json={"data": MINE}, headers=computer).json()["rev"] != rev


def test_saying_no_is_remembered_on_every_device_until_turned_on_again(site):
    computer, phone, other = login(site), login(site), login(site, "other-token")
    for _ in range(2):  # 켠 적이 없어도, 두 번 눌러도 된다
        assert site.delete("/my/career", headers=computer).json() == {"ok": True}
    got = site.get("/my/career", headers=phone).json()
    assert got["on"] is False and got["off"] is True and site.get("/my/career", headers=other).json()["off"] is False
    site.put("/my/career?first=true", json={"data": MINE}, headers=phone)
    got = site.get("/my/career", headers=computer).json()
    assert got["on"] is True and got["off"] is False
    site.delete("/my/career", headers=computer)
    assert site.get("/my/career", headers=phone).json()["off"] is True


def test_too_much_or_a_changed_server_key(site, monkeypatch):
    me = login(site)
    with monkeypatch.context() as small:
        small.setattr(my_career, "MAX_BYTES", 50)
        assert site.put("/my/career?first=true", json={"data": MINE}, headers=me).status_code == 413
    site.put("/my/career?first=true", json={"data": MINE}, headers=me)
    object.__setattr__(site.app.state.career.settings, "google_client_secret", "changed")
    assert site.get("/my/career", headers=me).json()["on"] is False  # 열 수 없으면 꺼진 것으로 보고 다시 켜게 한다
    assert site.put("/my/career?first=true", json={"data": MINE}, headers=me).status_code == 200
    assert site.get("/my/career", headers=me).json()["data"]["projects"] == MINE["projects"]
