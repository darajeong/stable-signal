# Stable Signal AI 서버 (backend/)

채용공고가 새로 나오거나 바뀌면 **알릴지(ACTION) / 조용히 넘길지(SILENT) / 보류할지(HOLD)** 판단합니다. ACTION이면 근거를 붙인 경력기술서 수정안을 만들고, 사용자가 승인할 때까지 기다립니다.
화면(Next.js · Vercel)은 그대로 두고, 판단은 이 서버가 맡습니다.

| 도구 | 이 서버에서 맡는 일 | 파일 |
| --- | --- | --- |
| LangGraph | 순서·분기·승인 대기(interrupt)·재개·체크포인트 | `app/graph.py`, `app/state.py`(노드끼리 주고받는 값과 노션 이름 대응표) |
| Deep Agents | 조정자 + 하위 에이전트 2개(job-analyst, resume-editor)가 계획·위임·중간 파일로 수정안 작성 | `app/agent.py` |
| LangChain | 임베딩·검색 도구·구조화 출력(Draft) | `app/retrieval.py`, `app/models.py` |
| LangSmith | 실행 추적, baseline/filtered 검색 비교 실험 | `.env`의 `LANGSMITH_*` |
| 서버 규칙 | 중복·옛 버전·무관·지원 완료 판정(LLM 0회), 인용 검증, 멱등 발송 | `app/gate.py`, `app/rules.py`, `app/store.py` |

## 빠른 시작 (오프라인, 키·DB 없이)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python -m pytest -q
```

```powershell
.\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

`SS_MODE=offline`(기본값)은 같은 도구를 같은 순서로 부르는 **대본 작성기**와 해시 임베딩, 메모리 저장소를 씁니다. 결과는 매번 같고 비용은 0입니다. 테스트와 발표 장애 대비용입니다.

## Live 모드 (OpenAI + Postgres + Deep Agents)

1. `.env.example`을 `backend/.env`로 복사합니다. 본인 키와 **본인 스키마**의 DB 주소를 넣습니다.
2. `SS_MODE=live`로 서버를 켭니다. 시작할 때 `ss_*` 테이블과 LangGraph 체크포인트 테이블이 생깁니다.
3. 게스트 1명당 하루 Live 실행 수는 `SS_GUEST_DAILY_LIVE_RUNS`로 제한합니다.

## API (화면이 부르는 것)

모든 요청에 `X-Guest-Id` 헤더(32자리 hex)를 붙입니다. 사용자 구분 = `<게스트>:<페르소나>`입니다.

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/health` | 모드·검색 방식 |
| POST | `/api/session` | 게스트 ID 발급 + 합성 페르소나 목록 |
| GET | `/api/jobs` | 시드 공고(버전별) |
| POST | `/api/personas/{p}/events` | 이벤트 처리 → 판정·실행 기록 |
| GET | `/api/personas/{p}/runs[/{run_id}]` | 실행 목록·상세(todos, 중간 파일, 근거, 재검색 횟수) |
| GET | `/api/personas/{p}/approvals` | 승인 대기·결과 |
| POST | `/api/personas/{p}/approvals/{id}/approve` · `/reject` | 승인·거절 → 그래프 재개 |
| GET | `/api/personas/{p}/outbox` | 모의 발송함 |
| POST | `/api/demo/reset` | 내 게스트 데이터만 초기화 |

## 발제문 시나리오 ↔ 테스트

발제문 "필수 검증 시나리오" 정의를 그대로 따릅니다. 예제 공고는 `노바스크린(가상)` 제휴마케팅 공고 v1~v3입니다.

| ID | 발제문 기준 | 이 서버에서의 입력 | 테스트 |
| --- | --- | --- | --- |
| S01 정상 | 새 사건 1번 → 올바른 원문을 인용한 결과물 | 다라 · v1 신규 → ACTION, 공고 원문·내 경력 원문 인용, 승인 대기 | `test_s01_*` |
| S02 중복 | 같은 사건·버전 재전송 → 추가 알림·중복 실행 0건 | v1 두 번 → 실행 1건, 승인 요청 1건 | `test_s02_*` |
| S03 정정 | 승인 대기 중 새 버전 → 옛 승인으로 실행 안 됨, 최신 반영 | v1 대기 중 v2 → v1 승인 무효, v2 요건(req-3) 근거로 새 승인 요청 | `test_s03_*` |
| S04 근거 부족 | 핵심 날짜·조건 없는 문서 → 추측 없이 HOLD, 외부 실행 0건 | v3(제출 서류 누락) → HOLD, 수정안·발송 0건 | `test_s04_*` |
| S05 개인화 | 같은 사건, 이력만 다름 → 행동이 다르고 이유 설명 | 같은 v2를 다라(미지원) → ACTION / 민호(지원 완료) → SILENT | `test_s05_*` |
| S06 승인 | 승인 후 다시 클릭 → 모의 발송함 정확히 1건 | 승인 → 재클릭 → 동시 5번 → 발송 1건 | `test_s06_*` |
| S07 거절 | 새 요청 거절 → 거절 유지, 추가 발송 0건 | 거절 → 승인 시도 → 그대로 REJECTED, 발송 0건 | `test_s07_*` |

추가 검증(보너스): X01 게스트 간 격리, X02 지어낸 인용 → HOLD, X03 늦게 온 옛 버전 무시, X04 경력 근거 부족 → 재검색 2회 후 HOLD, X05 무관 직무 → SILENT.

## 슬랙 시연 알림 (노션 9. 알림 정책)

| 조건 | 슬랙 |
| --- | --- |
| 승인 + 모의 발송함에 새로 기록 + `X-Demo-Key`가 `SS_DEMO_KEY`와 일치 + `SLACK_ENABLED=true` | 1건 전송 |
| 같은 승인을 다시 누름 / 동시에 여러 번 누름 | 0건 (발송함이 이미 기록됨) |
| 시연 키 없음 또는 틀림(공개 체험 게스트) | 0건, 모의 발송함에만 기록 |
| 거절 | 0건 |
| 슬랙 실패·3초 초과 | 승인은 성공 유지, 실행 기록 `slack.reason`에 이유만 남김(재시도 없음) |

메시지에는 공고 ID·버전·수정 문장 수·실행 ID만 넣고 경력기술서 원문은 넣지 않습니다. 테스트: `tests/test_slack.py` (실제 슬랙으로는 보내지 않음).

## 아직 안 된 것 (다음 작업)

- `SS_MAX_TOKENS_PER_RUN`: 설정만 있고 아직 강제하지 않습니다. SS01 `GuardMiddleware`처럼 모델 호출 수·토큰 상한 미들웨어를 붙여야 합니다.
- 화면 연결: `src/services/api`의 "미연결" 함수를 위 API로 바꿔야 합니다.
- LangSmith 평가 데이터셋과 baseline/filtered 비교 실험 스크립트가 없습니다.
- 실시간 진행 표시(SSE)가 없습니다. 지금은 요청 1번에 결과 1번입니다.
- Live 모드는 실제 키로 아직 실행해 보지 않았습니다. 오프라인 테스트와 Deep Agent 조립까지만 확인했습니다.

데이터는 모두 합성(가상 회사·가상 인물)입니다. 실제 기업명이나 개인정보를 넣지 않습니다.
