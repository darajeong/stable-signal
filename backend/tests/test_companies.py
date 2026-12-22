"""LG전자·삼성전자 신규 검증(작업표 33). 자료 폴더가 달라 새 프로세스에서 돌리고, 기존 평가 자료는 읽지 않는다."""
import json
import subprocess
import sys
from pathlib import Path

from app import data

BACKEND = Path(__file__).resolve().parents[1]
ROOT = data.DATA / "eval" / "companies"


def test_new_cases_run_apart_from_original_data():
    done = subprocess.run([sys.executable, "-m", "evals.companies"], cwd=BACKEND, capture_output=True, encoding="utf-8", timeout=120)
    assert done.returncode == 0, done.stdout + done.stderr
    assert "PASS 원문 대조" in done.stdout and "COMPANIES: OK" in done.stdout


def test_original_data_does_not_contain_new_companies():
    assert not {job for job in (event["job_id"] for event in data.events().values())} & {"LG-TVOD", "SAMSUNG-GBS"}
    names = [json.loads(line)["case_id"] for line in (ROOT / "cases.jsonl").read_text(encoding="utf-8").splitlines()]
    assert len(names) == len(set(names)) and all(name.startswith("K") for name in names)


def test_real_server_survives_restart_and_blocks_bad_approvals():
    done = subprocess.run([sys.executable, "-m", "evals.companies_server"], cwd=BACKEND, capture_output=True, encoding="utf-8", timeout=180)
    assert done.returncode == 0, done.stdout + done.stderr
