# Stable Signal AI 서버 (backend/)

채용공고가 새로 나오거나 바뀌면 **알릴지(ACTION) / 조용히 넘길지(SILENT) / 보류할지(HOLD)** 판단합니다. ACTION이면 근거를 붙인 경력기술서 수정안을 만들고, 사용자가 승인할 때까지 기다립니다.
화면(Next.js · Vercel)은 그대로 두고, 판단은 이 서버가 맡습니다.

| 도구 | 이 서버에서 맡는 일 | 파일 |
| --- | --- | --- |
| LangGraph | 순서·분기·승인 대기(interrupt)·재개·체크포인트 | `app/graph.py` |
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

| 시나리오 | 무엇을 확인하나 | 테스트 |
| --- | --- | --- |
| S01 | 의미 있는 공고 변경 → 수정안 + 승인 대기, 새 요건 원문을 근거로 인용 | `test_s01_*` |
| S02 | 같은 사건 재수신 → 새 실행 없음 | `test_s02_*` |
| S03 | 새 버전 도착 → 옛 승인 무효, 늦게 온 옛 버전 무시 | `test_s03_*`, `test_s03b_*` |
| S04 | 근거 부족 → 최대 2회 재검색 후 HOLD, 서류 정보 누락 → HOLD | `test_s04_*`, `test_s04b_*` |
| S05 | 이미 지원 완료·무관 직무 → SILENT | `test_s05_*` |
| S06 | 승인 버튼 5번 동시 → 발송 1회, 거절 → 발송 0회 | `test_s06_*`, `test_s06b_*` |
| S07 | 다른 게스트 접근 차단, 초기화 격리, 지어낸 인용 → HOLD | `test_s07_*` |

## 아직 안 된 것 (다음 작업)

- `SS_MAX_TOKENS_PER_RUN`: 설정만 있고 아직 강제하지 않습니다. SS01 `GuardMiddleware`처럼 모델 호출 수·토큰 상한 미들웨어를 붙여야 합니다.
- 화면 연결: `src/services/api`의 "미연결" 함수를 위 API로 바꿔야 합니다.
- LangSmith 평가 데이터셋과 baseline/filtered 비교 실험 스크립트가 없습니다.
- 실시간 진행 표시(SSE)가 없습니다. 지금은 요청 1번에 결과 1번입니다.
- Live 모드는 실제 키로 아직 실행해 보지 않았습니다. 오프라인 테스트와 Deep Agent 조립까지만 확인했습니다.

데이터는 모두 합성(가상 회사·가상 인물)입니다. 실제 기업명이나 개인정보를 넣지 않습니다.
