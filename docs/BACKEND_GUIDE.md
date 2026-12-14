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
| 재무제표 | 가상 원장 | OpenDART `fnlttSinglAcntAll` | `CompanyService.getFinancials` |
| 공시 목록·원문 | 가상 공시 41건 | OpenDART `list`, `document` | `DartService` |
| 직무 분석·적합도 | 규칙 기반 | LLM + RAG(경력 자료 임베딩) | `JobService.analyzeJob`, `CareerService.match` |
| 경력기술서·자소서 생성 | 규칙 기반 | LLM (근거 인용 강제, 금지 규칙) | `features/resume.ts`, `features/cover-letter.ts` → `ResumeService` |
| AI 매니저 채팅 | 규칙 기반 응답 | LangGraph 에이전트 (스트리밍) | `features/ai-chat.ts` → `/api/agent/chat` |
| 이벤트 판단 엔진 | 브라우저 순수 함수 | LangGraph 그래프 + 작업 큐 | `features/agent/engine.ts` |
| 실행 추적 | 시뮬레이션 기록 | LangSmith trace | `AgentRun.steps` ← trace 요약 |
| Notion 내보내기 | 모의 생성 | Notion API (OAuth) | `NotionExport` 승인 이후 |
| 이메일 | 모의 발송함 | 이메일 API (발송은 승인 이후만) | `approve()` 이후 outbox 처리기 |
| 인증 | 시뮬레이션 | Supabase Auth / NextAuth (Google·Kakao·Naver) | `/login`, `useData.login` |
| 저장소 | localStorage·IndexedDB | Supabase/PostgreSQL + 객체 스토리지 | `stores/data.ts` → TanStack Query mutation |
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

## 4. Route Handler 예시

```ts
// src/app/api/dart/list/route.ts
export async function GET(req: Request) {
  const corp = new URL(req.url).searchParams.get("corp");
  const r = await fetch(`https://opendart.fss.or.kr/api/list.json?crtfc_key=${process.env.OPENDART_API_KEY}&corp_code=${corp}`);
  return Response.json(await r.json());
}
```

그다음 `src/services/api/index.ts`의 `dart.listDisclosures`를 이 엔드포인트 호출로 바꾸면 화면 코드는 그대로 동작합니다.
