"""판단 사유 코드가 화면(engine.ts의 REASONS, signals.ts의 SIGNAL_REASONS)과 같은 이름, 같은 판단인지 확인한다."""
import re
from pathlib import Path

import pytest

from app.contracts import EVENT_TYPES, REASON_CODES, decide
from tests.conftest import load_cases
from tests.test_action_cases import TODO_ACTION, run_case

AGENT = Path(__file__).resolve().parents[2] / "src" / "features" / "agent"
SCREEN = {"engine.ts": "export const REASONS", "signals.ts": "export const SIGNAL_REASONS"}


def screen_reasons() -> dict[str, str]:
    found = {}
    for name, start in SCREEN.items():
        block = (AGENT / name).read_text(encoding="utf-8").split(start, 1)[1].split("};", 1)[0]
        found.update(re.findall(r'^\s*([A-Z_]+): \{ decision: "(ACTION|SILENT|HOLD)"', block, re.M))
    return found


def test_codes_match_screen():
    screen = screen_reasons()
    assert screen, "engine.ts에서 REASONS를 찾지 못했습니다."
    for code, action in REASON_CODES.items():
        assert screen.get(code) == action, f"{code}: 백엔드 {action}, 화면 {screen.get(code)}"


def test_decide_rejects_wrong_code():
    with pytest.raises(ValueError):
        decide("ACTION", 1, "이미 처리한 버전입니다.", "DUPLICATE_EVENT")


@pytest.mark.parametrize("case", [c for c in load_cases() if c["case_id"] not in TODO_ACTION], ids=lambda c: c["case_id"])
def test_every_run_has_code_and_event_type(service, case):
    result = run_case(service, case)
    assert REASON_CODES[result["decision"]["reason_code"]] == result["decision"]["action"]
    assert result["event_type"] in EVENT_TYPES
