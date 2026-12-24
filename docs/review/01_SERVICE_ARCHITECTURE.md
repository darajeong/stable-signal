# STEP 03 — 서비스 범위와 시스템 아키텍처

## 1. 조사 개요

A-01~A-06에 대해 교수자 관점에서 기획 문서와 고정 기준 소스를 정적으로 대조했다. 서비스의 강점과 미완성 경계를 함께 기술한다. 판정은 **조사 항목의 증거 충족도**이며 구현 품질의 일괄 합격 여부가 아니다. 사용자 가치·실서비스 동작은 별도 검증하지 않았다.

## 2. 조사 기준 및 방법

- 고정 기준: `487e60ea872c2317e24a8f16321056b1ad7a67d0` (이하 기준 SHA). 모든 아래 코드·문서 링크는 이 SHA를 가리킨다. 정적 소스·README·PRD·설계·기존 실행 기록을 대조했다. 테스트, 배포 실행, API 호출, 설치는 하지 않았다.
- `DOCUMENTED`는 기존 자료의 주장, `CODE_VERIFIED`는 읽은 코드에 존재하는 경로, `INFERRED`는 그에 근거한 추론, `NOT_VERIFIED`는 미확인이다. 기존 기록은 `TEST_VERIFIED`나 `LIVE_VERIFIED`가 아니다. 조건부 코드 경로가 현재 배포 설정에서 활성화됐다는 뜻도 아니다.
- 각 발견의 공통 검증법은 기준 SHA의 파일과 지정된 줄의 정적 대조이며, 실제 확인 결과는 발견 본문에 적었다. 줄 링크는 해당 범위의 시작점이다.

## 3. 서비스 기획 분석

PRD는 취업·이직 준비자의 공고 변화, 본인 경력, 지원 상태를 연결하고 불필요한 행동은 억제하며 필요하면 사람에게 승인을 받는 개인 에이전트를 제안한다. 원래 목표는 상용 서비스처럼 체험 가능한 high-fidelity interactive prototype이다 ([PRD 3–11, 54–75](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/docs/PRD.md#L3), [README 17–30](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L17)). 공고 비교→경력 근거→승인 가능한 초안은 수동 비교 부담을 줄이려는 차별화 가설이다. 이벤트별 무행동·보류까지 표현하는 설계는 에이전트 도입의 근거가 될 수 있으나, 경쟁 서비스 대비 우월성이나 실제 사용자 효용을 입증하지는 않는다. 사용자 조사 자료·독립 비교 실험은 이번에 확인되지 않았다 (`NOT_VERIFIED`).

## 4. 기술 스택 및 저장소 구조

| 구성 | 책임·확인 범위 | 근거 |
| --- | --- | --- |
| `src/app`, `src/components`, `src/features` | Next.js App Router 화면, 브라우저 시나리오, 서버 중계·공고 조회 | [demo 1–54](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/app/%28app%29/demo/page.tsx#L1), [중계 17–51](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/app/api/backend/%5B...path%5D/route.ts#L17) |
| `backend/app/main.py`, `service.py`, `steps/` | FastAPI 엔드포인트·비동기 실행·사건별 처리 | [main 422–437](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L422), [service 99–145](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L99) |
| 저장·인증 | SQLAlchemy 저장소, SQLite 기본·Postgres 체크포인트, Supabase 토큰 검증 코드 | [config 13](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/config.py#L13), [service 41–76](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L41), [main 174–220](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L174) |
| Agent·RAG | LangGraph 상태 전이, 조건부 Deep Agents 생성, BM25 및 메모리 벡터 검색 코드 | [graph 46–67](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/graph.py#L46), [write 43–79](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L43), [vector 3–37](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/vector_search.py#L3) |
| 외부·배포·평가 | 공고 API·DART·Slack·Google 연결 코드, Vercel/Render 문서, pytest/Vitest 및 평가 기록 | [실제 공고 90–133](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/features/real-jobs/read.ts#L90), [배포 1–14](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/DEPLOY.md#L1), [README 평가 215–235](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L215) |

의존성 목록의 존재만으로 실행을 판정하지 않았다. 위 Agent·검색·중계는 import와 호출 경로를 확인했다. `data/`는 예제·평가 입력, `backend/tests/`, `src/tests/`, `backend/evals/`는 검증 코드·자료이며 테스트 성공은 확인하지 않았다. `docs/ROUTES.md`의 일부 경로·구현 설명은 현재 파일 구조 및 README와 차이가 있어 최신 구현의 단독 근거로 삼지 않는다.

## 5. 전체 시스템 아키텍처

### 5.1 전체 구성

```mermaid
flowchart LR
 U[사용자] --> UI[Next.js 화면]
 UI --> SIM[브라우저 시나리오]
 UI --> PROXY[Next.js 백엔드 중계]
 PROXY --> API[FastAPI]
 API --> SVC[Service]
 SVC --> GRAPH[LangGraph]
 GRAPH --> SEARCH[검색 및 근거]
 GRAPH --> WRITER[조건부 Deep Agents 또는 템플릿]
 SVC --> DB[(SQLite 또는 Postgres)]
 GRAPH --> DB
 UI --> JOBS[공개 채용 API 조회]
 API --> EXT[조건부 Slack 및 기타 외부 연동]
```

### 5.2 배포 구성: 설정·문서상, 실제 배포 미검증

```mermaid
flowchart LR
 B[브라우저] --> V[문서상 Vercel Next.js]
 V --> R[문서상 Render FastAPI]
 R --> P[(설정된 Postgres 또는 로컬 SQLite)]
 R -. 조건부 .-> L[모델 및 LangSmith]
 R -. 조건부 .-> S[Slack]
 V --> J[공개 채용 API]
 V -. cron 깨우기 .-> R
```

구성 근거는 [설계 9–57](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/docs/DESIGN.md#L9), [vercel.json 1–4](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/vercel.json#L1), [배포 문서 7–12](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/DEPLOY.md#L7). pgvector는 README의 향후 제안이며 현재 배포 구성으로 그리지 않았다.

## 6. 데이터 및 제어 흐름

### 6.1 사용자 요청과 Agent

```mermaid
flowchart LR
 U[사용자 예제 선택] --> P[BackendPanel]
 P --> C[POST events: user_id와 event_id]
 C --> M[FastAPI BackgroundTasks]
 M --> S[Service: 예제 사건 조회 및 상태 구성]
 S --> G[LangGraph]
 G --> R[판단 및 결과 저장]
 R --> V[상태 조회 화면]
```

근거: [프런트 호출 215–218](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/features/backend/client.ts#L215), [API 422–437](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L422), [사건 데이터 34–37](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/data.py#L34), [service 117–145](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L117).

### 6.2 이벤트 분기

```mermaid
flowchart TD
 E[예제 이벤트 ID] --> T{사건 종류}
 T -->|1 또는 2| C[compare → retry → extract]
 T -->|3| M[market]
 T -->|4| D[disclosure]
 T -->|5| S[stage]
 T -->|6| K[consistency]
 T -->|7| L[deadline]
 T -->|8| I[eve]
 C --> Q[search]
 D --> Q
 S --> Q
 I --> Q
 Q -->|근거 부족 등| H[HOLD 또는 종료]
 Q -->|진행| W[write]
 M --> A[조건부 승인]
 K --> A
 L --> A
 W -->|작성 성공| A
 W -->|출처 실패| H
```

각 단계의 조기 SILENT/HOLD 종료 분기는 가독성을 위해 생략했다. 실제 분기는 [graph 20–67](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/graph.py#L20)을 따른다.

### 6.3 승인 및 결과 처리

```mermaid
flowchart LR
 D[초안] --> I[interrupt와 체크포인트]
 I -->|거절| R[거절 종료]
 I -->|승인| C[최신 상태 및 승인 내용 재확인]
 C -->|무효 또는 불일치| X[발송 중단]
 C -->|통과| O[모의 발송함 기록]
```

[승인 코드 9–29](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L9), [저장 468–475](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L468). 모의 발송함은 실제 이메일 송신이 아니다. 이와 별개로 시연 키·설정에 따른 Slack 알림 코드와 자동 알림 경로가 있다 ([service 180–203](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L180)). 중복·동시성의 안전성은 후속 검토다.

## 7. 화면·기능별 구현 매트릭스

`Agent`는 그래프 호출을 뜻한다. `모델 코드`는 설정 시 모델을 호출하는 코드의 존재이며 실제 호출 증명이 아니다. 외부 작업은 네트워크 조회와 상태 변경을 구분한다. 모든 행은 정적 확인이며 LIVE 검증이 아니다.

| ID | 기능·URL | Frontend 위치 | Backend API | 데이터·구현 방식 | Agent | 외부 작업 | 증거·한계 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F01 | 데모 판단 `/demo` | [page 38–46](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/app/%28app%29/demo/page.tsx#L38) | 없음 | 고정 시나리오 브라우저 실행 | 아니오 | 없음 | CODE_VERIFIED; 모의 |
| F02 | 데모 실제 백엔드 `/demo` | [panel 80–90](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/components/agents/backend-panel.tsx#L80) | POST `/events` | 예제 ID·서버 데이터, 조건부 모델 코드 | 예 | 조건부 Slack; 발송함 기록 | CODE_VERIFIED; 실제 공고를 입력하지 않음 |
| F03 | 실제 공고 `/jobs` | [real-jobs 25–26, 70](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/components/jobs/real-jobs.tsx#L25) | Next `/api/real-jobs`, `/api/job-import` | 외부 공개 API 목록·본문 | 아니오 | 외부 API 읽기 | CODE_VERIFIED; 제공 회사·국가 범위 제한 |
| F04 | 자기소개서 `/studio/cover-letter` | [page 202–207](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/app/%28app%29/studio/cover-letter/page.tsx#L202) | `/ai/cover` | 모델 연동 코드·실패 대체 경로 | 아니오 | 조건부 모델 요청 | CODE_VERIFIED; 응답 품질 미검증 |
| F05 | 면접 연습 `/interview/practice` | [page 109–141](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/app/%28app%29/interview/practice/page.tsx#L109) | `/ai/questions`, `/ai/feedback` | 모델 연동 코드와 화면 fallback | 아니오 | 조건부 모델 요청 | CODE_VERIFIED; 실제 음성·품질 미검증 |
| F06 | 승인·결과 `/demo` 및 관련 카드 | [panel 21, 88](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/components/agents/backend-panel.tsx#L21) | `/runs/{id}/decision`, `/outbox` | 체크포인트 재개·모의 저장 | 예 | 조건부 Slack; 실제 메일 없음 | CODE_VERIFIED; 외부 발송과 구분 |
| F07 | 계정 경력 `/career/profile` 등 | [계정 API 204–220](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L204) | `/careers` | 계정별 서버 저장 코드; 게스트 예제 별도 | 상황별 | DB 쓰기 | CODE_VERIFIED; 프런트 연결·격리 전 범위 후속 확인 |
| F08 | 기업 공시 `/companies/[id]/disclosures` | [page](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/app/%28app%29/companies/%5Bid%5D/disclosures/page.tsx) | `/dart/{company}` | DART 연동 코드와 일부 가상 자료 | 아니오 | 조건부 외부 조회 | DOCUMENTED, CODE_VERIFIED; 공시 사건 그래프와 별도 경로 |

## 8. 사건 1~8 실행 구조 매핑

모든 그래프 사건은 확인한 `/events` 경로에서 `data/events.json`의 ID와 해당 예제 파일을 읽는다. 아래 트리거는 **설계상 상황과 수동 예제 재생**이다. 별도 스케줄 알림의 실제 채용 데이터 조회가 그래프 자동 실행으로 연결된다는 증거는 확인되지 않았다. 조건부 Slack은 F02와 동일한 별도 경로다.

| 사건 | 트리거·입력 | 확인한 처리·결과물 | 자동 실행·실제 행동 경계 |
| --- | --- | --- | --- |
| 1 공고 신규·변경 | 예제 공고 버전·지원 상태 | compare→retry→extract→search→write; 수정안 또는 면접 질문, 조건부 모델 | 수동 예제; 승인 후 모의 발송함 |
| 2 재도전 | 새 예제 공고·과거 탈락/철회 예제 | compare→retry→search→write; 전략서, 조건부 모델 | 수동 예제; 모의 발송함 |
| 3 공고 5건 | `MARKET_TREND`의 예제 window·경력 | market 규칙; 경력 순서 수정안 | 예제 재생; 별도 자동 알림이 결과물까지 만들지 않는다고 README 명시 |
| 4 공시 | 예제 공시·지원 상태 | disclosure→search→write; 면접 포인트, 조건부 모델 | 예제 재생; 실제 DART 화면 경로와 구분 |
| 5 서류 합격 | 예제 상태 변경·면접 정보 | stage→search→write; 면접 패키지, 조건부 모델 | 예제 재생; 모의 발송함 |
| 6 지원서 저장 | 예제 지원서·다른 지원서 | consistency 규칙; 수치 수정안 | 예제 재생; 승인해도 원본 파일을 고치지 않는다고 README 명시 |
| 7 마감 임박 | `DEADLINE_CHECK`, 예제 도착일·마감 | deadline 규칙; 체크리스트 | 예제 결과물; 별도 스케줄 알림 가능, 그래프 자동 생성은 미확인 |
| 8 면접 전날 | `INTERVIEW_EVE`, 예제 면접·공고 | eve→search→write의 규칙 브리핑 | 예제 결과물; 별도 스케줄 알림 가능, 그래프 자동 생성은 미확인 |

근거: [분기 27–65](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/graph.py#L27), [작성 43–79](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L43), [market 1–3](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/market.py#L1), [deadline 1–13](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/deadline.py#L1), [README 한계 322–333](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L322). 상세 동시성·보안은 후속 범위다.

## 9. 실제 구현과 시뮬레이션 구분

- 브라우저 `runScenario`는 로컬 시뮬레이션이다. 서버 `Service.execute`는 실제 그래프 코드지만 예제 사건을 사용한다. 모델 미설정 시 템플릿이며 설정 시 Deep Agents 호출 코드가 있다. 실 모델 수행은 기존 기록상 주장으로만 취급한다.
- 실제 공고 수집은 화면 분석과 별도 일일 알림에 사용되는 경로가 존재한다. `Service.start`는 입력 ID를 `data.events()`에서 조회하므로 이 엔드포인트에서 임의 실제 공고 본문을 그래프에 넘기는 경로는 확인되지 않았다. 전체 시스템에서 어떤 숨은 연결도 없다고 단정하지 않는다.
- `data/users`의 예제와 계정 경력 저장 기능은 구분한다. 데이터 격리·동의는 심층 검증 전이다. 승인 후 outbox와 별개인 Slack·Google 연동은 실제 외부 서비스 변경 가능 코드이므로 승인·권한 경계를 후속 조사한다.

## 10. 주요 기술적 강점 및 11. 한계·개선 권고

아래 각 Finding은 기준 SHA와 2절의 정적 검증법을 공통으로 갖는다. 라인 범위는 링크 텍스트에 명시한다. 우선순위는 해당 권고의 잠정 우선순위다.

- **AR-01 / A-01 / DOCUMENTED / P2 (강점):** PRD가 사용자·행동 억제·승인이라는 일관된 시나리오를 제시한다 ([PRD 54–75](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/docs/PRD.md#L54)). 영향: 평가 가능한 사용자 여정이 있다. 권고: 가설과 사용자 조사 지표를 연결한다.
- **AR-02 / A-02 / INFERRED, NOT_VERIFIED / P2:** 경력·이벤트·승인을 묶는 차별화 가설은 있으나 실제 사용자 가치·경쟁 우위의 검증 자료는 이번에 확인되지 않았다 ([README 17–30](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L17)). 영향: 상품성 단정 불가. 권고: 동의받은 사용자 조사와 비교 지표를 설계한다.
- **AR-03 / A-03 / CODE_VERIFIED, DOCUMENTED / P1:** 실제 공고 화면은 외부 조회, 그래프 시작은 예제 ID 조회다 ([real-jobs 25–26](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/components/jobs/real-jobs.tsx#L25), [service 99–101](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L99), [README 330–331](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L330)). 영향: 수집→자동 Agent 전체 연결을 주장할 수 없다. 권고: 입력 계약과 사용자 승인 하의 통합 경로를 설계한다.
- **AR-04 / A-04 / CODE_VERIFIED / P2 (강점):** 그래프 노드가 사건·검색·생성·승인을 분리하고 체크포인터를 주입받는다 ([graph 46–67](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/graph.py#L46)). 영향: 상태 전이 추적과 단위 검토가 가능하다. 권고: 그래프 계약과 경계별 검증을 유지한다.
- **AR-05 / A-04 / CODE_VERIFIED, INFERRED / P2:** 서비스 실행은 사건별 입력 구성과 예제 데이터, 저장소, 그래프를 결합한다 ([service 117–145](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L117)). 영향: 사건 추가 시 조정 코드 변경 범위가 커질 수 있다. 권고: 이벤트 공급자·입력 변환 계약을 분리하고 오류 경계를 문서화한다. 실제 부하·유지보수 비용은 미측정이다.
- **AR-06 / A-05 / DOCUMENTED, CODE_VERIFIED / P2:** 설정에 따른 SQLite·Postgres와 메모리 벡터 검색이 존재하고 pgvector는 계획으로 기술된다 ([service 41–76](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L41), [README 337–356](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L337)). 영향: 운영 지속성과 확장에 선택 근거가 필요하다. 권고: 사용자별 격리·인덱스 비용·검색 품질을 실험한다.
- **AR-07 / A-06 / CODE_VERIFIED / P2 (강점):** 한 데모 화면에서 로컬 시나리오와 서버 패널의 진입점이 분리된다 ([demo 38–56](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/app/%28app%29/demo/page.tsx#L38)). 영향: 동일 시연에서 두 경로를 비교할 수 있다. 권고: 화면별 데이터 출처와 생성 방식을 지속적으로 표시한다.
- **AR-08 / A-03,A-04 / CODE_VERIFIED / P1:** 승인 interrupt·재확인·outbox 저장이 존재한다 ([approval 9–29](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L9)). 영향: 승인과 행동 경계가 명시되지만 실제 이메일 발송 기능은 아니다. 권고: 향후 외부 행동을 추가할 때 멱등성·권한·승인 만료를 독립 검증한다.
- **AR-09 / A-03,A-05 / DOCUMENTED, CODE_VERIFIED / P1:** README는 공고 입력 형식·직무 제목 비교와 예제 기준 날짜 한계를 명시하며 compare는 제목 문자열을 비교한다 ([README 322–326](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L322), [compare 9–15](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/compare.py#L9)). 영향: 실제 공고 일반화는 미확인. 권고: 다양한 형식의 독립 가상 데이터와 날짜 경계로 평가한다.
- **AR-10 / A-03,A-05 / DOCUMENTED / P0:** README는 로그인 계정 세션이 로그아웃 후에도 만료되지 않는 한계를 명시한다 ([README 334–335](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L334)). 영향: 세션 수명 통제의 실서비스 위험 가능성. 권고: 서버 측 만료·철회 및 요청별 인증을 우선 검토한다. 실제 악용 가능성·범위는 검증하지 않았다.
- **AR-11 / A-03,A-05 / DOCUMENTED / P2:** 경로 목록의 오래된 목업 설명과 최신 README가 일부 다르다 ([ROUTES 6–16, 25](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/docs/ROUTES.md#L6), [README 329–331](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L329)). 영향: 조사자와 사용자가 구현 범위를 혼동할 수 있다. 권고: 라우트별 데이터·fallback·갱신일을 단일 표로 관리한다.

## 12. A-01~A-06 판정 및 근거

| ID | 판정 | 사유 |
| --- | --- | --- |
| A-01 | PARTIAL | 사용자 문제와 시나리오는 문서화되어 있으나 실제 유용성은 검증하지 못함. AR-01, AR-02. |
| A-02 | PARTIAL | 차별화 가설은 식별했으나 비교 서비스·사용자 실증 근거는 미확인. AR-02. |
| A-03 | PARTIAL | 주요 경로를 표본 대조했고 실제 공고→그래프 연결에 한계가 있으나 전체 화면·요구사항 전수와 실행은 미검증. AR-03, AR-08~11. |
| A-04 | PARTIAL | 주 경로·DB·Agent 연결을 정적 추적했으나 전체 외부 연동·오류·실행 경로를 전수 검증하지 않음. AR-04, AR-05, AR-08. |
| A-05 | PARTIAL | 선택된 구성과 일부 제약은 확인했으나 대안 대비 근거·성능은 미검증. AR-06, AR-09~11. |
| A-06 | PASS | 데모 화면의 브라우저 시나리오와 서버 패널 진입점 및 서버 예제 입력 경계를 코드에서 구분함. 실행·배포 검증을 뜻하지 않음. AR-07, AR-03. |

## 13. 후속 상세 조사 대상

- B: 검색기 자체 성능과 모델 재확인·보완 후 최종 성능 분리, pgvector 기대효과·데이터 격리.
- C: 체크포인트 재개, 서브에이전트의 실제 위임, 사용자 Memory의 저장·재기동 후 지속성.
- D: 승인 재확인·동시 실행·중복 처리의 원자성, 권한 및 외부 행동 통제.
- E: 기존 평가·독립 데이터의 분리와 재현 조건; 기존 PASS와 재실행 분리.
- F: 그래프·검색 보완·화면 모델 등 **전체 모델 호출**의 토큰·비용 계측 범위와 단일 호출 대비 효과.
- G: 세션·인가, 개인정보 삭제·보존·추적 동의, 외부 연동 권한 및 운영 장애 복구.
- H: 강의 자료 재사용, 독자 기여, 오픈소스 라이선스 및 외부 자료 출처. 교수자 제공 자료 없이는 단정 금지.

## 14. 미검증 사항

실 사용자 효용과 경쟁 서비스 비교, 전체 화면 전수, 모델 응답·비용, 실제 배포 및 자동 스케줄, 동시성, 데이터 격리, Slack·Google 실제 외부 행동, 테스트 재실행은 `NOT_VERIFIED`다. 기존 README 평가 숫자는 문서 기록으로만 취급한다. 별도 승인 없는 LIVE·유료 검증을 진행하지 않았다.

### 발표 자료 교차 검증 — ChatGPT Web 전달 결과 반영

교수자가 제공한 교차 검수 결과에 따르면 ChatGPT Web이 `Stable_Signal_01_설명서.pdf` 10페이지를 직접 확인했다. **로컬 Codex는 PDF를 열람하지 않았으며**, 아래 발표 주장·페이지 대응은 교수자가 전달한 ChatGPT Web 검수 결과를 출처로 삼는다. 로컬에서 확인한 Git 객체·기존 문서·코드와 구분하며 PDF와 표의 일치 자체는 로컬 직접 검증이 아니다. PDF는 저장소에 추가하지 않았다. 상태 `DOCUMENTED`는 기존 기록·전달된 검수 결과의 존재를 뜻하며 독립 재실행이나 LIVE 검증을 의미하지 않는다.

발표 기준 `636cd035b95f192c61a4bcb9c2239b87e1a06398`을 **발표 버전**, 조사 기준 `487e60ea872c2317e24a8f16321056b1ad7a67d0`을 **조사 버전**으로 구분한다. 링크의 SHA는 각각 명시했다. 발표자료 페이지별 결과는 ChatGPT Web 전달 내용을 반영하며, 코드·평가 자료는 관련 근거이고 발표 화면과 개별 실행이 동일하다는 증명은 아니다.

| 페이지 | 발표 주장 | 교차 검수 결과 및 기준 SHA 근거 | 상태·남은 확인 |
| --- | --- | --- | --- |
| 1 | AI 커리어 매니저 | 서비스 목적·방향 일치: [발표 버전 README](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/README.md#L17), [조사 버전 PRD](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/docs/PRD.md#L54) | DOCUMENTED; 사용자 유용성 미검증 |
| 2 | 능동적인 공고 변화 감지 | 실제 공고와 Agent 자동 실행 연결에 한계: [조사 버전 README](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L322), [service](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L99) | DOCUMENTED, CODE_VERIFIED; 자동 실행 전체 경로 미검증 |
| 3 | 약 90초 만에 수정안 생성 | 유사 사례 기록: [발표 버전 README R01](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/README.md#L201), [실행 기록](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/data/eval/execution_records.md) | DOCUMENTED; 발표 화면의 실행 ID 동일성 미확인, 재실행 없음 |
| 4 | 규칙 판단·AI 작성·사용자 승인 | [발표 버전 그래프](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/backend/app/graph.py#L46), [작성](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/backend/app/steps/write.py#L43), [승인](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/backend/app/steps/approval.py#L9) 구조와 일치 | DOCUMENTED, CODE_VERIFIED; 모델 경로는 설정 조건부 |
| 5 | 상황별 판단 30/30 | [발표 버전 README 평가](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/README.md#L215) 자체 기록과 일치 | DOCUMENTED; 독립 재실행 아님 |
| 6 | 64/64, 없는 경험 생성 0건 | [발표 버전 rag_live](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/data/eval/rag_live.md#L13) 기록과 일치; [기본 검색 Hit@3](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/README.md#L223)과 별도 지표 | DOCUMENTED; 검색기 자체 성능과 모델 보완 효과 후속 분석 |
| 7 | 팀장 1명·서브에이전트 3명 | [발표 버전 역할 문서](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/README.md#L134), [agent 구성](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/backend/app/steps/write.py#L355) | DOCUMENTED, CODE_VERIFIED; 역할별 권한·실제 위임 후속 검증 |
| 8 | 개인화·승인·거절 기억 | [조사 버전 입력 결합](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L133), [메모리 저장](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L280), [승인](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L9) 경로 존재 | DOCUMENTED, CODE_VERIFIED; 지속성·동시성 후속 검증 |
| 9 | 품질 향상·비용 절감 | [발표 버전 agent_quality](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/data/eval/agent_quality.md#L115) 기록과 일치 | DOCUMENTED; 비용 분모·품질·측정 범위 후속 검증 |
| 10 | 실행 기록 공개·한계 명시 | [발표 버전 README 실행 기록](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/README.md#L201), [알려진 한계](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/README.md#L322)와 조사 버전 범위는 위 8~9절 참조 | DOCUMENTED; 발표 SHA 표기는 전달 결과, 공개 Trace 실제 내용 미검증 |

**발표 버전 기존 평가 기록:** [agent_quality 표](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/data/eval/agent_quality.md#L115)는 품질 조건 충족 2/21→19/21, 다른 회사 모델의 블라인드 채점까지 모두 충족 18/21, 평균 토큰 141,000→106,000, 실행당 비용 $0.0176→$0.0149, 통과 결과물당 비용 $0.185→$0.016, 실행 시간 중앙값 77초→69초로 기록한다. 실행당 비용과 통과 결과물당 비용은 분모가 다르다. 이 수치들은 기존 기록이며 재실행·독립 검증 결과가 아니다.

[발표 버전 README 평가](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/README.md#L219)와 [rag_live 기록](https://github.com/darajeong/stable-signal/blob/636cd035b95f192c61a4bcb9c2239b87e1a06398/data/eval/rag_live.md#L13)은 기본 검색 Hit@3 9/20, 표현 변경 질문 32개 × 2회 64/64, 잘못된 근거 0/71, 정답 문단 70/72, 행동 판단 60/60 및 행동 사례 근거 일치 16/18을 기록한다. 서로 다른 데이터와 처리 단계를 합쳐 단일 검색 지표로 취급하지 않는다. 모든 값은 `DOCUMENTED`이며 재실행하지 않았다.

**커밋 선후와 변경 범위:** `git merge-base --is-ancestor`로 발표 기준 커밋이 조사 기준의 조상임을 확인했다. `git rev-list --count`는 두 커밋 사이 도달 가능한 추가 커밋 85개, `git diff --shortstat`는 221개 파일·5,914행 추가·1,450행 삭제를 표시했다 ([비교](https://github.com/darajeong/stable-signal/compare/636cd035b95f192c61a4bcb9c2239b87e1a06398...487e60ea872c2317e24a8f16321056b1ad7a67d0)). 실제 해커톤 제출 시각은 미확인으로, 발표 기준 시점의 구현과 그 후 변경을 구분하되 이를 일괄적으로 제출 후 개선으로 단정하지 않는다. 기존 STEP 03의 A-01~A-06 판정은 유지한다.

## 15. 종합 결론

정적 조사에서 예제 사건 기반 그래프, 선택적 모델 작성, 승인·모의 발송함과 실제 공고 조회라는 서로 다른 경계를 확인했다. 서비스 기획은 넓은 사용자 흐름을 제시하고 분리된 그래프·승인 설계가 교육적 검토 후보가 된다. 실제 사용자 가치와 전수 구현 품질·운영 안전성은 아직 판정할 수 없다. 발표 자료 페이지별 교차 검수 결과는 교수자 전달 내용으로 반영했으며, PDF를 로컬에서 직접 확인하거나 기존 실행을 재현하지는 않았다.
