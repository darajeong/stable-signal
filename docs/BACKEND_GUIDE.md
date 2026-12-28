# 향후 백엔드 연결 가이드

## 1. 원칙

- 컴포넌트는 Mock 데이터를 직접 import하지 않고 `services` 또는 스토어를 통해 읽습니다. (예외: 정적 사전인 `mocks/roles.ts`, `mocks/competencies.ts`는 백엔드 이전 시 `/api/meta`로 옮기면 됩니다.)
- `NEXT_PUBLIC_DATA_MODE=api`로 바꾸면 `src/services/api`가 사용됩니다. 현재는 각 메서드가 "미연결" 오류를 던지므로, 엔드포인트를 하나씩 채우면 됩니다.
- **API 키는 Route Handler(`src/app/api/**/route.ts`)에서만** 사용합니다. `NEXT_PUBLIC_` 접두사를 붙이지 않습니다.

## 2. 실제 API 연동이 필요한 항목

| 영역 | 현재 | 연결 대상 | 교체 위치 |
|---|---|---|---|
| 채용공고 수집·검색 | Mock Adapter 36건 | 사람인 API, 잡코리아 API, 기업 채용 페이지 크롤러 | `JobService.searchJobs/getJob` |
| URL로 공고 원문 가져오기 | 미연결 안내 | 서버 측 fetch + 파서 | `JobService.analyzeJob({url})` |
| 공고 버전 비교 | 엔진 내 비교 | 공고 스냅샷 DB(버전 테이블) | `JobService.compareVersions` |
| 재무제표 | 회사 재무 숫자는 모두 OpenDART(12/28부터 지원 건·면접 준비·첫 화면·AI 매니저도) | `backend/app/dart.py` `GET /dart/{company}/finance` | `src/features/dart` |
| 공시 목록·원문 | 기업 분석 화면은 OpenDART 연결(12/23), 알림 시연은 가상 공시 41건 | `GET /dart/{company}`, 원문 정리는 `POST /ai/filing` | `src/features/dart`, 시연은 `DartService` |
| 직무 분석·적합도 | 규칙 기반 | LLM + RAG(경력 자료 임베딩) | `JobService.analyzeJob`, `CareerService.match` |
| 경력기술서·자소서 생성 | 규칙 기반 | LLM (근거 인용 강제, 금지 규칙) | `features/resume.ts`, `features/cover-letter.ts` → `ResumeService` |
| AI 매니저 채팅 | 규칙 기반 응답 | LangGraph 에이전트 (스트리밍) | `features/ai-chat.ts` → `/api/agent/chat` |
| 이벤트 판단 엔진 | 브라우저 순수 함수 | LangGraph 그래프 + 작업 큐 | `features/agent/engine.ts` |
| 실행 추적 | 시뮬레이션 기록 | LangSmith trace | `AgentRun.steps` ← trace 요약 |
| 노션에 넣기 | 실제 (내 토큰으로 연결) | Notion API | `backend/app/my_notion.py` |
| 이메일 | 모의 발송함 | 이메일 API (발송은 승인 이후만) | `approve()` 이후 outbox 처리기 |
| 인증 | 시뮬레이션 | Supabase Auth / NextAuth (Google·Kakao·Naver) | `/login`, `useData.login` |
| 저장소 | localStorage·IndexedDB. 내 경험은 본인이 켜면 계정에도(`features/backend/career-sync.ts` ↔ `backend/app/my_career.py`) | Supabase/PostgreSQL + 객체 스토리지 | `stores/data.ts` → TanStack Query mutation |
| 음성 인식 | 브라우저 Web Speech | 서버 STT | `/interview/practice` |
| 결제 | 미연결 | PG사 | `/pricing`, 설정 > 구독 |

## 3. 이벤트 엔진 → LangGraph 이식

`processEvent(state, event)`는 이미 노드 단위로 나뉘어 있습니다.

```text
dedupe(eventKey) ─┬─ SILENT: DUPLICATE_EVENT
                  ▼
stale_version ────┬─ SILENT: STALE_VERSION      (과거 버전은 상태를 덮어쓰지 않음)
                  ▼
relevance ────────┬─ SILENT: NOT_RELEVANT
                  ▼
already_applied ──┬─ SILENT: ALREADY_APPLIED
                  ▼
invalidate_prev_approvals (새 버전이면 대기 요청 무효화)
                  ▼
required_info ────┬─ HOLD: MISSING_REQUIRED_INFO
                  ▼
evidence (재검색 최대 2회) ┬─ HOLD: INSUFFICIENT_EVIDENCE
                  ▼
Job Analyst → Company Researcher → Career Matcher → Resume Editor → approval.create  = ACTION
```

- `eventKey = userId:jobId:v{version}:{type}[:toStage]` 를 DB 유니크 키로 두면 서버에서도 같은 멱등성이 보장됩니다.
- `approve()`는 직전에 최신 버전·권한·만료를 다시 확인하고, `outbox.idempotencyKey = approvalId` 유니크 제약으로 중복 발송을 막습니다.
- 거절된 요청은 재개되지 않습니다(`REJECTED_FINAL`).
- 비공개 사고 과정은 저장·노출하지 않고 단계 상태·사용 자료·도구 호출·중간 결과물만 `AgentRun.steps`에 기록합니다.

## 4. DART 연결 (12/23 연결함)

화면 → `/api/backend/dart/{company}` → `backend/app/dart.py` → OpenDART 순서로 부릅니다. 인증키는 `backend/.env`(배포는 Render 환경변수)의 `OPENDART_API_KEY`에만 두고, 오류와 기록에 주소가 남지 않게 합니다. 화면은 `src/data/dart`에 저장한 자료를 먼저 보여 주고, 서버에 키가 있으면 지금 받은 자료로 바꿉니다. 저장한 자료를 새로 만들 때는 `backend/scripts/build_dart.py`를 씁니다.

저장해 둔 12개 밖의 회사는 `GET /dart/search`로 찾아 DART 고유번호(8자리)로 엽니다. 이때는 저장한 자료가 없으니 서버에 키가 꼭 있어야 하고, 분석 글은 사용자가 단추를 누를 때 `POST /ai/company`가 보고서를 읽어 만듭니다. DART에 숫자가 없는 회사(은행·보험, 작은 비상장사 가운데 일부)는 지어내지 않고 비워 둡니다.
