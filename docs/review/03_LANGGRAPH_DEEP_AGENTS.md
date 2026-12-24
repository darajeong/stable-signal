# STEP 05 — LangGraph 및 Deep Agents 정적 조사

## 1. 조사 개요

C-01~C-08을 기준 커밋 `487e60ea872c2317e24a8f16321056b1ad7a67d0`에서 정적으로 조사했다. 아래 링크는 별도 SHA 표기가 없으면 이 커밋이다. STEP 03·04의 기존 조사 결과를 재사용한다. 발표 자료 4·5·7·8·9·10쪽의 내용은 교수자가 전달한 ChatGPT Web 교차 검수 결과([STEP 03](01_SERVICE_ARCHITECTURE.md#발표-자료-교차-검증--chatgpt-web-전달-결과-반영))이며 PDF를 로컬에서 재열람하지 않았다. `CODE_VERIFIED`는 코드 경로의 정적 확인, `DOCUMENTED`는 기존 자료의 기록, `INFERRED`는 근거에 따른 추론, `NOT_VERIFIED`는 미확인이다. 테스트·LIVE·유료 호출·DB 접속 및 외부 Trace 조회는 하지 않았다. 기존 PASS 기록은 재현 PASS가 아니다.

## 2. Personal AI Agent 자율성 분석

| 요소 | 구현 범위 | 시뮬레이션 여부 | 근거 | 개선 방향 |
| --- | --- | --- | --- | --- |
| 사용자 요청 | `POST /events`가 user_id·예제 event_id로 서버 실행 | 서버 그래프는 실제 코드, 입력은 예제 | [main 422–437](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L422) | 입력 출처와 실행 모드를 명시 |
| 이벤트 감지 | 등록된 예제 사건 재생과 버전 비교 | 실제 공고 수집→그래프 자동 입력 연결은 확인되지 않음 | [STEP 03 사건 경계](01_SERVICE_ARCHITECTURE.md#8-사건-18-실행-구조-매핑), [service 99–101](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L99) | 실제 이벤트 공급·중복 정책 설계 |
| 스케줄 | 별도 daily 작업이 실제 공고 등 확인·조건부 알림 | 자동 알림 코드; 사건 3·7·8 그래프 결과물 자동 생성과 구분 | [daily 1–5](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/daily.py#L1), [README 한계 322–331](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L322) | 알림과 Agent 실행 연결·승인 범위 명시 |
| 사용자 상태 판단 | 예제/저장 상태·경력·memory에 따라 분기 | 코드 존재, 실제 개인별 정확성 미검증 | [service 133–146](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L133) | 독립 사용자 시나리오 평가 |
| 자동 결과 생성 | ACTION 경로에서 승인 전에 템플릿 또는 설정된 모델로 초안 | 조건부 모델, 예제 이벤트 | [write 43–88](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L43) | 결과 출처·생성 방식을 표시 |
| 승인 후 행동 | 체크포인트 재개·재확인 후 모의 outbox | 실제 이메일 송신 아님 | [approval 9–29](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L9) | 실제 행동 전 별도 권한·안전 검증 |
| 외부 연동 | 별도 조건부 Slack·Google 및 외부 데이터 조회 코드 | 코드 존재; 이번에 LIVE 미검증 | [main 440–475, 485–538](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L440) | 행동별 승인·범위 구분 |

## 3. LangGraph 아키텍처

[graph 20–67](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/graph.py#L20)는 `StateGraph(State, context_schema=Deps)`를 구성하고 체크포인터를 주입해 compile한다. 상태는 `TypedDict(total=False)`로 사건·사용자·이력·검색·판단·초안·결과를 보관하며 `Deps`는 검색·무효 확인·모의 발송·모델·토큰 제한·선택적 judge/finder 등을 주입한다 ([contracts 127–192](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/contracts.py#L127)).

**계수 정의:** 사용자 정의 노드 16개(START/END 제외); 연결 선언 17개(조건부 14, 직접 3), 선언된 경로 목적지를 풀어 센 가능 간선 37개(START/END 포함, 조건부 목록 합 + 직접 간선; 실제 실행 횟수 아님). 아래 도식은 모든 선언 목적지를 나타내며 조건은 행렬 참조다.

```mermaid
flowchart TD
 START --> compare
 START --> consistency
 START --> stage
 START --> market
 START --> eve
 START --> disclosure
 START --> deadline
 compare --> retry
 compare --> END
 retry --> extract
 retry --> END
 extract --> search
 extract --> END
 stage --> search
 stage --> END
 eve --> search
 eve --> END
 disclosure --> search
 disclosure --> END
 search --> search
 search --> hold
 search --> accept
 hold --> END
 accept --> write
 write --> approve
 write --> END
 consistency --> approve
 consistency --> END
 market --> approve
 market --> END
 deadline --> approve
 deadline --> END
 approve --> recheck
 approve --> END
 recheck --> send
 recheck --> END
 send --> END
```

## 4. 상태 및 Node 분석

| Node | 책임 | 입력 상태 | 출력 상태 | 조건 | 다음 Node | 근거 |
| --- | --- | --- | --- | --- | --- | --- |
| compare | 버전·중복·상태·mute·직무 확인 | history, version, status, muted, roles | decision 또는 빈 변경 | 일반 공고 | 결정 시 END, 아니면 retry | [compare 18–41](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/compare.py#L18) |
| retry | 과거 재도전 확인 | 과거 지원·직무 | retry 또는 decision | compare 통과 | 결정 시 END, 아니면 extract | [retry 33–44](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/retry.py#L33) |
| extract | 공고 요건·마감 추출 | posting, history, received_at | facts, missing, decision | 일반 공고 | 결정 시 END, 아니면 search | [extract 92–114](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/extract.py#L92) |
| search | 요건별 근거·재검색 | facts, evidence, searches, user_id | evidence, searches, missing, gaps, matching | 공고·관련 사건 | search / hold / accept | [search 295–324](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L295) |
| hold | 부족한 필수 근거 기록 | missing | HOLD decision | 검색 종료 후 일반 공고의 필수 누락 | END | [search 327–328](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L327) |
| accept | ACTION 사유 설정 | event_type, retry, disclosure, facts | decision | search 진행 가능 | write | [search 331–346](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L331) |
| write | 초안 생성·출처 확인 | 근거, 공고, 상태, wishes, Deps | draft/usage 또는 HOLD | accept 후 | approve 또는 END | [write 43–88](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L43) |
| approve | 승인 인터럽트 | draft | 거절 outcome 또는 빈 변경 | ACTION 초안 | END 또는 recheck | [approval 9–13](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L9) |
| recheck | 무효 사유·승인 지문 확인 | run_id, draft, Deps | invalid/mismatch outcome 또는 빈 변경 | 승인 | END 또는 send | [approval 16–24](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L16) |
| send | 모의 발송함에 저장 | run_id, draft, Deps | sent outcome | recheck 통과 | END | [approval 27–29](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L27) |
| consistency | 지원서 간 수치 대조 | 저장 지원서·경력 | decision, evidence, draft 등 | RESUME_SAVED | ACTION approve, 아니면 END | [consistency 75–89](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/consistency.py#L75) |
| stage | 서류 합격 및 면접 정보 판단 | status, interview, prepared | decision 또는 facts | STAGE_CHANGED | 결정 시 END, 아니면 search | [stage 20–30](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/stage.py#L20) |
| market | 공고 5건과 이력서 순서 비교 | window, 경력, 이전 제안 | decision, market, evidence, draft | MARKET_TREND | ACTION approve, 아니면 END | [market 132–159](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/market.py#L132) |
| eve | 면접 전날 정보 판단 | status, interview, briefed | decision 또는 facts | INTERVIEW_EVE | 결정 시 END, 아니면 search | [eve 31–41](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/eve.py#L31) |
| disclosure | 공시·지원 관련성 | 공시, 공고, status | decision 또는 facts/disclosure | DISCLOSURE | 결정 시 END, 아니면 search | [disclosure 78–98](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/disclosure.py#L78) |
| deadline | 마감 임박 판단 | status, posting, received_at, pending | decision, deadline_check, draft | DEADLINE_CHECK | ACTION approve, 아니면 END | [deadline 79–99](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/deadline.py#L79) |

## 5. 이벤트와 판단 규칙

```mermaid
flowchart LR
 E[예제 event_id] --> T{종류}
 T -->|1 신규 변경, 2 재도전| C[compare retry extract search]
 T -->|3 공고 5건| M[market]
 T -->|4 공시| D[disclosure search]
 T -->|5 합격| S[stage search]
 T -->|6 지원서 저장| K[consistency]
 T -->|7 마감| L[deadline]
 T -->|8 전날| V[eve search]
 C --> W[조건부 write]
 D --> W
 S --> W
 V --> W
 M --> A[조건부 승인]
 K --> A
 L --> A
 W --> A
```

각 노드의 조기 종료·승인 거절은 3~4절을 따른다. 1~8은 기획상의 사건 묶음이며 event_type 수는 7개로 재도전은 일반 공고 compare→retry 경로다.

| 사건 | Trigger | 판단 규칙 | 실행 경로 | 결과물 | 자동 실행 수준 | 근거 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 공고 | 예제 신규·버전, 상태·이력 | 1,2,3,4,5,6,7,8,9,10 적용 가능 | compare→retry→extract→search→write→승인 | 수정안/면접 질문; 모델 설정 시 Agent, 아니면 템플릿 | 수동 예제; outbox | [compare](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/compare.py#L18), [extract](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/extract.py#L92) |
| 2 재도전 | 예제 공고와 과거 지원 | 4 동일 유형 SILENT, 5 사유 부족 HOLD, 7 진행 | compare→retry→extract→search→write | 전략서; 조건부 Agent | 수동 예제; 별도 알림 | [retry](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/retry.py#L33) |
| 3 공고 5건 | 예제 window·이전 제안 | 1 중복, 4 무변화, 6 부족, 7 ACTION | market→승인 | 규칙 순서 수정안 | 예제 재생; 별도 자동 알림은 결과물 생성과 다름 | [market](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/market.py#L132) |
| 4 공시 | 예제 공시·지원 상태 | 1 중복, 3 무관, 5 충돌, 7 ACTION | disclosure→search→write | 면접 포인트; 조건부 Agent | 예제 재생 | [disclosure](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/disclosure.py#L78) |
| 5 합격 | 예제 상태·면접 정보 | 1 중복, 3 상태, 5 정보 부족, 7 ACTION | stage→search→write | 면접 패키지; 조건부 Agent | 예제 재생 | [stage](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/stage.py#L20) |
| 6 저장 | 예제 지원서·기존 문서 | 4 일치, 6 근거 부족, 7 충돌 | consistency→승인 | 규칙 수치 수정안 | 예제 재생; 원본 파일 미수정 | [consistency](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/consistency.py#L75) |
| 7 마감 | 예제 날짜·상태·서류 | 1 중복, 3 상태·기간, 5 마감 불명, 7 ACTION | deadline→승인 | 규칙 체크리스트 | 예제 결과물, 별도 스케줄 알림 | [deadline](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/deadline.py#L79) |
| 8 전날 | 예제 면접·경력 | 1 중복, 3 상태, 5 정보 부족, 7 ACTION | eve→search→write | 규칙 1페이지 브리핑 | 예제 결과물, 별도 스케줄 알림 | [eve](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/eve.py#L31) |

각 경로는 ACTION/SILENT/HOLD에 따라 조기 종료한다. 사건 2·4·5·8의 search는 근거 누락을 적고 진행하는 예외가 있다. 사건 1·2·4·5의 작성은 모델 유무에 따라 Deep Agents 또는 템플릿이다. 사건 8 작성은 규칙이며 search의 선택적 judge/finder는 모델을 쓸 수 있다. 사건 3·6·7은 표시된 노드에서 규칙 결과물을 만든다. 외부 Slack 알림은 별도 조건부 경로다.

**규칙 1~10의 코드 범위:** 1 중복, 2 오래된 버전, 3 지원 상태·무관, 4 실질 변화 없음, 5 필수 정보 부족, 6 근거 부족, 7 처리 필요, 8 희망 직무 무관, 9 마감, 10 해당 공고 mute다. 숫자는 공통 규칙 레이블이며 모든 사건에 일률적으로 적용되는 우선순위가 아니다. 예를 들어 compare 내부의 순서는 중복→이전 버전→포기→mute→희망 직무이고, extract는 마감→변화 없음→정보 부족이다 ([compare 18–41](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/compare.py#L18), [extract 92–114](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/extract.py#L92)). search에서 선택적 LLM 근거 재확인이 결과에 영향을 주며, 작성 후 출처 오류가 ACTION을 HOLD로 바꾸기도 한다. 따라서 전체 판단이 항상 결정론적이라는 주장은 성립하지 않는다 ([search 295–324](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L295), [write 72–78](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L72)).

## 6. Deep Agents 구현

`write`의 모델 경로가 `run_with_roles`→`run_agent`→`build_agent(...).invoke`→`create_deep_agent`로 연결된다. 설정 없는 경우 템플릿이다 ([write 67–79, 309–325, 394–455, 487–514](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L309)). 세 작업자 정의는 코드에 있으나 매 실행의 위임 성공을 보장하지 않는다. `TodoListMiddleware`·모델 일시 오류 재시도 middleware가 등록되고, 작업자 모델의 DraftError 시 상위 모델로 한 번 전체 재실행할 수 있다. 파일은 invoke state의 `/input`, `/work`, `/result.md`를 통해 전달되며 `plan_record`는 결과 메시지의 todo 및 task 호출을 `/plan.json`으로 정리한다. 컨텍스트 축소는 파일 목록 전달과 팀장 입력파일 직접 읽지 말라는 지시로 확인되며 자동 요약·압축의 구체 동작은 라이브러리 내부를 확인하지 않아 미검증이다.

## 7. Agent 역할 및 책임

```mermaid
flowchart TD
 C[Coordinator: 계획 및 검토] -->|task 지시| P[Posting analyst]
 C -->|task 지시| M[Career matcher]
 P --> R[requirements.md]
 M --> J[matching.json]
 R --> W[Writer]
 J --> W
 C -->|task 지시| W
 W --> O[result.md]
 O --> C
```

| Agent | Model | Tools | 입력 | 산출물 | 권한 | 필요성 | 한계 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Coordinator | MODEL | `write_todos`, `task`, 기본 파일 도구 | 파일 목록·작업 목표; 작업 결과 | todo·위임·최종 검토 | `/work/**`, `/result.md` 쓰기, 읽기 전체 | 분해·통합·관측 | 지시 기반 순서; 실제 호출·병렬성 불보장 |
| Posting analyst | MODEL_LIGHT 없으면 MODEL | `read_posting`, `search_postings`, `read_previous_posting`, 파일 도구 | 현재/이전 공고 | `/work/requirements.md` | 쓰기 해당 파일, 읽기 전체 | 공고 원문·변경 분리 | 서버 extract와 일부 중복 가능 |
| Career matcher | MODEL_LIGHT 없으면 MODEL | `search_my_career`, 파일 도구 | evidence·서버 matching | `/work/matching.json` | 쓰기 해당 파일, 읽기 전체 | 경력과 요건 대조 | 서버 matching과 중복 가능; 추가 호출 비용 |
| Writer | MODEL | 추가 사용자 정의 도구 없음, 기본 파일 도구 | work·input·wishes | `/result.md` | 쓰기 해당 파일, 읽기 전체 | 문장 생성·출처 | 지시와 출처가 정확히 지켜지는지는 별도 검증 |

근거: [write 281–301, 355–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L281). 읽기 제한은 프롬프트 지시와 실제 permission의 차이를 구분한다: `files_rule`은 쓰기 경로를 제한하고 읽기는 전체 허용이다. 실제 경로 우회·강제력은 다음 단계다. 역할 필요성은 설계상 근거이며 비교 실험으로 입증된 효과는 아니다.

## 8. Planning과 작업 위임

[팀장 지시 232–252](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L232)는 최초 todo, analyst와 matcher 동시 위임 요청, 결과 확인 후 writer, 마지막 완료 표시를 요구한다. 이는 상당 부분 정형 작업 절차를 모델이 수행하는 구조이며 지시만으로 자유로운 동적 재계획이나 실제 병렬 실행을 증명하지 않는다. 검토 실패 시 writer 재요청 지시, 일시적 모델 오류 최대 2회 재시도 및 조건부 상위 모델 재실행은 있다. 실제 분해·순서는 실행별 변동 가능하다. [R06](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/records/R06.json#L65)은 세 역할의 위임을 기록하고 [R07](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/records/R07.json#L170)은 analyst 재위임 기록도 있다. 기존 [실행 기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/execution_records.md#L36)의 동시 수행은 DOCUMENTED이며 새 병렬 실행 검증은 아니다.

## 9. Tool Calling 및 권한

```mermaid
flowchart LR
 C[Coordinator] --> TD[write_todos 및 task]
 TD --> P[Posting analyst]
 TD --> M[Career matcher]
 TD --> W[Writer]
 P --> PT[공고 읽기 검색 이전 버전]
 M --> CT[본인 경력 검색]
 P --> PF[requirements 파일 쓰기]
 M --> MF[matching 파일 쓰기]
 W --> RF[result 파일 쓰기]
 C --> WF[work 및 result 파일 쓰기]
```

명시 사용자 정의 tool은 **4개**: `read_posting`, `search_postings`, `read_previous_posting`, `search_my_career`. 도구 목록은 [write 355–378](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L355); 모두 조회이며 경력 검색은 출처를 목록에 누적한다. `write_todos`, `task`, 기본 파일 도구는 프레임워크 제공·등록 경로로 별도다. 정확한 전체 기본 도구 수는 라이브러리 내부를 열람·실행하지 않아 `NOT_VERIFIED`다. 코드의 사용자 정의 및 역할별 tool 목록에는 발송 tool이 없다 ([write 394–454](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L394)). 이는 발표 7쪽 전달 주장과 부합하지만 기본 도구 전체 구성·권한 우회 검증은 아니다. 별도의 그래프 `send`는 Agent tool이 아닌 승인 후 모의 outbox 함수다. 네트워크 Slack 등은 서비스 계층의 별도 조건부 기능이다.

## 10. Checkpoint와 실행 재개

```mermaid
flowchart LR
 S[세션 및 사용자] --> R[run_id 생성]
 R --> T[thread_id = run_id]
 T --> G[그래프 실행]
 G --> I[interrupt 승인 대기]
 I --> CP[(SQLite 또는 Postgres checkpoint)]
 CP --> D[사용자 결정 API]
 D --> CMD[Command resume]
 CMD --> CH[재확인]
 CH --> OUT[모의 outbox]
```

[service 41–65](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L41)는 SQLite 또는 Postgres saver를 선택하고, [service 212–231, 353–359](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L212)는 동일 run ID를 thread ID로 지정해 `Command(resume=approved)`를 실행한다. session ID는 실행의 소유 범위, run ID는 개별 실행이며 checkpoint ID는 saver가 관리하는 개별 checkpoint 식별자다. 애플리케이션이 별도 checkpoint ID를 직접 지정하는 경로는 확인하지 못했다. `Store.recover`는 재시작 시 RUNNING을 FAILED로, DECIDING을 outbox 존재 여부에 따라 SENT/PENDING으로 정리한다. 중단된 진행 중 작업을 자동으로 이어서 실행한다는 뜻이 아니다 ([store 457–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L457)). 저장된 승인 대기 체크포인트 재개는 코드상 가능 구조이나 실제 서버 재시작 재현·스토리지 지속성은 미검증이다. 동시 승인·원자성은 D 영역에서 확인한다.

## 11. Memory 및 개인화

```mermaid
flowchart LR
 D[거절 및 선택적 feedback mute] --> ST[(session_id user_id memories)]
 ST --> W[최근 wishes 최대 5개]
 ST --> M[현재 job_id mute]
 W --> I[작성 입력 및 조건부 tailor]
 M --> C[compare 규칙 10]
 D2[사용자 직접 부탁 및 삭제] --> ST
```

[service 212–252](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L212)는 **거절 완료 후** 비어 있지 않은 feedback을 WISH로, 선택한 경우 해당 공고 MUTE를 저장한다. 이후 같은 session/user 실행에서 최근 wishes 5개와 해당 job mute를 주입한다. mute는 compare 규칙 10으로 사용한다. wishes는 Agent input·writer 지시와 모델 경로의 `tailor`에 전달되나 모든 템플릿·모든 사건에서 반영되지는 않고 실제 요청 준수도 보장되지 않는다 ([write 390–393, 503–529](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L390), [wishes 57–77](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/wishes.py#L57)). 따라서 발표 8쪽의 '거절하면 이유는 기억'은 **입력한 피드백의 조건부 저장**으로 한정한다. 거절 자체만으로 이유를 추론하지 않는다.

| Memory 유형 | 저장 위치 | 갱신 조건 | 활용 시점 | 지속성 | 근거 | 한계 |
| --- | --- | --- | --- | --- | --- | --- |
| 실행 단기 상태 | LangGraph checkpoint | 노드 전이·interrupt | 같은 thread 재개 | 설정 DB 의존 | [contracts](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/contracts.py#L127) | 재시작 재현 미검증 |
| 사용자 프로필 | 예제 profiles | 예제 파일 | 희망 직무 | 파일·배포 의존 | [data 45–60](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/data.py#L45) | 계정별 전 경로 미확인 |
| 경력 자료 | 예제 파일 또는 계정 DB | 저장·삭제 API | 검색·작성 | DB 구성 의존 | [main 204–220](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L204) | 격리·삭제 전파 후속 |
| 지원 상태·관심 공고 | applications 저장 | 사용자 추가·상태 변경 | 이벤트 시작 | DB 구성 의존 | [store 302–324](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L302) | 실제 공고 Agent 연동 미확인 |
| 과거 행동·실행 이력 | seen/runs/outbox 및 예제 past_applications | 실행·승인 또는 예제 파일 | 버전·중복·재도전 | DB 또는 파일 | [service 117–145](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L117) | 이전 지원 이력의 예제 범위 구분 |
| 장기 선호·거절 피드백 | memories WISH | 비어 있지 않은 거절 의견·직접 입력; 삭제 가능 | 이후 작성 | 세션·사용자별 DB, 저장소 의존 | [store 276–299](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L276) | 총 20개 제한, 최근 5개 사용; 준수 미검증 |
| 공고별 알림 제외 | memories MUTE | 거절 시 mute 선택; 삭제 가능 | 같은 공고 compare | 세션·사용자별 DB | [service 240–252](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L240) | 전체 알림 채널까지 적용된다는 보장 없음 |

memory는 `(session_id, user_id)` 조건으로 조회·삭제하고 최대 20개로 오래된 항목을 정리한다. 실제 격리·동시성·재시작 후 지속성은 별도 검증이다. 로컬 SQLite가 비영속 배포 저장소에 있으면 재시작·재배포에 따라 사라질 수 있다([DEPLOY 7–12](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/DEPLOY.md#L7)).

## 12. 단일 LLM 대비 Deep Agents 분석

[compare_single.md](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/compare_single.md#L1)의 S01은 2026-12-17, `openai:gpt-6-luna`, 동일 공고·이전 버전·경력·근거·적합도, 각 1회다. 단일 호출 3,791토큰·12.1초·$0.0011, Deep Agents 24회·129,247토큰·86.2초·$0.0163으로 기록한다. 둘 다 해당 사례의 출처와 공고 변화 검사를 통과했다. 비교 데이터의 정확한 소스 커밋은 기록에서 확인하지 못했으며 R01은 이후 서버 검사 개선 이전이다 ([README 201–213](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L201)). 품질 전반의 정답 비교나 반복 실험이 아니다.

이 사례에서 단순 구조화 초안은 단일 호출도 기록된 검사 범위를 충족했다. 역할별 도구·쓰기 경계와 과정 기록이 필요할 때 다중 역할이 설계상 이점을 줄 수 있지만, 그것이 더 나은 최종 품질을 냈거나 필수라는 증거는 아니다. 서버 추출/매칭과 agent 분석/매칭의 중복으로 추가 호출이 생길 가능성이 있다(INFERRED). 단순 규칙 workflow→단일 호출→다중 역할을 위험·복잡도에 따라 선택하는 라우팅은 **제안**이며 현재 구현된 라우터라는 뜻이 아니다. 품질·비용·지연을 동일 데이터·반복·독립 채점으로 비교해야 한다.

## 13. 필수 구현 매트릭스

Node 행렬은 4절, 이벤트 행렬은 5절, 역할 행렬은 7절, Memory 행렬은 11절, 자율성 행렬은 2절에 있다. 승인·거절 뒤 status 저장 및 mute는 [service 212–245](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L212)에 한정해 확인했다. 이벤트 자체가 실제 지원 상태를 변경한다고 일반화하지 않는다.

## 14. 주요 기술적 강점

AGENT-001의 분리된 상태 그래프, AGENT-003의 승인·재확인 경계, AGENT-005의 역할별 산출물과 계획 기록은 실행 추적 및 교육에 적합하다. AGENT-006은 거절 후 피드백 저장과 공고별 mute를 구분한다. 모두 코드에 존재하는 설계이며 실제 안전성·유용성의 독립 실증은 아니다.

## 15. 주요 한계 및 개선 권고

공통 기준 SHA는 1절, 방법은 고정 커밋 정적 소스 및 기존 기록 대조다. 각 발견의 확인 결과와 영향·권고는 다음과 같다.

- **AGENT-001 / C-02 / CODE_VERIFIED / P2 (강점):** 16노드와 조건부 분기로 책임을 분리한다 ([graph 46–67](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/graph.py#L46)). 영향: 흐름 추적이 쉽다. 권고: 노드 입출력 계약을 유지하고 상태 전이 검증을 추가한다.
- **AGENT-002 / C-01,C-08 / CODE_VERIFIED, DOCUMENTED / P1:** 그래프 입력은 예제 event_id이고 실제 공고 알림은 별도다 ([service 99–101](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L99), [README 326–331](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L326)). 영향: 수집→자동 결과 생성 범위를 제한한다. 권고: 명시적 이벤트 계약·동의·중복 정책부터 설계한다.
- **AGENT-003 / C-03 / CODE_VERIFIED / P1 (강점과 한계):** interrupt·재개·재확인과 restart 복구 정책이 존재한다 ([approval 9–29](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L9), [store 457–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L457)). 영향: 승인 경계를 표현하지만 실행 중 중단은 FAILED 처리된다. 권고: 저장소별 복구·동시 승인 시나리오를 독립 검증한다.
- **AGENT-004 / C-04,C-08 / CODE_VERIFIED / P1:** 일부 근거 판단에 선택적 LLM이 참여하고 작성 출처 실패가 HOLD를 만든다 ([search 295–324](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L295), [write 72–78](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L72)). 영향: 전 과정이 완전 결정론적이지 않다. 권고: 모델 활성화·실패 시 분기를 별도로 평가한다.
- **AGENT-005 / C-05,C-06 / CODE_VERIFIED, DOCUMENTED / P2 (강점):** 1개 조정자·3개 subagent, 파일 산출물과 계획 기록이 있다 ([write 394–455, 530–547](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L394), [R06](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/records/R06.json#L65)). 영향: 위임 책임을 관찰할 수 있다. 권고: 실제 호출·병렬성·완료율을 별도 계측한다.
- **AGENT-006 / C-06 / CODE_VERIFIED / P1 (강점과 한계):** 명시된 거절 의견을 WISH로, 선택적 공고 mute를 별도로 기록·다음 실행에 주입한다 ([service 240–252](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L240)). 영향: 개인화 가능하나 템플릿 등 모든 결과에 적용되지는 않는다. 권고: 반영·미반영 상태를 표시하고 지속성·삭제를 검증한다.
- **AGENT-007 / C-05,C-06 / CODE_VERIFIED, INFERRED / P2:** 읽기는 모든 파일에 허용되고 역할별 쓰기 경로를 제한한다 ([write 281–285, 394–454](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L281)). 영향: 프롬프트상의 읽기 제한을 접근 강제로 취급할 수 없다. 권고: 최소 읽기 권한 설계와 강제력은 후속 D/G에서 검증한다.
- **AGENT-008 / C-07 / DOCUMENTED, INFERRED / P2:** 단일 사례에서 단일 모델도 제시된 두 검사를 통과하고 다중 역할은 호출·토큰이 더 컸다 ([compare 1–25](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/compare_single.md#L1)). 영향: 역할 분리의 품질·비용 이득을 일반화할 수 없다. 권고: 독립 데이터·반복 실험으로 복잡도별 라우팅을 평가한다.
- **AGENT-009 / C-05,C-07 / CODE_VERIFIED, NOT_VERIFIED / P2:** prompt는 동시 위임을 지시하지만 실제 병렬 실행 여부와 도구 기본 전체 목록은 이 조사에서 확인하지 않았다 ([write 232–236, 394–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L232)). 영향: 지시·설정과 실행을 혼동할 수 있다. 권고: 승인된 mock trace와 실행 시간으로 확인한다.

## 16. 교육적 활용 가치

조건부 그래프와 주입된 부작용, 승인 interrupt, 실패·재개, 예제와 실서비스 경계, 모델 기반 근거 판정과 규칙의 혼합, 계획 프롬프트와 실행 증적의 차이는 교육 사례 후보다. 강의 원본 재사용·독자 기여는 H 영역에서 따로 판단한다.

## 17. C-01~C-08 판정

| ID | 판정 | 사유 |
| --- | --- | --- |
| C-01 | PARTIAL | 예제 입력과 별도 자동 알림 경로 확인; 실제 배포의 자동 감지·전체 연결 미검증. AGENT-002 |
| C-02 | PASS | 상태·16노드·17개 연결 선언 및 조건을 정적으로 매핑. AGENT-001 |
| C-03 | PARTIAL | 체크포인터·재개·복구 코드는 확인, 재시작 실증·원자성 미검증. AGENT-003 |
| C-04 | PARTIAL | 규칙·조기 종료·모델 영향 확인, 실제 판단 정확도 미재현. AGENT-004 |
| C-05 | PARTIAL | 세 역할 정의·계획·기존 위임 기록 확인, 매 실행·병렬성 미검증. AGENT-005/009 |
| C-06 | PARTIAL | 명시 도구·memory 쓰임 확인, 전체 기본 도구·권한·지속성 미검증. AGENT-006/007/009 |
| C-07 | PARTIAL | 단일 사례를 비교했으나 효과·경제성 일반화 불가. AGENT-008 |
| C-08 | PASS | 사건별 작성 경로 및 스케줄 알림과 결과물의 차이를 정적으로 대조. AGENT-002/004 |

## 18. 후속 검증 및 미검증 사항

- 오프라인 checkpoint 후보: `cd backend; python -m pytest tests/test_postgres.py tests/test_scenarios.py`는 설치된 의존성·격리된 테스트 DB/설정이 필요하다. Postgres 테스트는 조건부 건너뜀 가능; 실제 DB 사용 여부와 격리 환경은 교수자 승인 후 확인한다. 목적은 재시작·승인 상태 검증이며 외부 모델을 비활성화하면 모델 비용 0 예상. 실행하지 않았다.
- 동시 승인 및 중복: 격리 테스트 DB에서 `python -m pytest tests/test_postgres.py tests/test_consistency.py`를 검토 대상으로 제안한다. 실제 해당 테스트가 모든 동시성 조건을 보장하는지는 assertion 검토 후 결정한다. DB 사용 승인·환경 필요, 모델 비용 0 예상.
- 모델 비교: `python -m evals.compare_single`은 모델 키·유료 호출이 필요하다. 독립 데이터, 반복, 비용 상한과 외부 전송 범위를 명시해 사전 승인 후에만 실행한다. 기존 단일 사례를 재측정해도 일반화는 불가하다.
- Agent 프레임워크 기본 도구 전수, 위임 병렬성, memory의 재시작 후 반영, 권한 강제, 실제 배포 및 Trace는 미검증이다. 실제 외부 행동·개인정보·동시성 안전성과 비용 전체 계측은 D/F/G 후속 범위다.

## 19. 종합 결론

실행은 예제 사건 기반 그래프, 조건부 모델 작성, 승인 후 모의 발송함과 별도 자동 알림으로 나뉜다. 역할·계획·memory는 명시된 코드와 기존 기록에서 확인되지만 매 실행의 실제 위임, 지속성, 전체 안전성 및 다중 역할의 비용 대비 이득은 독립적으로 확인하지 않았다. 추가 검증은 사전 승인된 범위에서 진행한다.
