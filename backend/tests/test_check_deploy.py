"""배포 확인 스크립트(scripts/check_deploy.py)를 내 컴퓨터 서버로 돌려 본다. 모델·키 없이."""
import importlib.util
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import create_app

spec = importlib.util.spec_from_file_location("check_deploy", Path(__file__).parents[1] / "scripts" / "check_deploy.py")
check_deploy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check_deploy)


def test_check_deploy_passes_on_working_server(settings):
    settings.allowed_origins = "https://stable-signal.vercel.app"
    with TestClient(create_app(settings)) as client:
        assert check_deploy.wait_ready(client, seconds=0)
        results = check_deploy.check(client, "https://stable-signal.vercel.app", run_seconds=5)
    assert [name for name, ok, _ in results if not ok] == []
    assert len(results) == 8


def test_check_deploy_catches_wrong_origin(settings):
    with TestClient(create_app(settings)) as client:  # 기본값은 localhost:3000만 허용
        results = dict((name, ok) for name, ok, _ in check_deploy.check(client, "https://stable-signal.vercel.app", run_seconds=5))
    assert results["화면 주소 허용(CORS)"] is False
