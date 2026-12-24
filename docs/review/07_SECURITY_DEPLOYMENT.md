# STEP 09 — 보안·개인정보 및 배포 운영 정적 조사

## 1. 조사 개요

고정 조사 기준은 `487e60ea872c2317e24a8f16321056b1ad7a67d0`이며 아래 소스 링크도 이 SHA에 고정했다. STEP 03·05·06·08의 기존 정적 조사와 평가 기록을 재사용했다. 증거 분류는 DOCUMENTED(기록), CODE_VERIFIED(정적 코드 확인), INFERRED(코드에서 추론), NOT_VERIFIED(미검증)이다. 신규 테스트, 외부 서비스·운영 DB 접속, 공격, 개인정보 수집과 유료 호출은 하지 않았다. STEP 07 독립 테스트는 **BLOCKED_DEFERRED**, E-07은 **NOT_VERIFIED**다. 운영 적합성 인증과 법률 판단이 아니다. 범위는 G-01~G-09이며 H 영역 상세 비교는 보류한다.

## 2. 인증 및 인가

Supabase OAuth 인증 결과를 계정 세션 교환 시 서버에서 확인하고, 이후 요청은 자체 세션 ID로 처리한다. 게스트는 예제 사용자 범위로 제한한다. 화면 표시 제한과 서버 인가를 구분해야 한다. 전용 관리자 역할·관리자 권한 모델은 확인 범위에서 발견하지 못했으며 운영 DB 권한은 알 수 없다.

```mermaid
flowchart LR
 U[브라우저] -->|Supabase 로그인| S[Supabase Auth]
 S -->|토큰 교환| B[Backend 계정 세션 생성]
 B --> D[(세션 저장)]
 U -->|자체 세션 ID| A[API 세션 조회]
 A --> O[계정 또는 예제 사용자 확인]
 O --> Q[소유권 조건 조회 및 처리]
 Q --> U
```

### Authentication and Authorization Matrix

| API·기능 | 인증 | 인가 | 소유권 확인 | 근거 | 미검증 사항 |
|---|---|---|---|---|---|
| `/sessions`, `/health` | 공개 | 게스트 생성 또는 상태 응답 | 해당 없음 | [main 170–191](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L170-L191) | 배포 네트워크 제한 |
| `/sessions/account` | Supabase 토큰을 교환 시 검증 | 유효 사용자 ID | 계정 ID로 세션 | [auth 1–48](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/auth.py#L1-L48) | 실제 공급자 설정 |
| `/careers` | 자체 세션 | 계정 필요 | account ID 조건 | [main 104–139, 204–224](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L104-L139), [store 201–219](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L201-L219) | DB 정책의 독립 강제 |
| `/events`, `/state`, `/outbox`, `/memories` | 자체 세션 | 계정 ID 또는 허용 예제 사용자 | 세션·사용자 조건 | [main 347–437](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L347-L437), [store 276–299](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L276-L299) | 모든 경로·동시 요청 전수 |
| `/runs/{id}`·stream·decision | 자체 세션 | 해당 실행 세션 확인 | run의 session ID 대조 | [main 373–396](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L373-L396), [service 212–218](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L212-L218) | 경합 시나리오 |
| `/rag/match`, `/rag/ask` | 자체 세션 | 요청 제한 | 요청에 포함된 자료를 사용; 저장 자료 소유권 검증과 별개 | [main 255–272](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L255-L272) | 전송 자료 출처·효과 |
| 알림 watch·조회 | Demo Key | 키 보유 기준 | 개인별 인가와 별개 | [main 440–473](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L440-L473) | 실제 키 배포·접근 경계 |
| 예약 `/alerts/run`, `/reminders/run` | 코드상 세션 의존성 없음 | 호출 네트워크 경계 별도 확인 필요 | 배치 처리 | [main 474–477, 582–585](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L474-L477) | 실제 직접 노출·외부 인프라 통제 |
| Google 연결·캘린더 | 자체 세션 | 연결 소유자 기준 | 연결 레코드 owner | [main 480–537](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L480-L537) | 공급자 측 실제 권한·폐기 |

## 3. 세션 관리와 로그아웃

[store 226–243](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L226-L243)은 자체 세션 생성과 계정 세션 재사용을 구현한다. [요청 처리](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L104-L112)는 저장된 세션 존재를 확인하지만 해당 경로에서 Supabase 토큰 재검증·자체 만료 검사를 하지 않는다. [브라우저 로그아웃](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/features/backend/account.ts#L22-L40)은 로컬 정보를 제거하고 Supabase signOut을 시도하나 서버 자체 세션 폐기를 확인하지 못했다. 계정 세션은 지속 저장·재사용되므로 DB가 유지되면 재시작만으로 철회된다고 볼 수 없다. [README 한계](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L330-L335)와 일치한다. 재로그인 후 수명·전체 계정 삭제는 독립 검증하지 않았다. **SECURITY-001**.

## 4. 사용자 데이터 격리

```mermaid
flowchart TD
 F[Frontend 로컬 상태] --> A[API 세션 및 사용자 확인]
 A --> V[Service run 소유 세션 확인]
 V --> Q[사용자 또는 세션 조건 DB 질의]
 Q --> DB[(계정 자료 · 실행 · Memory)]
 V --> CP[(run ID 체크포인트)]
 V --> R[RAG 사용자 컨텍스트]
 R --> C[프로세스 임베딩 캐시]
 DB -. 독립 RLS 설정 미검증 .-> X[운영 DB 정책]
```

프로필·관심 공고·지원 상태의 브라우저 상태와 계정/세션 정보는 [frontend 저장](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/stores/data.ts#L322) 및 서버별 경로가 다르다. 경력은 account ID 질의, Memory·승인·모의 발송함·실행은 세션과 사용자 경로를 확인한다. 체크포인트는 [run ID thread](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L353-L359)이며 API run 소유 확인과 별개로 저장소 접근 정책은 미검증이다. [벡터 검색](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/vector_search.py#L40-L53)의 예제 사용자/공개 필터를 전체 계정 데이터 격리의 증거로 일반화할 수 없다. [요청 문서 임베딩 캐시](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L114-L142)는 프로세스 범위이며 사용자별 삭제 경로는 확인하지 못했다. ID 컬럼·기본키는 접근 통제가 아니다. README에 RLS 언급이 있지만 실제 정책 정의·적용 상태 및 DB 연결 권한은 확인하지 못했다. **SECURITY-002**.

## 5. 개인정보 생명주기

```mermaid
flowchart LR
 U[사용자 입력 또는 가상 예제] --> B[브라우저 저장]
 B --> API[Backend]
 API --> DB[(계정·세션 자료)]
 API --> M[모델 공급자 조건부 전달]
 API --> T[LangSmith 조건부 기록]
 API --> G[Google 연결 시 전달]
 API --> C[파생 임베딩 캐시]
 DB --> DEL[개별 삭제 또는 초기화]
 T -. 기존 기록 삭제 미검증 .-> DEL
 C -. 개별 제거 미검증 .-> DEL
```

### Data Privacy Matrix

| 데이터 유형 | 저장 위치 | 접근 범위 | 외부 전달 | 보존·삭제 | 위험 | 근거 |
|---|---|---|---|---|---|---|
| 로그인 식별·자체 세션 | 브라우저·DB | 세션 보유 요청 | Supabase 인증 교환 | 브라우저 삭제; 서버 철회 미확인 | 지속 세션 | [account 22–40](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/features/backend/account.ts#L22-L40) |
| 경력·이력·프로필 | 브라우저·계정 DB | 계정 경로 | 기능에 따라 모델 | 개별 경력 삭제; 전체 사본·백업 미검증 | 민감 내용 장기 잔존 | [main 204–224](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L204-L224) |
| Memory·지원 상태·실행·승인·outbox | 세션/사용자 DB·checkpoint | 세션·사용자 조건 | 모델·Trace 조건부 | 초기화 범위는 계정/게스트별 상이 | 전체 삭제 오인 | [store 263–299](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L263-L299) |
| 검색 자료·임베딩 | 요청·벡터 저장소·메모리 캐시 | 검색 경로별 상이 | 임베딩 공급자 설정 시 | 캐시 개별 삭제 미확인 | 파생자료 잔존 | [career_rag 114–142](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L114-L142) |
| Google 연결 정보 | 서버 DB | 연결 owner | Google OAuth/API | 로컬 삭제·원격 폐기 시도 | 원격 폐기 보장 미확인 | [google_link 70–134](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/google_link.py#L70-L134) |
| Trace·오류 | LangSmith 설정 시 | 공급자 설정에 의존 | 동의·게스트 여부에 따라 다름 | 철회 후 미래 실행; 기존 Trace 삭제 미검증 | 개인정보·식별자 잔존 | [service 339–350, 369–397](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L339-L350) |

[개인정보 안내](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/app/%28marketing%29/privacy/page.tsx#L39-L96)는 목적·처리·보존·요청을 설명한다. 명시된 기한이나 계정 삭제 요청 절차가 실제 이행됐는지는 확인하지 않았다. `reset`은 계정의 모든 자료 삭제와 같지 않다. 개인정보 최소화 문구가 일부 AI 작업에 존재하지만 전 경로 마스킹을 보장하지 않는다. 실제 사용자와 가상 예제 자료를 구분해야 하며 법률 검토는 별도다. **SECURITY-003**.

## 6. 비밀정보 관리

[.gitignore 33–42](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/.gitignore#L33-L42)는 환경 파일을 제외하고 예제만 허용한다. 예제는 공개 설정과 비밀을 구분하며 배포 문서는 환경변수와 Actions Secret 사용을 설명한다. Google 연결 토큰은 서버에서 암호화해 저장하는 코드가 있다. API 키, DB 자격, OAuth secret, Slack webhook, Demo Key, 암호화 관련 설정의 **실제 값은 열람·출력·유효성 확인하지 않았다**. 설정 방식만으로 이력 전체의 노출 부재, 운영 권한 분리, 로테이션이나 접근 통제를 보장할 수 없다. **SECURITY-004**.

## 7. Prompt Injection 대응

### Trust Boundary Matrix

| 입력·시스템 | 신뢰 수준 | 통제 방식 | 강제 여부 | 한계 | 개선 방향 |
|---|---|---|---|---|---|
| 외부 공고·기업 공시 | 비신뢰 | 자료 내 지시 무시 프롬프트 | 지시 기반 | 모델 준수 보장 아님 | 입력/명령 분리, 독립 평가 |
| 이력서·경력·질문·Memory | 사용자 제공 비신뢰 | 구조화 모델·크기 제한·소유자 경로 | 일부 코드 | 의미적 지시 차단은 미검증 | 스키마·소유권·출력 검증 |
| 중간 파일·도구 결과 | 비신뢰 파생물 | 역할 도구·쓰기 경로 정책 | 설정 존재 | 프레임워크 기본 도구와 강제력 미검증 | 버전 고정 및 격리 검증 |
| 작성 결과 | 모델 생성 | 출처 참조 검사·사용자 승인 | 일부 코드 | 인용 검사만으로 사실성·안전 보장 불가 | 근거 대조·승인 범위 명확화 |
| 외부 행동 | 권한 경계 | 모의 outbox 및 별도 서비스 | 경로별 상이 | 모든 외부 호출이 승인 뒤는 아님 | 행동별 최소 권한 및 감사 |

[write 232–257](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L232-L257)은 자료 속 지시를 따르지 말라고 명시한다. 이는 프롬프트 방어다. [출처 확인](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L517-L570)은 코드 통제이나 모든 위험한 내용이나 사실성을 판정하지 않는다. 공격 실행 없이 정적으로만 조사했다. **SECURITY-005**.

## 8. Agent 권한 및 외부 행동 통제

```mermaid
flowchart LR
 I[비신뢰 공고·자료·도구 결과] --> P[역할별 지시와 입력]
 P --> AG[Deep Agents]
 AG --> R[명시된 읽기 도구]
 AG --> F[역할별 파일 쓰기 정책 설정]
 AG --> V[서버 출처 검사]
 V --> H[사용자 승인 및 재확인]
 H --> O[(모의 outbox)]
 S[별도 Backend 서비스] --> E[Slack · Google 등 조건부 외부 호출]
```

[도구와 권한 설정](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L281-L285), [역할 구성](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L358-L455)에는 명시적 조회 도구와 역할별 파일 쓰기 제한이 있다. 읽기·기본 제공 도구·거부 우선순위·실행환경의 강제력은 별도 검증이 필요하다. 그래프 승인 이후의 outbox는 모의 발송이다. 다른 서비스의 Slack·Google 작업과 구분해야 한다. [승인 흐름](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L9-L29), 기존 STEP 06의 외부 행동 매트릭스를 참조한다. **SECURITY-005**.

## 9. 외부 서비스 연동

### External Integration Matrix

| 외부 서비스 | 호출 주체 | 권한 | 승인 | 데이터 전달 | 오류 처리 |
|---|---|---|---|---|---|
| Supabase Auth | Backend 교환 | 인증 설정·사용자 토큰 | 로그인 | 토큰·사용자 식별 | 실패 시 교환 거부; 실제 정책 미검증 |
| PostgreSQL/SQLite | Backend Store | DB 접속 권한 | 계정/세션 경로 | 사용자·실행 데이터 | 오류·백업 운영 전수 미검증 |
| Slack | 별도 Backend 알림 | webhook 설정 | 그래프 초안 승인과 별개 | 알림 내용 | 실패·재시도는 경로별 상이; 수신 미검증 |
| Google OAuth/Gmail/Calendar | 별도 Backend | 로그인 연결 및 메일·일정 범위 | 연결 동의, 기능별 사용자 요청/예약 | 연결 정보·이메일/일정 내용 | 연결 해제 시 로컬 삭제·원격 폐기 시도; 실패 가능 |
| OpenDART | Backend | API 키 | 기능 요청 | 기업 조회 정보 | 외부 오류 처리 존재 여부·상태는 경로별 확인 필요 |
| Greenhouse·Lever·Ashby | Frontend 서버 경로 | 공개 공고 API | 화면 조회 | 공고 조회 요청 | 사이트·형식별 처리 상이; 가용성 미검증 |
| 모델·임베딩 공급자 | Backend | 설정된 API 자격 | 기능 사용; Trace 동의와 별개 | 입력 문서·프롬프트 등 | fallback·예산은 경로별 상이 |
| LangSmith | Backend tracing | 설정된 추적 자격 | 계정 동의에 따라 내용 마스킹 | 실행 메타데이터·조건부 내용 | 실제 전송 및 보존 미검증 |

[Google 연결](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/google_link.py#L70-L134), [API 경로](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L480-L585), [실제 공고 설명](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L330-L331). 실제 외부 호출은 수행하지 않았다. **SECURITY-006**.

## 10. LangSmith 및 개인정보 보호

[마스킹 tracer](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L339-L350)는 계정이 동의하지 않고 tracing이 켜진 경우 사용하며 [client 처리](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L369-L397)는 입력·출력 및 오류 노출을 제한하는 의도다. 게스트·동의한 계정의 기록 경로와 구분해야 한다. 일부 메타데이터·계정 식별자는 남을 수 있다. 화면 RAG 일부는 tracing을 끈다. Trace 동의는 모델 공급자 전송 전체에 대한 차단 스위치가 아니다. 철회는 이후 실행에 적용된다고 안내하며 과거 기록 삭제, 실제 마스킹 효과, 공유 설정, 보존 기간은 확인하지 않았다. **SECURITY-003**.

## 11. 실제 공고 기반 서비스 한계

[README 322–331](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L322-L331)와 [service 99–101](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L99-L101)을 기존 STEP 03·05와 대조하면 실제 공고 조회·화면 분석과 예제 사건 ID 기반 그래프 진입은 구분된다. 실제 공고의 변경 감지→사용자 상태 매핑→경력 검색→생성→승인→외부 행동 전체 자동 연결은 입증되지 않았다. 형식 의존 추출, [직무명 비교](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/compare.py#L9-L15), [예제 날짜 기준](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/deadline.py#L1-L43)이 일반 공고의 마감·시간대·플랫폼별 차이·수정/삭제·버전 이력·잘못된 입력에 충분한지는 미검증이다. **SECURITY-008**.

## 12. 배포 아키텍처

```mermaid
flowchart LR
 U[사용자 브라우저] --> V[Vercel Frontend 설정]
 V --> P[Backend proxy 허용 경로]
 P --> R[Render Backend Docker 설정]
 R --> DB[(PostgreSQL 또는 SQLite 설정)]
 R --> SA[Supabase Auth]
 R --> X[외부 모델 · Google · Slack 등]
 GH[GitHub Actions 스케줄] --> R
 GH2[main 경로 변경 시 배포 workflow] --> R
 V -. 예약 wake 설정 .-> R
```

이는 저장소 설정과 문서 기반 구조다. [배포 문서](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/DEPLOY.md#L7-L76), [CORS·health](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L164-L172), [proxy 경로](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/app/api/backend/%5B...path%5D/route.ts#L23-L90), [Vercel cron](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/vercel.json#L1-L4) 참조. CORS는 서버 인가가 아니고 proxy 허용 목록만으로 Backend 직접 접근이 차단됐다고 볼 수 없다. health 응답은 DB·외부 의존성의 완전한 준비 상태 검사가 아니다. HTTPS 주소와 Docker 설정은 실제 TLS·가용성의 독립 증거가 아니다. 무료 서버 냉시작 시간은 문서상 기록이며 현재 실측이 아니다. SQLite 지속성은 배포 볼륨 구성에 의존한다. **SECURITY-007**.

## 13. 운영 안정성 및 장애 복구

### Deployment Readiness Matrix

| 운영 요구사항 | 현재 구현 | 검증 상태 | 미비 사항 | 우선순위 |
|---|---|---|---|---|
| 인증·철회 | 세션 조회, 브라우저 로그아웃 | CODE_VERIFIED | 서버 만료·폐기 | P0 |
| 사용자 격리 | API/질의 조건 | CODE_VERIFIED / NOT_VERIFIED | 실제 DB 정책·전 경로 검증 | P1 |
| 개인정보 보존·삭제 | 개별 삭제·안내 | CODE_VERIFIED / DOCUMENTED | 백업·캐시·Trace·계정 전체 | P1 |
| 요청·비용 상한 | 세션 횟수·토큰·일별 제한 | CODE_VERIFIED | 전체 예산·분산 한도·악용 방지 미확인 | P1 |
| 실행·복구 | 백그라운드 작업·재시작 복구 | CODE_VERIFIED | 다중 worker 소유권·중복 실행 미검증 | P1 |
| 상태·복원 | health·문서화된 배포 | CODE_VERIFIED / DOCUMENTED | 복원·rollback·모니터링 실제 검증 | P1 |
| 예약 실행 | Actions 예약·별도 endpoint | CODE_VERIFIED | endpoint 인증 및 중복 방지·직접 노출 | P1 |

[횟수 조건부 증가](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L254-L261), [프로세스별 일일 제한](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L439-L455), [재시작 복구](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L457-L465)를 확인했다. 기존 STEP 06·08은 부분 토큰 계측, 실행별 상태·중복 처리의 범위와 한계를 기록한다. 중앙 예산·전역 rate limit·내구성 queue·worker lease·백업 복원·timeout 및 retry의 전 경로 보장은 확인하지 않았다. 다중 worker 안전성을 주장하지 않는다. **SECURITY-007**.

## 14. 오픈소스 및 외부 자료 관리

고정 버전 저장소 추적 파일에서 루트 LICENSE 파일은 확인하지 못했다. 이는 사용 허가·법적 상태의 판정이 아니다. [README 기존 자산](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L304-L318)은 강의 실습 및 주요 프레임워크 출처를 기술한다. 공개 채용 API와 공시 출처는 기능 문서에 표기되어 있다. `package-lock.json`이 있으나 Python 직접 의존성 목록만으로 전이 의존성 전체 lock을 확인할 수 없다. 이미지·기타 자산별 라이선스와 전체 SBOM은 미검증이며 강의 원본 대비 기여는 H에서 별도로 다룬다. **SECURITY-009**.

## 15. 주요 기술적 강점

1. 자체 세션·계정/예제 구분과 주요 데이터 질의의 소유자 조건을 코드로 분리했다.
2. 출처 검사, 역할별 도구 설정과 승인·재확인을 결합해 경계를 설명할 수 있다.
3. 개인정보 안내와 Trace 동의·마스킹 경로를 명시했다.
4. 외부 공고와 예제 그래프, 모의 outbox와 외부 연동의 차이를 문서화했다.
5. 실행 횟수·부분 토큰 제한, 상태 복구와 배포 설정을 학습 가능한 형태로 구현했다.

## 16. 보안·운영 개선 권고

### Security and Privacy Findings Matrix

| Finding ID | 발견 사항 | 증거 유형 | 영향 | 개선 권고 | 우선순위 |
|---|---|---|---|---|---|
| SECURITY-001 | 서버 자체 세션의 로그아웃 폐기·만료 부재 | DOCUMENTED, CODE_VERIFIED | 잔존 세션 ID가 접근에 사용될 가능성; 사고 확인 아님 | 요청별 재검증 또는 만료·회전·서버 폐기 | P0 |
| SECURITY-002 | 사용자 조건과 실제 DB 정책의 증거 경계 | CODE_VERIFIED, NOT_VERIFIED | 전 계층 격리 보장 미입증 | DB 최소 권한·정책과 계층별 소유권 독립 검증 | P1 |
| SECURITY-003 | 동의·삭제의 적용 범위와 실제 보존 미확인 | DOCUMENTED, CODE_VERIFIED, NOT_VERIFIED | 백업·Trace·캐시 등 잔존 가능성 | 데이터 지도·전체 삭제/보존 절차·법률 검토 | P1 |
| SECURITY-004 | 비밀 설정과 운영 통제 검증의 차이 | CODE_VERIFIED, NOT_VERIFIED | 배포 비밀의 수명·접근권한 불명 | 비밀 저장소·최소 권한·교체 정책 | P1 |
| SECURITY-005 | 비신뢰 자료 지시와 Agent 권한 경계 | CODE_VERIFIED, INFERRED, NOT_VERIFIED | 프롬프트를 강제 권한으로 오인 가능 | 최소 권한 격리 및 방어 효과 검증 | P1 |
| SECURITY-006 | 외부 행동·예약 endpoint의 경로별 권한 차이 | CODE_VERIFIED, NOT_VERIFIED | 설정에 따른 외부 작업 및 노출 범위 불명 | 서비스 인증·호출자별 권한·중복 방지 | P1 |
| SECURITY-007 | 예산·복구·관측의 분산 운영 보장 미입증 | CODE_VERIFIED, NOT_VERIFIED | 장애 중 중복·비용·복원 지연 가능 | 전역 예산, durable queue, 복원 훈련 | P1 |
| SECURITY-008 | 실제 공고와 예제 그래프 연결 범위 제한 | DOCUMENTED, CODE_VERIFIED | 자동화 범위·실제 공고 일반화 오인 | 명시적 입력 계약 및 안전한 연결 검증 | P2 |
| SECURITY-009 | 라이선스·자료·의존성 전수 목록 미확인 | DOCUMENTED, NOT_VERIFIED | 재사용·업데이트 관리 불확실 | 출처 목록, 라이선스 검토, 재현 가능한 lock | P2 |

각 항목의 상세 근거와 범위는 위 절 및 아래와 같다. SHA는 모두 본 문서 §1 기준이다.

- **SECURITY-001 / G-02 / P0** — [main 104–112](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L104-L112), [account 22–40](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/features/backend/account.ts#L22-L40), [README 334–335](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L334-L335). 자체 ID를 가진 로그인 계정 세션에 영향을 줄 수 있다. 실제 노출이나 악용은 확인되지 않았다.
- **SECURITY-002 / G-01,G-05 / P1** — [store 201–219](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L201-L219), [README 350–356](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L350-L356). DB policy 부재를 단정하지 않는다.
- **SECURITY-003 / G-03 / P1** — [privacy 63–96](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/app/%28marketing%29/privacy/page.tsx#L63-L96), [store 263–273](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L263-L273), [service 339–350](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L339-L350).
- **SECURITY-004 / G-03,G-05 / P1** — [.gitignore 33–42](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/.gitignore#L33-L42), [deploy 59–69](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/DEPLOY.md#L59-L69). 비밀값이나 과거 유출 여부는 확인하지 않았다.
- **SECURITY-005 / G-04,G-05 / P1** — [write 232–257, 281–285, 358–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L232-L257). 프레임워크의 실제 실행 강제력은 미검증이다.
- **SECURITY-006 / G-05,G-06 / P1** — [main 450–477, 480–585](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L450-L477), [google_link 126–134](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/google_link.py#L126-L134). 인프라 실제 노출은 미검증이다.
- **SECURITY-007 / G-06,G-09 / P1** — [store 254–261, 457–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L457-L465), [career_rag 439–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L439-L455), [deploy 55–59](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/DEPLOY.md#L55-L59).
- **SECURITY-008 / G-07,G-08 / P2** — [README 322–331](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L322-L331), [service 99–101](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L99-L101).
- **SECURITY-009 / G-09 / P2** — [README 304–312](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L304-L312), [package-lock](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/package-lock.json), [Python requirements](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/requirements.txt). 라이선스 법률 결론은 보류한다.

## 17. 실서비스 전환 로드맵

```mermaid
flowchart LR
 A[교육용 프로토타입] --> B[통제된 데모]
 B --> C[제한된 테스트 사용자]
 C --> D[일반 사용자 서비스]
 D --> E[실제 외부 업무 Agent]
```

이는 **제안 단계**이며 현재 어느 단계의 운영 적합성을 인증하지 않는다.

### Production Readiness Roadmap

| 운영 단계 | 선행 조건 | 주요 검증 | 완료 기준 |
|---|---|---|---|
| 교육용 프로토타입 | 가상 자료·범위 명시 | 정적 추적·한계 설명 | 실제 사용자 정보 사용 주장 없음 |
| 통제된 데모 | 가상 계정·비밀 분리·외부 동작 통제 | 시연 경로와 비용 점검 | 범위·모의 동작 설명 |
| 제한된 테스트 사용자 | SECURITY-001 해결, 동의·삭제·DB 격리·운영 책임 | 승인된 독립 인증·프라이버시·복구 검증 | P0 해소 및 잔여 위험 승인 |
| 일반 사용자 대상 | 분산 제한·관측·백업·대응·법률 검토 | 다중 사용자·복원·부하·보안 검토 | 문서화된 운영 기준 충족 |
| 실제 외부 업무 Agent | 행동별 최소 권한·승인·철회·중복 방지 | 격리된 단계별 검증 및 사용자 통제 | 외부 행동마다 책임과 중단 절차 확인 |

## 18. 교육적 활용 가치

세션의 화면 로그아웃과 서버 폐기 차이, 프롬프트와 강제 권한 차이, 동의와 데이터 생명주기, 체크포인트와 소유권, 모의 행동과 실제 외부 행동의 차이를 학생과 함께 검토할 수 있다. 성능과 보안을 검증 기록과 구현 범위로 분리하는 실습에도 적합하다.

## 19. G-01~G-09 판정

PASS는 **정적 조사 목표의 충족**이며 보안 안전성 합격이 아니다. PARTIAL은 구현 전수·실행·운영 환경 확인이 남았음을 뜻한다.

| ID | 판정 | 이유 |
|---|---|---|
| G-01 | PARTIAL | 주요 인증·소유권 추적, DB 정책과 전 경로 미검증. SECURITY-002 |
| G-02 | PARTIAL | 자체 세션 공백 확인, 실제 철회 및 운영 검증 미실시. SECURITY-001 |
| G-03 | PARTIAL | 동의·마스킹·삭제 경로 확인, 실제 보존·비밀 운영 미검증. SECURITY-003/004 |
| G-04 | PARTIAL | 프롬프트·코드 통제 구분, 효과 미검증. SECURITY-005 |
| G-05 | PARTIAL | 명시 도구와 외부 서비스 경계 확인, 런타임 권한 미검증. SECURITY-002/005/006 |
| G-06 | PARTIAL | 설정·복구 코드 확인, 실제 장애·배포 미검증. SECURITY-006/007 |
| G-07 | PASS | 기존 증적과 코드로 실제 공고 분석과 예제 그래프 진입의 분리를 확인. SECURITY-008 |
| G-08 | PASS | README와 형식·제목·날짜 구현의 한계를 정적으로 대조. 일반화 성능은 미검증. SECURITY-008 |
| G-09 | PARTIAL | 단계별 선행 조건을 도출했으나 실서비스 적합성은 미확인. SECURITY-007/009 |

## 20. 미검증 사항

실제 보안 공격·침해·세션 악용, Supabase/RLS·배포 설정과 서비스 접근 경계, DB 암호화·백업·복원·삭제 이행, 계정 전체 탈퇴, 브라우저와 Trace의 실제 개인정보 잔존, 모델 공급자 보관 정책, Google 원격 폐기 결과, Agent 프레임워크 강제력, 다중 worker 동시성, 실제 공고 전 처리, 운영 비용·부하·알림·TLS는 독립 검증하지 않았다. 법적 준수 및 전체 라이선스 적합성도 판단하지 않는다. 외부 접근이 필요한 검증은 별도 승인된 후속 범위에서 수행한다. STEP 07은 BLOCKED_DEFERRED이고 E-07은 NOT_VERIFIED다.

## 21. 종합 결론

보안과 운영 경계를 학습할 수 있는 실질적 구현과 투명한 한계 문서가 있다. 다만 로그아웃 후 서버 자체 세션을 무효화하지 않는 구체적인 공백은 실제 사용자 정보 보호를 위한 P0 선행 과제다. 데이터 격리, 개인정보 삭제, 도구 권한 및 분산 운영은 정적 증거만으로 보장할 수 없으며 단계별 개선과 독립 검증이 필요하다. 본 결과는 조사 완료를 의미하며 보안 인증이나 상용 서비스 승인 판단이 아니다.
