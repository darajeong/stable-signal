# STEP 07 — 테스트 품질 및 평가 신뢰성 조사

## 1. 조사 개요

기준 커밋 `487e60ea872c2317e24a8f16321056b1ad7a67d0`에서 E-01~E-08을 정적으로 조사했다. 본문 링크는 별도 표시가 없으면 이 SHA다. STEP 03~06의 관련 증거를 재사용했고 발표 자료 5·6·9·10쪽은 교수자가 전달한 ChatGPT Web 교차 검수([STEP 03](01_SERVICE_ARCHITECTURE.md))를 사용했다. PDF·외부 Trace는 직접 확인하지 않았다. `DOCUMENTED`는 기존 기록, `CODE_VERIFIED`는 정적 코드 확인, `INFERRED`는 증거에 따른 해석, `NOT_VERIFIED`는 미확인이다. 기존 PASS는 재실행 PASS가 아니다. 독립 테스트는 최초 의존성 부족으로 차단되었고, STEP 07B에서 백엔드 설치 후에도 OS 수준 네트워크 격리 미확인과 프론트 설치 실패로 **BLOCKED**다. 교수자 지시에 따라 독립 실행을 보류하며 새 `TEST_VERIFIED`는 없다.

## 2. 전체 테스트 인벤토리

고정 트리의 `backend/tests/test_*.py` 46파일, `src/tests/**/*.test.ts` 74파일, `backend/evals/*.py` 12파일 중 `__init__.py`를 뺀 평가 스크립트 11파일을 파일 목록으로 확인했다. Python AST에서 `test_` 함수 정의 402개, 그중 `parametrize` 데코레이터가 직접 붙은 함수 34개를 셌다. 이는 **정적 함수 수**로 수집된 테스트 케이스 수가 아니다. 프론트의 `it`/`test` 호출 정규식 340개 역시 정적 표기 수로 `describe.each`, 동적 생성·다중 매개변수를 완전히 전개한 수가 아니다. 정확한 수집 케이스 수는 양쪽 모두 미확인이다. 중복 기능을 독립 테스트로 합산하거나 coverage 비율을 계산하지 않았다.

[pytest.ini](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/pytest.ini#L1)는 backend `tests`, [vitest.config.mts](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/vitest.config.mts#L1)는 `src/tests/**/*.test.ts`와 node 환경을 지정한다. [conftest](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/conftest.py#L1)는 모델·임베딩·LangSmith를 끄고 `tmp_path` SQLite fixture를 사용한다. 개별 테스트가 별도 환경이나 mock을 요구할 수 있으므로 공통 fixture만으로 모든 외부 접근이 차단된다고 가정하지 않는다. `test_postgres.py`는 명시 opt-in과 Postgres가 필요한 별도 통합 테스트다. 워크플로 3개는 일일 알림·예약 알림·Render 배포이며 조사한 목록에서 전용 테스트 CI workflow는 확인되지 않았다. E2E 전용 Playwright/Cypress 구성은 파일 검색상 확인되지 않았고, UI 통합이라는 이름의 [frontend-integration](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/tests/frontend-integration.test.ts#L1)은 가짜 localStorage를 이용한 Node 테스트다. 실제 브라우저·배포 E2E라고 볼 수 없다.

### Test Inventory Matrix

테스트 수는 각 파일의 정적 `test_` 함수 수다. 매개변수 확장 및 실행 수는 포함하지 않는다. 유형은 배타적 분류가 아니라 주요 목적이다.

| 영역 | 테스트 파일 | 테스트 유형 | 테스트 수 | 검증 대상 | 실행 조건 |
| --- | --- | --- | --- | --- | --- |
| 행동 | [test_action_cases.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_action_cases.py#L1) | scenario/regression | 2 함수, 데이터별 확장 | ACTION·SILENT·HOLD, 일부 출처 | fixture·임시 SQLite |
| 승인·동시성 | [test_safety.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_safety.py#L13) | integration/security/concurrency | 11 함수 | 재시작·동시 요청·세션·outbox | fixture·임시 SQLite |
| 승인 지문 | [test_run_events.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_run_events.py#L110) | integration/regression | 8 함수 | 지문·수정·발송 차단·로그 | fixture·임시 SQLite |
| Agent 도구 | [test_agent.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_agent.py#L1) | unit/integration | 7 함수 | fake 모델·도구 설정·쓰기 | 의존성·fake 모델 |
| Memory | [test_memory.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_memory.py#L21) | integration/regression | 11 함수 | 거절 기억·분리·mute·반영 | 임시 SQLite·일부 fake 모델 |
| 토큰·모델 | [test_model_roles.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_model_roles.py#L133) | unit/integration | 8 함수 | fake 토큰·역할·승격 | 임시 SQLite·fake 모델 |
| 검색 | [test_search_evidence.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_search_evidence.py#L13) | unit/regression | 13 함수 | 검색 결과·필터·예외 | 예제 자료, 키워드 |
| 결과물 검사 | [test_draft_check.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_draft_check.py#L1) | unit/integration | 16 함수 | 변경점·검사·수정 | fake 모델·fixture |
| 로그인 | [test_login.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_login.py#L1) | security/integration | 8 함수 | 모의 인증·계정 경력 | 외부 인증 mock |
| Postgres | [test_postgres.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_postgres.py#L1) | integration/recovery | 3 함수 | 스키마·재시작 | Postgres 및 명시 opt-in; 이번에는 금지 |
| 화면 통합 | [frontend-integration.test.ts](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/tests/frontend-integration.test.ts#L1) | Node integration/regression | 동적 확장, 정확 수 미수집 | 저장소·모의 승인·다중 탭 | Vitest·mock localStorage |
| 평가 | [backend/evals](https://github.com/darajeong/stable-signal/tree/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/evals) | scenario/performance/LLM/LIVE | 스크립트 11 | 검색·판단·결과물·지연 | 명령별 모델·키·배포 서버 필요 여부 다름 |

README의 [525 통과·3 건너뜀 및 화면 379 통과](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L232)는 팀이 기록한 전체 테스트 결과다. Postgres 3개는 opt-in 조건이다. 해당 두 숫자의 정확한 실행 시점·실행 SHA·전체 환경은 기록 행만으로 확인되지 않았다. [QA_REPORT](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/docs/QA_REPORT.md#L1)의 다른 수치는 다른 시점의 별도 기록이며 현재 수치와 합산하지 않는다.

## 3. 테스트 유형별 분석

Unit은 파서·규칙·출처 함수 등, integration은 FastAPI TestClient·SQLite·체크포인터, regression/scenario는 고정 사례의 행동 및 사유를 검증한다. Security는 세션 분리·출처·도구 설정 등 일부, concurrency는 같은 프로세스 ThreadPool 사례, performance는 평가 스크립트의 기존 지연·토큰 기록, LLM evaluation은 별도 모델 기반 스크립트다. LIVE 스크립트의 존재는 현재 실행·성공의 증거가 아니다. Postgres·실제 인증 공급자·실제 브라우저·네트워크 경계는 해당 목업/선택 테스트만으로 보장되지 않는다.

## 4. 기능별 테스트 커버리지

### Requirement-Test Traceability Matrix

| 기능 | 요구사항 | 관련 테스트 | Assertion | 검증 수준 | 검증 공백 |
| --- | --- | --- | --- | --- | --- |
| 인증·격리 | 타 세션 접근 차단 | [safety 91–111](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_safety.py#L91), [login](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_login.py#L1) | 401/404·다른 세션 빈 목록 | TestClient·모의 인증 | 실제 공급자·모든 테넌트 경로 미검증 |
| 중복·버전 | 중복 억제·새 버전 무효화 | [safety 39–64](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_safety.py#L39) | outbox 1건·상태·예외 | 단일 프로세스 thread | 다중 worker·중단 경계 |
| 행동 판단 | action·rule·일부 근거 | [action_cases 25–48](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_action_cases.py#L25) | 기대 action/rule·gold ref 부분집합 | 고정 예제·모델 없음 | 일반화·모든 조건의 의미 품질 |
| 검색·근거 | 사용자별 ref·top-k | [search_evidence 13–47](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_search_evidence.py#L13) | 점수 순서·k·사용자 접두어·예상 문단 | 단위·고정 입력 | 실제 임베딩·다양한 의미 반례 |
| 결과물·출처 | 가짜 출처 HOLD·형식 | [agent 28–60](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_agent.py#L28), [draft_check](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_draft_check.py#L1) | 상태·ref·출력 본문 | fake 모델·정해진 응답 | 실제 모델의 결과물 품질 |
| 승인·거절·지문 | 변경된 초안 발송 차단 | [run_events 112–148](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_run_events.py#L112) | 지문 저장, 불일치 실패, outbox 0, 거절 시 지문 없음 | 서버 checkpoint 조작 테스트 | 사용자가 본 화면 버전과 서버 승인 결합 |
| checkpoint·재시작 | 대기 재개·중단 정리 | [safety 13–35](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_safety.py#L13), [postgres 56–67](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_postgres.py#L56) | 재개 결과·outbox 수 | SQLite, 선택 Postgres | 강제 종료·부분 커밋·다중 worker |
| Memory | 거절 저장·적용·격리 | [memory 21–46, 81–84](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_memory.py#L21) | 사용자별 값·mute·fake 결과 | SQLite·fake 모델 | 재배포·실제 모델 일관성 |
| 예산·모델 오류 | 공유 토큰 상한·승격 | [model_roles 133–147](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_model_roles.py#L133) | 초과 후 실패·계량·남은 fake 응답 | fake 모델 | embedding·judge/finder 총액·실 공급자 |
| Agent 권한 | 허용 경로·금지 파일 | [agent 28–46, 90–110](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_agent.py#L28) | 미허용 파일 부재·등록된 tool/경로 | fake 모델·설정 캡처 | 기본 도구·권한 우선순위 전수 |
| 외부 연동 | 호출 형식·실패 처리 | [slack](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_slack.py#L1), [reminders](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_reminders.py#L1) | mock 결과·상태 | fake 클라이언트 | 실제 Slack/Google·전달 보장 |
| 화면 흐름 | 저장·중복 승인 | [frontend integration](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/tests/frontend-integration.test.ts#L50) | 상태·outbox·재로드 | Node·mock storage | 브라우저 렌더·실제 API E2E |

## 5. Assertion 품질

`safety`의 동시 클릭은 결과 상태와 outbox 1건을 함께 확인하며, 새 버전 테스트는 예외·무효·부작용 0건을 같이 검증한다. `run_events`는 checkpoint 초안을 바꿔 실패와 미발송을 검증하지만, UI에서 본 버전을 제출하지 않는 경계는 다루지 않는다. [agent](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_agent.py#L28)는 fake 모델에게 예정된 도구 호출을 제공하고 금지 파일 부재를 확인하나 실제 LLM의 자율적 위임·프레임워크 전체 권한을 증명하지 않는다. `test_roles_only_get_read_tools`는 agent 생성 함수를 mock해 **선언된 설정**을 확인한다.

[search_evidence](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_search_evidence.py#L13)의 `search_evidence == search_career`는 두 경로 간 호환성에는 유용하지만 공통 로직의 공통 오류를 잡는 독립 정답은 아니다. 결과 형식·정렬·k 확인만으로 의미 정확성은 보장되지 않는다. `test_action_cases`의 기대값은 사전에 작성된 JSON이지만 개발에도 사용되므로 별도의 숨겨진 독립 정답으로 단정할 수 없다. 골드 ref 부분집합 검사는 정답 하나가 포함돼도 다른 잘못된 ref가 추가될 가능성을 단독으로 배제하지 않는다. 조사한 핵심 예제에서 예외가 나도 무조건 PASS하는 assertion은 확인하지 못했으나 전체 테스트의 부재를 증명한 것은 아니다. 일부 helper·scenario 재사용은 중복일 수 있으나 맥락이 달라 동일 테스트라고 단정하지 않는다. 순서 의존성의 전체 검사는 미수행이다.

## 6. 정상·실패·경계 시나리오

### Harness Risk-Test Matrix

`TEST_GAP`은 이번 정적 표본에서 해당 위험의 **충분한** 독립 검증을 찾지 못한 항목이며 저장소 전체에 어떤 테스트도 없다고 단정하지 않는다.

| Finding ID | 기존 위험 | 관련 테스트 | 실제 보장 범위 | 미검증 사항 | 우선순위 |
| --- | --- | --- | --- | --- | --- |
| HARNESS-003 | 중복 이벤트·이전 버전 | [safety 39–64](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_safety.py#L39), [same_facts](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_same_facts.py#L1) | 단일 프로세스·예제 판정 | 선점 직후 종료·다중 worker | P1 |
| HARNESS-002 | 승인 대상 불일치 | [run_events 119–141](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_run_events.py#L119) | 서버 저장/체크포인트 불일치 차단 | TEST_GAP: stale UI 표시 버전 결합 | P1 |
| HARNESS-003 | 중복 승인·거절 | [safety 39–45](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_safety.py#L39), [memory 30–35](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_memory.py#L30) | 같은 프로세스의 승인·순차 기억 | 동시 승인 대 거절·다중 worker | P1 |
| HARNESS-004 | checkpoint·재시작 | [safety 13–35](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_safety.py#L13) | 정상 종료·재생성 및 수동 재실행 | 강제 종료·부분 저장 | P1 |
| AGENT-006 | Memory 저장·사용 | [memory 21–46, 81–84](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_memory.py#L21) | 가상 사용자 분리·fake 편집 | 실제 모델 준수·재배포 지속 | P2 |
| HARNESS-006 | 토큰 초과 | [model_roles 133–147](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_model_roles.py#L133) | fake 역할 공유 합산·초과 후 중단 | TEST_GAP: embedding·judge 포함 전체 비용 | P1 |
| HARNESS-005 | 출력 검사 실패·모델 재시도 | [draft_check](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_draft_check.py#L1), [model_roles](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_model_roles.py#L69) | 예제·fake 결과별 상태 | 실제 공급자 오류·전 범위 장애 | P1 |
| HARNESS-001 | 파일 권한 | [agent 28–46, 90–110](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_agent.py#L28) | 한 경로 금지 파일 부재·정의 | TEST_GAP: 기본 도구·권한 조합 전수 | P1 |
| RAG-006 | 잘못된 근거·없는 경험·숫자 | [evidence_rules tests](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_evidence_rules.py#L1), [site_ai](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_site_ai.py#L1) | 규칙과 fake 응답 사례 | 실제 생성물·의미적 일반화 | P1 |

## 7. Golden Dataset

### Golden Dataset Matrix

8개는 주요 평가 자산의 **논리적 묶음**이며 Agent 품질 7사례는 다른 파일의 사례를 재사용하므로 전체 고유 사례 수를 더하지 않는다. 정답 확정 시점·사람 검수·작성 모델은기록이 명시한 범위만 기술한다.

| 데이터셋 | 고유 문항 | 반복 | 정답 출처 | 독립성 | 대표성 | 한계 |
| --- | --- | --- | --- | --- | --- | --- |
| [행동 사례](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/action_cases.jsonl) | 30, 4명, 이벤트 ID 21종 | 테스트·평가별 다름 | expected action/rule·일부 ref | 개발·회귀에 재사용 | 10 ACTION/11 SILENT/9 HOLD, 사건 1~8 | 작성·확정·인간 검수 이력 전체 미확인 |
| [시나리오](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/scenarios.json) | 7, 예제 사용자 1명 | 실행별 | 단계·기대 상태 | 행동 사례와 관련 | 정상·중복·정정·승인 등 | 독립 사용자·실제 환경 아님 |
| [retrieval_questions](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/retrieval_questions.jsonl) | 20, 3명 | 비교 방법별 | 문항별 gold ref·인용 | 개발·여러 평가에 재사용 | 가상 경력 검색 | 정답 작성자·인간 검수 전부 미확인 |
| [posting_questions](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/posting_questions.jsonl) | 7, 사용자 ID 1종 | 방법별 | 공고 버전·gold ref·quote | 예제 공고 중심 | 버전 구분 | 실제 공고 다양성 미확인 |
| [evidence_questions](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/evidence_questions.jsonl) | 280, 4명; dev 56, confirm 40, confirm2 40, indep 각 48 | 실험별; 일부 재측정 | has·gold; [설명](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/evidence_rules.md#L11) | confirm은 결과 본 뒤 dev로 전환; indep는 다른 모델 작성이라고 기록 | 없는/있는 경험 반례 | 같은 가상 경력·재사용; 사람 검수 전부 미확인, indep2 1개 제외 |
| [career_rag](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/career_rag.json) | A 검색20·요건26·질문12, B 검색12·요건20·질문8; 가상 2명 | 판단·답변 3회 | 결과 전 정답 작성 기록 | A로 개선, B는 보고도 고치지 않았다고 기록 | 마케팅·백엔드 가상 경력 | 외부 실사용자 아님; 인간 검수 미확인 |
| [rag_live](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.json) | match 26, ask 20, 도구 28; 표현 변경 32는 career_rag 검색 재사용 | 주요 2회 | 결과 보기 전 팀 작성 정답 기록 | 개발 팀 작성, 일부 반복 사용 | 가상 경력·표현 변경 | 완전 독립 세트 아님 ([기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L9)) |
| [Agent 품질](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/evals/agent_quality.py#L41) | 7 사례, 가상 사용자 3명 | 3회=21 실행 | 기존 행동 사례 6개+D01; 품질 규칙·모델 채점 | 같은 사례로 개발·반복 개선 | 작성 필요한 사건 위주 | 21개 독립 시나리오 아님; 인간 평가 미확인 |

## 8. 평가 데이터 독립성

[evidence_rules 11–24, 48–56](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/evidence_rules.md#L11)은 confirm 실패를 본 뒤 개발 세트로 돌리고 새 confirm2를 고정했다고 설명한다. indep 문항은 다른 모델 작성이라고 명시하지만 동일 가상 경력에 기반한다. [rag_live 15–18, 37–54](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L15)는 32개 표현 변경 질문이 과거 검색 문항이며 실패를 본 후 프롬프트를 수정했다고 기록한다. [agent_quality 98–112](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L98)도 같은 7사례를 보고 개선했다.

Git 경로 이력에서는 evidence 파일이 `c40ba26`·`f738a75`·`ce9d745`·`22fa87f`를 거쳐 확장됐고 career_rag/rag_live는 `032787a`·`2658102`·`30c0601` 관련 변경이 확인된다. 이는 데이터·평가 코드가 발전한 이력이지 정답 확정 이후 모든 변경의 의도나 개별 라벨 오염을 증명하지 않는다. 재사용·개발 후 평가의 독립성 문제와 의도적 평가 조작을 구분한다. 독립 외부 평가자·전 문항 인간 검수 여부는 미확인이다.

## 9. RAG 평가 신뢰성

STEP 04의 구분을 유지한다. 9/20은 12/19 기본 그래프 Hit@3 기록, 12/20은 12/18 안전판 hybrid+문단 보강, 64/64는 32개 표현 변경 질문을 두 번 한 최종 응답 평가다. 검색 누락을 모델 재확인·fallback이 보완한 수치와 검색기만의 Hit@3을 합치지 않는다. `rag_live.md`의 0/71·70/72는 서로 다른 부정/긍정 문항 묶음을 같은 설정으로 다시 측정한 기록이다 ([rag_live 20–31](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L20)).

### Evaluation Reliability Matrix

| 성과 주장 | 평가 지표 | 분모 | 기존 결과 | 증거 분류 | 신뢰성 | 한계 |
| --- | --- | --- | --- | --- | --- | --- |
| 기본 검색 | Hit@3 gold 문단 포함 | 20 고유 질의, 12/19 | 9/20 | DOCUMENTED | 고정 예제 재현 가능성 검토 대상 | 실제 재실행·정확 SHA 미확인; [README](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L223) |
| hybrid+확장 | Hit@3 | 같은 20, 12/18 | 12/20 | DOCUMENTED | 비교 기록 존재 | 이전 구현·개발 자료 재사용; [비교](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/search_comparison.md#L10) |
| 표현 변경 | 정답 응답·출처 | 32 고유×2회 | 64/64 | DOCUMENTED | 평가 기준 기록 | 기존 문항 재사용·가상 자료; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L9) |
| 잘못된 근거 | 없는 경험의 허위 근거 | 71 부정 문항 | 0/71 | DOCUMENTED | 3묶음 별 결과 기록 | 재측정, 모델 보완 포함; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L20) |
| 정답 문단 | gold ref 포함 | 72 긍정 문항 | 70/72 | DOCUMENTED | 부정과 별도 분모 | 같은 재사용 묶음·미검증; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L24) |
| 행동 판단 | action·rule | 30 사례×1 또는 ×2 | 30/30·60/60 | DOCUMENTED | gold action 명시 | 60회는 60개 독립 사례 아님; [README](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L219) |
| 행동 근거 | ACTION의 정답 ref | 9 사례×2회 | 16/18 | DOCUMENTED | 실패 사례 기록 | 같은 A04 오류 2회; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L33) |
| 결과물 품질 | 7조건 모두 | 7 사례×3회 | 2/21→19/21 | DOCUMENTED | 전후와 조건 기록 | 동일 사례 개선·LLM 채점; [품질](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L114) |
| 양쪽 채점·완료 | 두 채점 모두 / 완료 | 7 사례×3회 | 18/21 / 12/21→21/21 | DOCUMENTED | 기준과 분모 명시 | 반복 실행은 독립 사례가 아님; [품질](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L120) |

독립 문항 `indep`의 기록은 없는 경험에 잘못된 근거 9/24로, 사전에 정한 8/24 이하 기준에 한 건 미달했다고 명시한다. 다른 모델 작성 문항이더라도 동일 가상 경력에 기반한 결과이며, 검수자가 재실행하지 않았다 ([evidence_rules 90–108](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/evidence_rules.md#L90)).

## 10. Agent 판단 평가

행동 30사례는 규칙 번호와 결과를 비교하고 일부 ACTION에서 gold 출처를 검사한다. 60/60은 같은 사례 두 회의 결과이며 16/18은 그중 경력 근거가 있는 ACTION 평가다. [rag_live 33–35](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L33)는 한 사례의 반복된 잘못된 문단을 명시한다. 100% 판단 기록은 실제 사용자 전 범위의 정확성을 보장하지 않는다.

## 11. 결과물 품질 평가

[agent_quality 8–31](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L8)은 7개 사례, 필수 조건 7개(완료, 꾸민 문장, 없는 숫자, 내부 작업 이름, 필수 요건 누락, 형식, 공고 변경 반영)를 정의한다. 19/21은 동일 7사례×3회에 대한 최종 조건 충족 실행 수, 21/21은 완료 수다. 두 값은 서로 다른 지표다. [agent_quality 코드](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/evals/agent_quality.py#L41)는 대상 사례를 정한다. 실제 실행·평가 데이터의 각 시점 정확한 SHA는 일부 기록에 없어 추정하지 않는다.

## 12. LLM-as-a-Judge

같은 모델 계열 luna가 생성 및 다른 프롬프트의 문장 평가를 수행해 상관된 편향 가능성이 있다. 기록은 최종 채점기를 문장마다 세 번 호출하고 2회 이상 판정을 사용했으며 반복 채점 시 ±1 실행 변동을 보고한다. Claude는 설정을 가린 블라인드 보조 평가로 최종 20/21 문제 없음, luna 조건 19/21, 둘 다 통과 18/21이다. 각 채점기가 다른 오류를 놓친 사례도 명시된다 ([agent_quality 114–172](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L114)). 블라인드는 결과물 설정을 가린 것이며 데이터·개발 전체가 외부 독립 검증됐음을 뜻하지 않는다. 채점 프롬프트는 [agent_quality.py](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/evals/agent_quality.py#L1)의 평가 흐름과 함께 확인 대상이다. 인간 채점 참여·모델 채점 전체 비용은 미확인이다.

## 13. Harness 개선 실험 신뢰성

STEP 06의 전후 비교를 재사용한다. 프롬프트·도구 호출·역할 작업 방식·서버 검사·수정·재시도·입력 범위가 함께 변했고, 검사 끔 비교는 일부 조합만 분리한다. 추론 강도 비교가 있으나 채점 변동과 표본이 작다. 역할 분리 하나만의 인과효과는 확인할 수 없다. 7사례가 반복 개발에 사용되므로 사전 고정된 새로운 데이터로 ablation이 필요하다. 기존 수치는 모두 DOCUMENTED다.

## 14. 선별 오프라인 테스트 실행 결과

### STEP 07B 환경 구성 및 격리 확인

- 기준 소스 `487e60ea872c2317e24a8f16321056b1ad7a67d0`의 **추적 파일만** 검토 저장소 밖의 전용 임시 디렉터리에 `git archive`로 추출했다. 기존 `.env`는 포함하지 않았으며 `.env.example`만 존재했다. Python 3.12.10 가상환경을 만들고 고정 `backend/requirements.txt`로 설치 1회 성공, `pip check`는 `No broken requirements found`로 종료 코드 0이었다. 주요 설치 버전은 deepagents 0.7.49, langgraph 1.3.3, langchain 1.6.0, fastapi 0.168.0, pytest 9.2.0, sqlalchemy 2.1.10이다. 설치는 패키지 저장소 네트워크와 캐시를 사용했다. 요청 건수는 계측하지 않았다.
- Node v24.19.0, npm 11.17.0과 lockfile을 확인했다. `npm ci --ignore-scripts --no-audit --no-fund`는 1회 시도했으나 격리 설정의 user/global config가 동일 경로로 해석되는 오류로 설치 시작 전에 실패했다. 지정된 1회 제한에 따라 재시도하지 않았다. 의존성 파일은 수정하지 않았다.
- 시험용 별도 프로세스는 상위 환경을 허용 목록으로 재구성하여 인증정보·DB 주소를 전달하지 않고 지정된 모델·추적·Slack 비활성값을 설정하도록 준비했다. SQLite 접속은 격리 디렉터리 또는 `:memory:`만 허용하도록 Python audit hook을 준비했다. 자체 점검에서 Python 수준 네트워크·자식 프로세스·외부 SQLite 경로 차단을 확인했다. 이 자체 점검은 테스트 수집·실행이 아니다.
- **차단 사유:** Python audit hook은 CPython 감사 이벤트를 통과하지 않는 네이티브 코드의 직접 네트워크 접근까지 운영체제 수준으로 보장하지 않는다. 현재 프로세스는 관리자 권한이 없고 사용 가능한 WSL 배포판도 확인되지 않아 OS 수준의 외부 네트워크 차단을 확보하지 못했다. 따라서 지시된 중단 조건에 따라 테스트 import·수집 및 실행을 하지 않았다. 임시 DB에 대한 실제 테스트 접속도 없었다. 테스트 단계 외부 API 호출은 0회다.

### Independent Execution Matrix

| 실행 ID | 실행 명령 | PASS | FAIL | ERROR | SKIP | 실행 시간 | 증거 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| IE-00 | STEP 07: 수집 전 환경 확인 | 0 | 0 | 0 | 0 | 해당 없음 | 기존 환경 의존성 부재로 미실행 |
| IE-01 | STEP 07B: 테스트 명령 없음 | 0 | 0 | 0 | 0 | 해당 없음 | backend 설치 성공·pip check 통과, OS 수준 네트워크 격리 미확인으로 미실행; frontend 설치 실패 |

0은 미실행 집계이며 PASS 또는 SKIP으로 간주하지 않는다. Backend·Frontend 수집 건수는 모두 미확인이다. 기존 함수 정의 수·정적 프론트 호출 표기는 수집 건수가 아니다. Python 수준 차단 자체 점검과 `pip check`는 테스트 결과가 아니다.

교수자 지시에 따라 추가 환경 구축과 독립 실행을 보류한다. 향후 별도 지시 시에는 네트워크가 OS/컨테이너 수준으로 차단된 승인된 격리 환경, 임시 SQLite 및 무인증 환경에서 후보 파일을 수집·선별 실행한다. 프론트는 npm 설정 오류를 수정한 **새 승인 범위**에서 설치를 재시도해야 한다. 테스트·패키지·소스 변경은 하지 않았다.

## 15. 기존 기록과 독립 재실행 결과 비교

| 범위 | 학생 팀 기록 | 검수자 독립 결과 | 해석 |
| --- | --- | --- | --- |
| backend 전체 | README 525 PASS, 3 SKIP | BLOCKED, 수집·실행 없음 | 설치 성공은 테스트 PASS가 아님 |
| frontend 전체 | README 379 PASS | BLOCKED, 설치 실패 | 정적 호출 표기와 실행 수 비교 불가 |
| 30 행동 사례 | 30/30 기록 | BLOCKED, 미실행 | 기존 기록은 DOCUMENTED |
| 결과물 7×3 | 19/21, 양 채점 18/21 | 미실행: 유료 모델 호출 금지 | 기존 기록은 DOCUMENTED |

STEP 07의 EVAL-002 및 E-07은 독립 재실행 증거가 확보되지 않아 그대로 유지한다. EVAL-001·005·006·008의 assertion은 여전히 코드상 조사이며 새 TEST_VERIFIED를 부여하지 않는다.

## 16. 주요 기술적 강점

EVAL-001의 상태·부작용 검증, EVAL-003의 데이터 분리 시도와 실패 기록, EVAL-004의 복수 채점기 차이 공개, EVAL-006의 fixture 기반 격리는 교육적 근거가 된다. 이들은 테스트 코드·기록의 확인이며 이번 테스트 통과를 뜻하지 않는다.

## 17. 테스트 공백 및 개선 권고

### Test Gap Matrix

| Gap ID | 미검증 기능 | 위험 | 권장 테스트 | 실행 환경 | 우선순위 |
| --- | --- | --- | --- | --- | --- |
| GAP-01 | 화면에 표시된 승인 버전과 서버 결합 | stale 화면 승인 가능성 | 표시 버전 변경·승인 충돌 검증 | mock UI·격리 SQLite | P1 |
| GAP-02 | 선점/상태/outbox 경계의 강제 종료 | 잔류 선점·상태 불일치 | 각 경계 fault injection·복구 | 격리 Postgres·별도 승인 | P1 |
| GAP-03 | 다중 worker·동시 승인/거절 | 상태 충돌·중복 부작용 | 다중 프로세스·동시 부작용 검증 | 격리 DB·mock 전송 | P1 |
| GAP-04 | 전체 모델·임베딩 예산 | 일부 비용 누락 | mock 호출별 계측·한도 초과 | 오프라인 fake 모델 | P1 |
| GAP-05 | 실제 기본 도구·권한 조합 | 설정과 강제력 차이 | 권한/거절 조합 테스트 | 격리 sandbox·가상 자료 | P1 |
| GAP-06 | 독립 gold 및 최종 주장 지지 | 재사용 데이터 일반화 한계 | 숨김 데이터·인간 블라인드 채점 | 가상 독립 데이터, 모델 비용 승인 별도 | P1 |
| GAP-07 | 실제 브라우저 E2E | UI와 서버 경계 결함 | 승인·표시·재시작 흐름 | 격리 로컬 시스템 | P2 |
| GAP-08 | Trace 동의 철회·과거 기록 | 개인정보 처리 범위 불명 | mock trace·보존 삭제 검증 | 격리 환경 | P1 |

모든 발견의 기준 SHA는 1절, 검증 방법은 정적 파일·기존 증적 대조다.

- **EVAL-001 / E-01,E-02,E-06 / CODE_VERIFIED / P2 (강점):** 상태·부작용 0/1·재시작 검증이 있다 ([safety 13–64](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_safety.py#L13)). 영향: 단순 상태 코드보다 강한 계약을 표현한다. 권고: 다중 프로세스·장애 경계로 확장한다.
- **EVAL-002 / E-01,E-07 / CODE_VERIFIED, NOT_VERIFIED / P1:** 함수 정의 수와 문서의 PASS 수는 서로 다른 집계이며 최초에는 의존성 부재로 차단되었고, 이후 백엔드 의존성 설치 성공에도 OS 네트워크 격리 미확인 및 프론트 설치 실패로 수집·재실행은 BLOCKED다 ([conftest 1–18](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/conftest.py#L1), [README 232–233](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L232)). 영향: 현재 커밋의 통과 수 미확인. 권고: 승인된 오프라인 환경에서 수집·선별 실행한다.
- **EVAL-003 / E-03,E-04,E-08 / DOCUMENTED / P1 (강점과 한계):** 데이터 분할·실패 후 dev 편입·다른 모델 작성 시험지를 기록한다 ([evidence_rules 11–24, 48–56](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/evidence_rules.md#L11)). 영향: 개발 과정은 추적되나 동일 가상 경력·반복 사용으로 독립성 한계가 있다. 권고: 사전 동결 외부 holdout과 변경 이력을 보존한다.
- **EVAL-004 / E-05,E-08 / DOCUMENTED / P1 (강점과 한계):** 두 모델 블라인드 채점과 의견 불일치를 공개한다 ([agent_quality 147–172](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L147)). 영향: 단일 채점기의 누락을 볼 수 있으나 전체 평가의 외부 독립성이나 인간 검수는 증명되지 않는다. 권고: 인간 블라인드 표본과 채점자 간 일치도를 측정한다.
- **EVAL-005 / E-05,E-06 / CODE_VERIFIED, INFERRED / P1:** 일부 테스트는 같은 검색 경로 간 동등성·형식·gold 부분집합을 검증한다 ([search_evidence 13–27](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_search_evidence.py#L13), [action_cases 38–48](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_action_cases.py#L38)). 영향: 공통 오류·추가 잘못된 근거는 놓칠 수 있다. 권고: 독립 기대값과 부정 assertion을 보강한다.
- **EVAL-006 / E-02,E-06 / CODE_VERIFIED / P1 (강점과 한계):** fake 모델·임시 SQLite로 토큰·권한·상태를 정밀 통제한다 ([model_roles 133–147](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_model_roles.py#L133), [agent 28–46](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_agent.py#L28)). 영향: 재현성에는 유리하지만 실제 공급자·의미 품질은 미검증. 권고: mock 계약과 별도 승인된 통합 평가를 분리한다.
- **EVAL-007 / E-04,E-05 / DOCUMENTED, INFERRED / P1:** 32문항×2와 7사례×3은 독립 문항 64·21개가 아니며 개발에 반복 사용됐다 ([rag_live 13–18](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L13), [agent_quality 98–118](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L98)). 영향: 결과의 일반화 범위가 좁다. 권고: 고유 사례 수와 반복 수를 따로 보고한다.
- **EVAL-008 / E-02,E-06 / CODE_VERIFIED, NOT_VERIFIED / P1:** 지문 불일치 테스트는 서버 checkpoint 변경을 검증하나 UI 표시 버전은 승인 요청에 포함되지 않는다 ([test_run_events 127–141](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/tests/test_run_events.py#L127), [client 243–247](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/features/backend/client.ts#L243)). 영향: 해당 표시·승인 결합은 테스트 증거로 보장할 수 없다. 권고: GAP-01을 추가한다.

## 18. 교육적 활용 가치

테스트 개수와 assertion 보장 범위, 상태 변화와 부작용 0건 확인, mock의 장단점, 개발/확인/독립 데이터와 데이터 재사용, LLM 채점자 불일치, 사례 수와 반복 수의 차이를 실제 코드와 연결해 교육할 수 있다. 강의 자료와 독자성 비교는 H 영역이다.

## 19. E-01~E-08 판정

| ID | 판정 | 사유 |
| --- | --- | --- |
| E-01 | PARTIAL | 파일·구성 조사, 정확한 수집 건수와 실제 E2E는 미확인. EVAL-002 |
| E-02 | PARTIAL | 정상·실패·동시성 테스트 표본 확인, 장애 경계 미실행. EVAL-001/008 |
| E-03 | PARTIAL | 주요 데이터 8묶음과 크기·출처 확인, 인간 검수·대표성 미확인. EVAL-003 |
| E-04 | PARTIAL | 공개된 분리·재사용과 경로 이력 확인, 전 라벨 확정 후 변경·독립성 미확인. EVAL-003/007 |
| E-05 | PARTIAL | 분모·반복·모델·기록 구분, 실험 SHA·재현성 일부 미확인. EVAL-004/007 |
| E-06 | PARTIAL | 주요 assertion·mock 한계 검토, 전체 테스트 전수 미검증. EVAL-001/005/006 |
| E-07 | NOT_VERIFIED | 기존 기록은 확인했으나 독립 재실행 불가. EVAL-002 |
| E-08 | PARTIAL | 독립 묶음·미달·실패 기록 확인, 외부 독립성·재실행 미검증. EVAL-003/004 |

## 20. 미검증 사항

실제 테스트 수집·실행, OS 수준 네트워크 격리, 프론트 의존성 설치, 실제 사용자 대표성, 독립 평가자·인간 채점, 모든 데이터의 확정 이후 변경 내역, 실제 비용·운영 E2E·Postgres·동시성·Trace는 미검증이다. 외부 API·DB·LIVE 테스트는 하지 않았다. 설치가 필요한 경우 별도 보고와 지시가 필요하다.

## 21. 종합 결론

테스트에는 의미 있는 상태·부작용·mock 기반 실패 검증과 결과·한계를 공개하는 평가 기록이 있다. 반복 사용된 가상 사례와 일부 공통 구현 의존 assertion은 일반화의 한계다. 기존 525·379 통과 및 평가 점수는 팀의 문서 기록이며 검수자가 재현하지 못했다. 백엔드 의존성 설치 후에도 OS 수준 네트워크 격리가 확인되지 않았고 프론트 설치가 실패해 독립 실행은 BLOCKED이며 STEP 07 전체 완료를 PASS로 판정하지 않는다.
