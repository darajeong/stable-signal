"""LangGraph state: 그래프 안에서 노드끼리 주고받는 공용 메모장.

노션 '8. 12/15 공동 · state 정하기' 초안 (초안: 형준 / 확인: 다라).
다라님이 확인할 것: 화면에 보여 줄 값이 아래에 다 있는지, 이름이 헷갈리지 않는지.

노션 예시(SignalState)와 이름 대응
| 노션 예시 | 여기 | 이렇게 바꾼 이유 |
| --- | --- | --- |
| event_id, event_type, job_id, version | event (사건 JSON 한 덩어리) | 사건을 받은 모양 그대로 두면 재실행·추적이 쉽다 |
| user_id | user_key ("<게스트ID>:<가상 사용자>") | 주소에 user_id를 붙이면 남의 기록이 보일 수 있어 게스트 ID와 묶었다 |
| evidence | coverage, retrieved_ids | 요건별 근거와 '검색된 조각 ID 전체'를 나눠야 인용 검사가 된다 |
| attempts | evidence_retries | 무엇을 몇 번 다시 했는지 이름만 보고 알 수 있게 |
| decision, reason_code, approval_id | 같은 이름 | reason_code 값은 목업 REASONS 이름을 그대로 쓴다 |
| outputs | draft, files, todos | 수정안 / Deep Agents 중간 파일 / 계획을 화면이 따로 보여 준다 |
| (없음) | invalidated, missing, bad_citations, outbox_created, slack | S03·S04·인용 검사·S06·슬랙 결과를 화면과 테스트가 확인한다 |

event_key(중복 확인 열쇠)는 state에 넣지 않고 저장소가 '사용자 + 공고 + 버전'으로 계산한다.
같은 사건이 다시 와도 그래프 안으로 들어오기 전에 막기 위해서다 (S02).
"""
from __future__ import annotations

from typing import TypedDict


class SignalState(TypedDict, total=False):
    # ── 1. 입구 (gate) ─────────────────────────────────────────────
    run_id: str                  # 이번 실행 ID. 화면·LangSmith에서 같은 값으로 찾는다
    user_key: str                # "<게스트ID>:<가상 사용자>". 다른 게스트 자료와 섞이지 않게 하는 열쇠
    event: dict                  # 받은 사건 그대로: event_id, type, job_id, version, persona_id, (payload)
    path: str                    # "existing"(이미 처리) / "deterministic"(규칙만으로 끝) / "agent"(글쓰기까지)
    existing_run_id: str         # 같은 사건 재수신(S02)이면 처음 실행 ID
    prev_version: int            # 이 사용자가 직전에 처리한 버전 (v1 → v2 비교 기준)
    invalidated: list[str]       # 새 버전 때문에 무효가 된 옛 승인 요청 ID (S03)

    # ── 2. 판단 결과 (모든 노드 공통) ────────────────────────────────
    decision: str                # "ACTION" | "SILENT" | "HOLD"
    reason_code: str             # 예: DUPLICATE_EVENT, ALREADY_APPLIED, MISSING_REQUIRED_INFO (gate.REASONS)
    missing: list[str]           # 공고에서 빠진 핵심 정보: 마감일 / 필수요건 / 제출 서류 (S04)

    # ── 3. 근거 (check_evidence) ───────────────────────────────────
    evidence_retries: int        # 근거 재검색 횟수 (최대 2, 노션의 attempts)
    coverage: dict               # 필수요건 ID → 그 요건과 연결된 경력 조각 ID 목록
    retrieved_ids: list[str]     # 이번 실행에서 실제로 검색된 조각 ID 전체 (인용 검사의 기준)

    # ── 4. 결과물 (draft · Deep Agents) ────────────────────────────
    draft: dict                  # 수정안: summary + 문장별 (원래 문장, 바꾼 문장, 근거 ID)
    files: dict                  # 중간 파일: /job_diff.md, /resume_draft.md
    todos: list                  # 에이전트 계획 (화면의 '에이전트 계획')
    bad_citations: list[str]     # 검색되지 않았는데 인용된 ID (있으면 HOLD CITATION_INVALID)

    # ── 5. 승인 · 발송 (await_approval · deliver) ──────────────────
    approval_id: str             # 승인 요청 ID
    approval_result: dict        # 승인·거절 API가 넘긴 값: {"approved": bool, "notify": bool}
    outbox_created: bool         # 모의 발송함에 이번에 새로 기록됐는지 (두 번 눌러도 1건, S06)
    slack: dict                  # 슬랙 시연 알림 결과: {"sent": bool, "reason": 실패·생략 이유}


RunState = SignalState  # 예전 이름. 기존 코드가 그대로 돌게 남겨 둔다.
