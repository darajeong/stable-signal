# STEP 06 — Agent Harness와 실행 통제 정적 조사

## 1. 조사 개요

기준 SHA `487e60ea872c2317e24a8f16321056b1ad7a67d0`에서 D-01~D-08을 정적으로 조사했다. 아래 소스 링크는 별도 표시가 없으면 이 SHA다. STEP 03~05의 조사 결과를 활용하고, 발표 자료 4·7·8·9·10쪽은 [STEP 03의 교수자 전달 교차 검수](01_SERVICE_ARCHITECTURE.md)를 사용했다. PDF와 외부 Trace는 직접 조회하지 않았다. `CODE_VERIFIED`는 코드 경로 존재, `DOCUMENTED`는 기존 기록, `INFERRED`는 정적 근거에 따른 가능성, `NOT_VERIFIED`는 미확인이다. 새 `TEST_VERIFIED`·`LIVE_VERIFIED`는 없다. 모든 발견의 기준 SHA·검증 방법은 본 절과 같으며 링크 텍스트의 줄 범위를 따른다. 민감한 세부 악용 절차·비밀값은 기록하지 않는다.

## 2. Agent Harness 전체 아키텍처

```mermaid
flowchart LR
 U[사용자 예제 요청] --> API[Event intake]
 API --> RUN[Run 및 상태]
 RUN --> G[규칙 판단 및 검색]
 G --> CTX[입력 파일 및 Context]
 CTX --> AG[조건부 Deep Agents]
 AG --> PERM[역할별 파일 권한 설정]
 AG --> VAL[조건부 결과 검사 수정]
 VAL --> HITL[승인 대기 interrupt]
 HITL --> RE[재확인 및 초안 지문 대조]
 RE --> OUT[모의 outbox]
 G --> LOG[단계 기록 및 선택적 Trace]
 AG --> BUD[작성 블록 예산]
 RUN --> REC[재시작 정리]
```

그래프의 실제 흐름·노드 목록은 [STEP 05](03_LANGGRAPH_DEEP_AGENTS.md)를 따른다. 아래 각 구성요소는 해당 코드 범위의 구현이지 전 구간 보장을 뜻하지 않는다.

## 3. 결정론적 규칙과 모델 판단

[compare·extract](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/compare.py#L18)는 버전·상태·mute 등을 우선 필터링하고, [search](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L295)는 규칙 검색 후 설정된 judge/finder를 호출할 수 있다. 초기 중복 등은 LLM 없이 종료될 수 있다. judge 오류는 규칙 결과를 유지한다. 일반 공고의 필수 근거 부재는 HOLD지만 일부 사건은 누락을 기록하고 진행한다. 생성 후 SourceError는 HOLD로 바뀔 수 있다. 전체 ACTION/SILENT/HOLD가 항상 결정론적이라고 단정하지 않는다 ([write 43–88](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L43)).

## 4. Agent 권한 통제

```mermaid
flowchart LR
 C[Coordinator] --> T[계획 및 task]
 T --> P[Posting analyst]
 T --> M[Career matcher]
 T --> W[Writer]
 P --> PF[requirements 쓰기]
 M --> MF[matching 쓰기]
 W --> RF[result 쓰기]
 C --> CF[work result 쓰기]
 P --> READ[공고 읽기 및 검색]
 M --> CAREER[본인 경력 검색]
 S[서비스 계층] --> BOX[모의 outbox]
 S -. 조건부 .-> SLACK[Slack]
```

[write 281–285, 355–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L281): Coordinator는 `/work/**`, `/result.md`, analyst는 requirements, matcher는 matching, writer는 result에 대한 write 허용을 선언하고 `/**` write deny를 뒤에 선언한다. 이 함수는 **읽기 전체 허용**이라고 명시한다. 입력 파일을 직접 읽지 말라는 것은 프롬프트 지시다. 규칙의 프레임워크 내부 우선순위·edit 연산 적용·상속·거절 처리·실제 강제력은 라이브러리 내부와 실행을 확인하지 않아 미검증이다. 4개 명시 사용자 도구는 공고·경력 읽기/검색이며 발송·셸·네트워크 도구가 명시 등록되어 있지 않다. 프레임워크 기본 도구 전체와 실행 환경의 네트워크·셸 접근 가능성은 미확인이다. 프롬프트 차단을 보안 격리로 간주하지 않는다.

## 5. 사용자 승인 및 Human-in-the-loop

[approval 9–29](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L9)은 초안의 수신자·제목·본문으로 interrupt하고 거절하면 종료한다. [service 212–245](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L212)는 같은 세션의 run인지 확인하고 PENDING→DECIDING 조건부 전환 후 승인 지문 저장·재개·최종 상태 기록을 수행한다. 승인 전에도 시연 설정에 따른 Slack 준비 알림, 모델·임베딩 호출 및 별도 기능의 네트워크 조회가 가능하다. Agent tool의 발송 부재와 서비스 계층 외부 부작용을 구분한다.

## 6. Payload Hash 및 승인 재확인

```mermaid
flowchart TD
 D[서버 초안] --> I[interrupt 승인 대기]
 I --> UI[화면 표시]
 UI --> REQ[승인 API: run_id approved]
 REQ --> CAS[PENDING에서 DECIDING]
 CAS --> H[서버가 보유한 초안 지문 저장]
 H --> RES[checkpoint 재개]
 RES --> VALID[상태 버전 마감 등 재확인]
 VALID --> CMP[checkpoint 초안과 저장 지문 대조]
 CMP -->|일치| OUT[모의 outbox 저장]
 CMP -->|불일치| FAIL[실패]
```

지문 대상은 `recipient`, `subject`, `body`이며 [run_log 59–62, 103–110](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/run_log.py#L59)에 저장된다. 화면 승인 요청의 [client 243–247](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/features/backend/client.ts#L243) 및 [요청 모델 66–69](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L66)에는 표시된 초안 버전/지문이 없다. 서버가 승인 시 읽은 초안과 checkpoint 초안의 일치 확인이지 사용자가 실제로 본 화면 내용과의 명시적 결합을 보장하지 않는다. stale UI 재현 여부는 미검증이다.

[store 417–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L417): 공고 사건은 실행 중인 최신 버전, 실질 변경된 최신 버전, 지원 상태·마감·기본 72시간 TTL을 확인한다. 사건 7은 별도 상태·마감 검사 후 반환하며, 그 외 비공고 사건은 곧바로 반환하므로 **72시간 TTL은 모든 사건에 일괄 적용되지 않는다**. recheck와 outbox insert는 별도 작업이다. 승인 대기 중 버전 무효화는 해당 코드 조건과 상태에 한정한다.

## 7. 멱등성 및 동시성

`seen` 복합 기본키는 session/user/job/version/application_status, content_hash는 비교용 값이며 기본키에는 없다. outbox는 run_id 기본키다 ([store 39–72](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L39)). run은 UUID, event ID는 예제 데이터 식별자다. `claim_seen` insert와 `transition`의 조건부 update 및 outbox insert 각각에 트랜잭션이 있지만, [service 117–125, 170–188, 212–245](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L117)의 **선점→claimed 기록→그래프→승인 상태→재확인→outbox→최종 상태→memory/Slack** 전체가 하나의 트랜잭션은 아니다. 최신 상태 확인과 outbox 저장 사이에 다른 상태 변화 가능성을 정적으로 배제할 수 없다. Slack은 DB와 원자적으로 묶인 전달 보장 구조가 확인되지 않아 중복·누락 가능성을 후속 시험한다. CAS·기본키는 국소 통제이며 실제 동시성 안전성의 증명은 아니다.

## 8. 실행 상태 및 장애 복구

```mermaid
flowchart TD
 R[RUNNING] -->|ACTION| P[PENDING]
 R -->|SILENT HOLD| D[DONE]
 R -->|오류 또는 재시작 정리| F[FAILED]
 P -->|조건부 전환| Q[DECIDING]
 P -->|무효화| I[INVALID]
 Q -->|성공| S[SENT]
 Q -->|거절| J[REJECTED]
 Q -->|무효| I
 Q -->|지문 불일치| F
 Q -->|재시작 및 outbox 있음| S
 Q -->|재시작 및 outbox 없음| P
 Q -->|재개 예외| P
```

상태는 [store 89–90, 386–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L386), [service 212–245](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L212). `recover`는 단일 서버를 전제로 RUNNING을 FAILED로 정리하고 DECIDING은 outbox 유무에 따라 SENT/PENDING으로 정리한다. PENDING은 정리 대상이 아니다. 실패 처리 후 사용자 재실행, checkpoint 승인 재개, 자동 상태 정리를 구분한다. lease·heartbeat·worker ownership 구현은 조사한 store/service 경로에서 찾지 못했다. 다중 worker에서 안전하다고 단정하지 않는다.

## 9. 결과물 검증

```mermaid
flowchart TD
 GEN[Agent 결과물] --> ON{DRAFT_CHECK 및 본문}
 ON -->|켜짐| EX[규칙과 LLM 검사]
 EX --> REP[최대 2회 수정 및 재검사]
 REP --> BEST[나빠지면 이전 글 유지]
 ON -->|꺼짐 또는 검사 오류| BEST
 BEST --> WISH[선택적 사용자 선호 편집]
 WISH --> REF[최종 출처 ID 검사]
 REF -->|출처 오류| HOLD[SourceError 또는 재실행 후 HOLD]
 REF -->|통과| APPROVE[승인 대기]
```

[draft_check 297–382](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/draft_check.py#L297)는 없는 출처·내부명·공고 변경 누락 등 규칙과 문장 지지·있는 경력 누락에 대한 모델 검사를 섞는다. 최대 2회 수정하고 더 나쁜 결과나 너무 짧아진 결과는 거부한다. [write 519–532](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L519)에서 검사 예외는 로그·checks 기록 후 최종 출처 ID 검사를 계속한다. 모든 의미 오류·형식 오류가 승인 차단을 보장하는 구조는 아니다. 최종 출처 오류는 `SourceError` 경로에서 HOLD가 될 수 있으나 일반 DraftError·토큰 오류는 실패로 처리된다. 기간 계산과 선호 편집은 별도 코드이며 포괄적인 사실 검증을 보장하지 않는다.

## 10. 재시도 및 모델 전환

[write 304–330](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L304): 일시 오류용 middleware `max_retries=2`; 작업자 모델이 별도이고 DraftError가 나면 상위 모델로 한 번 전체 재실행한다. [draft_check 230–255](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/draft_check.py#L230)의 검사 호출도 일시 오류에 한해 별도 재시도한다. 모델별 명시 timeout은 확인한 생성 경로에서 찾지 못했다. SQLite 30초와 Slack 3초는 각각 DB/Slack timeout이며 모델 timeout으로 혼동하지 않는다. 공급자 기본값과 실제 실패별 행동은 미검증이다.

## 11. 토큰 예산 통제

```mermaid
flowchart LR
 subgraph BEFORE[작성 블록 외: 전체 예산 포함 여부 미확인]
 E[Embedding]
 J[RAG judge finder]
 end
 subgraph TRACK[run_with_roles의 track]
 C[Coordinator 및 subagents]
 V[검사 및 수정]
 X[상위 모델 재실행]
 end
 TRACK --> CB[LLM 종료 callback 사용량 합계]
 CB --> LIMIT[상한 초과시 예외]
```

기본 `run_token_limit=200000`, `run_limit=30`, `approval_ttl_hours=72`는 [config 16–34](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/config.py#L16)이다. session 횟수는 [start 및 use_run](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L99)에서 조건부 증가된다. 코드 경로는 계정/게스트를 구별하지 않고 동일 limit을 사용하므로 README의 게스트 30회 설명만을 전체 범위로 단정하지 않는다. 새 세션 생성과 운영 상한은 별도 고려가 필요하다.

`track`은 작성 역할·검사·수정·상위 모델 재실행의 블록을 감싸며 모델 callback을 합산한다. [usage 26–40](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/usage.py#L26)은 **모델 응답 종료 후** 사용량이 상한을 초과하면 예외를 낸다. 호출 전 잔여량을 예약하는 하드 상한이라고 볼 수 없고 단일 호출이 한도를 넘길 수 있다. 응답 메타데이터 누락·공급자 동작은 미검증이다. 작성 이전 검색의 embedding/judge/finder는 해당 `track` 외부에 있으므로 같은 장부·상한에 포함됨을 확인하지 못했다. 화면 RAG는 별도 track을 갖는다. 상세 비용은 F 영역이다.

## 12. Observability

[service 133–148, 254–260, 339–359](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L133)은 최초 그래프 실행에 run ID를 trace run_id로 전달하고 thread_id도 run ID로 둔다. 승인 재개는 별도 Trace라고 코드 주석에 명시한다. [run_log 69–87, 113–160](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/run_log.py#L69)의 단계 이벤트·Tool watcher, `/plan.json`의 todo/위임/검사, usage ledger와 승인 기록은 검증 단서를 제공한다. 기록 실패 시 진행 로그는 실행을 중단하지 않으므로 완전한 감사 원장이라고 단정할 수 없다. 실행별 모든 모델 호출 횟수가 로컬 파일에 저장되는 것은 아니며 기존 기록도 일부는 미기록이라고 밝힌다 ([execution_records 81–94](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/execution_records.md#L81)).

로그인 계정이 Trace 동의하지 않은 경우 입력·출력 및 오류 내용을 가리는 tracer 경로가 있고 동의 API로 변경 가능하다. 태그·계정 ID 등 메타데이터는 남는다고 코드가 설명한다. 게스트와 동의 계정은 별도 경로다 ([service 339–350](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L339), [main 193–202](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L193)). 동의 철회가 이미 전송된 과거 Trace를 삭제하는지는 미확인이다. 외부 Trace 및 개인정보 보호 효과는 실행하지 않았다.

## 13. Prompt Injection 및 외부 행동 통제

공고·경력 문서는 비신뢰 입력이고 [write 232–257](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L232)의 프롬프트는 문서 내부 지시를 무시하라고 요구한다. 역할별 쓰기 설정, 자기 경력 검색, 결과물 검사와 별도 승인 경계가 함께 존재한다. 이는 방어 계층의 설계이며 악성 입력에 대한 실제 저항성을 입증하지 않는다. 공격 테스트·우회 방법 조사는 수행하지 않았다. Agent에 명시 발송 도구가 없더라도 서비스의 Slack, Google 알림·캘린더는 별도 외부 행동이므로 승인 조건을 개별적으로 확인해야 한다.

## 14. Harness 개선 실험 분석

[agent_quality 66–81, 114–172](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L66): 같은 모델 luna, 7사례×3회로 필수 품질 2/21→19/21, 두 모델 채점 모두 18/21, 완료 12/21→21/21, 평균 토큰 141,000→106,000, 실행당 $0.0176→$0.0149, 통과 결과물당 $0.185→$0.016, 중앙시간 77→69초로 기록한다. 서로 다른 분모의 비용을 혼동하지 않는다. 검사 끔과 켬의 비교, 프롬프트·파일 작업·변경점·재시도·검사·수정·전체 경력 입력이 묶여 바뀌었다. 일부 ablation이 있으나 각 기여의 독립적 인과효과는 확정할 수 없다. 2차d 추론 강도 비교에서는 결과가 흔들림 범위에 있었다 ([agent_quality 194–204](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L194)). Claude 블라인드 확인도 동일 사례 기반이며 두 채점 모델이 서로 놓친 오류가 기록돼 있다. 전부 `DOCUMENTED`이고 재실행하지 않았다. [단일 호출 비교](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/compare_single.md#L1)는 한 사례다.

## 15. 필수 매트릭스

### 15.1 Harness Capability Matrix

| 구성요소 | 구현 여부 | 적용 범위 | 강제 방식 | 실패 처리 | 근거 | 한계 |
| --- | --- | --- | --- | --- | --- | --- |
| Event intake | 구현 | 예제 ID·세션 | API·예제 조회 | 키 오류·횟수 제한 | [main 422–437](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L422) | 실제 공고 Agent 연결 별도 |
| State management | 구현 | 실행·체크포인트 | DB·StateGraph | 예외 FAILED | [service 68–76](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L68) | 다중 작업자 미검증 |
| Decision gate | 구현 | 규칙 및 선택적 LLM 근거 | 조건부 그래프 | SILENT/HOLD 또는 계속 | [graph 46–67](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/graph.py#L46) | 전부 결정론적 아님 |
| Context construction | 구현 | 사용자·사건·입력 파일 | 서버 구성 | 예외 시 실패 | [write 487–514](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L487) | 데이터 신뢰 경계 필요 |
| Retrieval | 구현 | 요건별 재검색 | 규칙·선택적 모델 | 빈 근거/규칙 fallback | [search 295–324](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L295) | STEP 04 지표·오류 참조 |
| Agent orchestration | 구현 | 모델 설정 시 | Deep Agents·todo·task | 오류·조건부 승격 | [write 309–325](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L309) | 위임 성공·병렬성 미검증 |
| Tool permission | 부분 확인 | 4개 사용자 정의 조회 도구 | 역할별 등록 | 프레임워크 동작 미확인 | [write 355–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L355) | 기본 도구 전수 미확인 |
| File permission | 설정 확인 | 역할별 쓰기, 전체 읽기 | allow/deny 선언 | 거절 실행 미확인 | [write 281–285](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L281) | 우선순위·edit 강제 미검증 |
| Output validation | 조건부 구현 | Agent 작성 후 | 규칙·모델·수정 | 검사 오류 시 ID 검사 계속 | [write 519–532](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L519) | 완전한 사실 보장 아님 |
| Retry policy | 구현 | 일시적 모델 오류 | middleware·호출 재시도 | 소진 시 오류 | [write 304–306](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L304) | 모델 timeout 미확인 |
| Model escalation | 조건부 구현 | 별도 작업자 모델 DraftError | 상위 모델 재실행 1회 | 실패·HOLD 구분 | [write 309–329](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L309) | 모든 실패에 승격 아님 |
| Budget control | 부분 구현 | 작성 블록·세션 | 응답 후 callback·DB count | 초과 예외 | [usage 26–40](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/usage.py#L26) | 전체 실행 단일 상한 미확인 |
| Human-in-the-loop | 구현 | ACTION 결과 | interrupt·승인 API | 거절 종료 | [approval 9–13](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L9) | 외부 행동 전체가 승인 뒤는 아님 |
| Approval revalidation | 부분 구현 | 사건 종류별 | 상태·지문 비교 | invalid/mismatch | [store 417–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L417) | TTL 적용 예외·UI 바인딩 없음 |
| Idempotency | 부분 구현 | seen·승인 전환·outbox | 기본키·조건부 update | 중복 insert 처리 | [store 335–342, 386–392, 468–478](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L335) | 전 단계 원자성 아님 |
| Execution ledger | 부분 구현 | 작성 모델·승인·단계 | callback·DB | 일부 기록 실패 허용 | [run_log 69–87](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/run_log.py#L69) | 전체 호출·비용 미확인 |
| Recovery | 부분 구현 | 시작 시 상태 정리 | RUNNING 실패, DECIDING 복구 | 수동 재실행 필요 가능 | [store 457–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L457) | 단일 서버 전제 |
| Observability | 부분 구현 | 이벤트·선택적 LangSmith | callback·동의별 마스킹 | 로깅 실패 비차단 | [service 339–350](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L339) | 외부 Trace·개인정보 효과 미검증 |

### 15.2 Failure Recovery Matrix

| 장애 시나리오 | 기존 상태 | 예상 복구 상태 | 복구 코드 | 미검증 위험 | 후속 검증 |
| --- | --- | --- | --- | --- | --- |
| 1 실행 중 종료 | RUNNING | 시작 시 FAILED, 선점 기록 표시 시 해제 | [recover 457–462](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L457) | 선점과 표시 사이 중단 | 격리 장애 주입 |
| 2 승인 대기 재시작 | PENDING | 상태 유지, checkpoint로 재개 가능 구조 | [service 212–227](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L212) | DB 지속성·checkpoint 일치 | SQLite/Postgres 재시작 |
| 3 승인 처리 중 종료 | DECIDING | outbox 없으면 PENDING | [recover 463–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L463) | checkpoint 재개 위치·거절 기억 누락 | 각 경계 장애 주입 |
| 4 outbox 후 상태 갱신 전 종료 | DECIDING | outbox 있으면 SENT | [recover 463–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L463) | 결과·알림 기록 불일치 | 재시작 후 상태 대조 |
| 5 모델 실패 | RUNNING | retry 소진 또는 일반 오류면 FAILED, 조건부 승격 | [write 304–329](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L304) | 공급자별 오류 분류·timeout | mock 오류 주입 |
| 6 결과 검증 실패 | RUNNING | 출처 오류면 HOLD 경로, 검사 예외는 ID 검사 계속 | [write 72–78, 519–532](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L72) | 의미 오류가 남은 채 진행 가능 | mock 검사 실패 |
| 7 checkpoint와 run 불일치 | PENDING/DECIDING | 일반 재개 예외 시 PENDING; 포괄 reconciliation 미확인 | [service 226–230](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L226) | 영구 재개 실패 | 격리된 불일치 재현 |
| 8 Slack 오류 | RUNNING/DECIDING | 결과에 실패 기록 후 계속 시도 | [service 201–210](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L201) | 원격 수신 성공 후 응답 실패 시 불확실 | mock 전송·중단 |
| 9 선점 중 종료 | RUNNING | claimed 기록이 있는 경우에만 해제 | [service 123–125](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L123) | 두 트랜잭션 사이 잔류 선점 가능성 | 경계별 fault injection |
| 10 다중 서버 | 모든 RUNNING/DECIDING | 시작 시 전역 정리 가능 | [store 457–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L457) | 살아 있는 다른 worker 상태 정리 가능성; lease 미확인 | 격리 DB·두 worker |

### 15.3 Validation Matrix

| 검사 항목 | 검사 방식 | 실행 시점 | 실패 처리 | 재시도 | 비용 | 근거 |
| --- | --- | --- | --- | --- | --- | --- |
| 출처 ID·존재 | 규칙·허용 집합 | Agent 결과 후 및 최종 | 남으면 SourceError→조건부 승격 후 HOLD | 수정 최대 2회, 조건부 전체 1회 | 규칙 0; 수정 모델 비용 | [write 552–570](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L552) |
| 문장 근거·없는 경력 | LLM 판단 | 선택적 서버 검사 | 문제 기록·수정; 검사 예외 시 ID 검사 계속 | 수정 최대 2회 | 모델 비용 | [draft_check 270–305](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/draft_check.py#L270) |
| 숫자·기간 | 기간 서버 계산, 의미 검사 모델; 선호 편집 전후 숫자 비교 | 입력 구성·선택적 편집 | 편집 이상 시 이전 글 사용 | 편집 실패 시 원문 | 계산 0, 모델 비용 가능 | [write 487–503, 527–529](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L487), [wishes 41–53](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/wishes.py#L41) |
| 공고 변경·내부명 | 규칙 | 선택적 검사 | 문제 기록·수정, 잔여 문제가 항상 승인 차단은 아님 | 최대 2회 | 수정 모델 비용 | [draft_check 297–313](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/draft_check.py#L297) |
| 필수 항목·형식 | 조정자 지시·검사 일부 | 작성·검토 | 선택적 재작성 | 프롬프트 요청·서버 수정 | 모델 비용 | [write 232–252](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L232) |
| 사용자 선호 | 모델 편집·규칙 비교 | 검사 후, 최종 출처 전 | 오류·새 숫자/출처 시 원문 | 구현 경로 확인 범위 내 1회 | 모델 비용 | [wishes 57–77](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/wishes.py#L57) |

### 15.4 Budget Coverage Matrix

| 모델 호출 경로 | 호출 제한 | 토큰 계측 | 예산 포함 여부 | 실패 처리 | 근거 |
| --- | --- | --- | --- | --- | --- |
| Embedding | 인덱스·검색에 따라 | 별도 embedding 호출 | 작성 track 바깥; 통합 미확인 | 경로별 오류/fallback | [vector 24–53](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/vector_search.py#L24) |
| RAG 재확인 judge | 요건·최대 검색 시도에 따라 | 공통 callback 수집 여부 미확인 | 작성 track 바깥 | 오류 시 규칙 유지 | [verify 55–97](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/verify.py#L55) |
| RAG 추가 탐색 finder | 마지막 시도 미해결 요건 | 공통 callback 수집 여부 미확인 | 작성 track 바깥 | 빈 결과/오류 | [verify 100–115](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/verify.py#L100) |
| Coordinator·세 subagent | 역할별 일시 오류 최대 2회 | LLM callback | 같은 작성 track 범위 | 오류·조건부 승격 | [write 304–325](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L304) |
| 결과 검사·수정·선호 편집 | 수정 최대 2회 | LLM callback | 작성 track 범위 | 검사 오류 기록·ID 검사; 한도 예외 | [write 517–532](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L517) |
| 상위 모델 재실행 | 조건부 1회 | 같은 budget 객체 | 작성 track 범위 | 실패 또는 SourceError | [write 317–329](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L317) |
| 화면 RAG | 별도 요청별 제한 | 별도 track | Agent 실행 장부와 별도 | 모델 실패 fallback | [career_rag 256–275, 415–428](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L256) |

### 15.5 External Action Matrix

| 외부 행동 | 실행 주체 | 사용자 승인 필요 여부 | 권한 통제 | 실제 또는 모의 | 근거 |
| --- | --- | --- | --- | --- | --- |
| 초안 발송 | 그래프 send | 승인·재확인 후 | 세션·상태·지문 | DB 모의 outbox, 실제 이메일 아님 | [approval 16–29](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/approval.py#L16) |
| 준비 Slack | 서비스 | 초안 승인 전 가능 | 시연 설정·키·메시지 조건 | 실제 외부 전송 코드, 미실행 | [service 180–188](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L180) |
| 승인 Slack | 서비스 | 해당 승인 후 조건부 | 시연 설정·키 | 실제 외부 전송 코드, 미실행 | [service 233–238](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L233) |
| 스케줄 알림 | daily/reminders | 개별 초안 승인과 별도 | 설정·연결·시연 조건별 | Slack/자기 메일 코드, 미실행 | [main 450–475, 553–583](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L450) |
| Google 일정 변경 | 사용자 API·서비스 | 개별 요청, 그래프 승인과 별개 | 계정 연결·scope | 외부 API 코드, 미실행 | [main 523–539](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L523) |
| 모델·임베딩 | 서비스·Agent | 초안 승인 전 가능 | 모델 설정·키 | 외부 API 코드, 미실행 | [write 67–74](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L67) |

### 15.6 Harness Improvement Matrix

| 개선 사항 | 변경 내용 | 기존 실험 결과 | 효과의 근거 | 한계 | 추가 검증 |
| --- | --- | --- | --- | --- | --- |
| 작업 프롬프트·도구 절약 | 파일 목록·중복 읽기 억제·역할 위임 | 검사 끔 13/21 vs 기준 2/21 | [agent_quality 66–81, 138–145](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L66) | 다른 변경과 결합 | 개별 ablation |
| 서버 검사·수정 | 출처·변경·의미 검사와 수정 | 2차a 20/21 | [기록 120–128](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L120) | 모델 채점·작은 표본 | 독립 반례·실패 주입 |
| 재시도 | 일시 오류만 최대 2회 | 기준 완료 12/21→최종 21/21 | [기록 120–142](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L120) | 동시 변경으로 기여 분리 불가 | 오류 유형별 비교 |
| 더 나은 수정·기간·내부명·전체 경력 | 단계 5~8 | 최종 19/21, 양쪽 채점 18/21 | [기록 100–112, 166–172](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L100) | 동일 사례로 반복 개선 | 미공개 독립 평가 |
| 모델·추론 강도 | 같은 모델, 역할 강도 비교 | 17/21·18/21·16/21 | [기록 194–204](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L194) | 채점 흔들림·작은 표본 | 반복·블라인드 비용 비교 |

## 16. 주요 기술적 강점

HARNESS-001의 명시된 역할·승인 경계, HARNESS-003의 조건부 상태 전이·outbox 키, HARNESS-005의 검증·수정·실패 기록, HARNESS-008의 비교 실험과 오류 공개는 교육적 가치가 있다. 정적 코드 확인은 실행 강제력이나 보안 안전성 보증이 아니다.

## 17. 주요 한계 및 개선 권고

- **HARNESS-001 / D-02,D-08 / CODE_VERIFIED, NOT_VERIFIED / P1 (강점과 한계):** 명시 도구는 조회이고 역할별 쓰기 설정·모의 outbox 경계가 있다. 읽기는 전체 허용, 기본 도구 전수·강제력은 미확인 ([write 281–285, 394–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L281)). 영향: 프롬프트 제한을 권한 보장으로 오해할 수 있다. 권고: 라이브러리 버전별 최소 권한·거부 동작을 격리 환경에서 검증한다.
- **HARNESS-002 / D-03 / CODE_VERIFIED, INFERRED / P1:** 서버 초안 지문은 재확인하지만 표시된 버전은 승인 요청에 전달되지 않는다 ([client 243–247](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/src/features/backend/client.ts#L243), [service 219–227](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L219)). 영향: 사용자가 본 내용과 서버 승인 시점의 동일성은 별도로 증명되지 않는다. 권고: 표시 버전 식별자를 승인 요청에 결합하고 불일치 시 재검토한다.
- **HARNESS-003 / D-04,D-05 / CODE_VERIFIED, INFERRED / P1 (강점과 한계):** seen 기본키·CAS·outbox 키가 있으나 선점과 claimed 표시, 재확인과 발송·상태·알림은 별도 트랜잭션이다 ([store 335–342, 386–392, 468–478](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L335), [service 123–125](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L123)). 영향: 장애 경계의 잔류 선점·상태 불일치 가능성. 권고: 원자적 상태 전이와 outbox 패턴을 검토하고 fault injection으로 확인한다.
- **HARNESS-004 / D-03,D-05 / CODE_VERIFIED, INFERRED / P1:** TTL 72시간은 공고 사건 경로에 적용되고 일부 다른 사건은 먼저 반환한다; recover는 단일 서버 전제다 ([store 417–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L417)). 영향: 사건별 만료 정책과 다중 worker 복구가 다르다. 권고: 사건별 만료 정책을 명시하고 worker 소유·lease를 검토한다.
- **HARNESS-005 / D-05 / CODE_VERIFIED / P1 (강점과 한계):** 서버 검사는 최대 두 번 수정하나 검사 예외 시 최종 ID 검사만 계속한다 ([draft_check 354–382](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/draft_check.py#L354), [write 519–532](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L519)). 영향: 의미 검사 실패나 잔여 문제만으로 항상 승인 차단하지 않는다. 권고: 필수 검사 실패 시 명시적 위험 정책·UI 표시를 정의한다.
- **HARNESS-006 / D-06 / CODE_VERIFIED, NOT_VERIFIED / P1:** 20만 상한은 작성 블록의 LLM 응답 종료 후 집계되고 사전 예약이 아니다. 검색 judge/finder·embedding은 같은 범위 포함을 확인하지 못했다 ([usage 26–40](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/usage.py#L26), [write 309–329](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L309)). 영향: 전체 비용·사전 상한 과신 가능성. 권고: 요청별 전체 호출 장부와 사전/사후 예산 정책을 설계한다.
- **HARNESS-007 / D-07,D-08 / CODE_VERIFIED, NOT_VERIFIED / P2:** 동의별 Trace 마스킹·진행 기록은 존재하지만 로그 실패를 허용하고 서비스의 Slack은 승인 전에도 조건부 발생한다 ([service 180–188, 339–350](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L180), [run_log 69–87](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/run_log.py#L69)). 영향: 완전 감사·모든 행동의 사전 승인으로 볼 수 없다. 권고: 기록 누락·외부 행동 정책·보존을 분리 검증한다.
- **HARNESS-008 / D-01,D-05 / DOCUMENTED / P2 (강점):** 기존 자료는 개선 전후·검사 끔 비교와 채점 한계를 함께 공개한다 ([agent_quality 114–172](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L114)). 영향: 설계 개선의 검증 가능성을 높이나 인과관계·일반화는 확정할 수 없다. 권고: 고정된 독립 데이터와 개별 ablation을 수행한다.

## 18. 교육적 활용 가치

승인 대상 식별과 서버 지문의 차이, 조건부 DB 전이와 전체 트랜잭션 경계, 모델 종료 후 토큰 상한, 규칙/모델 혼합 검사 및 fail-open 경로는 신뢰성 설계 토론 사례다. 학생의 실험 기록과 실패 공개를 함께 살펴보되 실제 안전성을 정적 코드만으로 채점하지 않는다. 강의 원본 비교는 H 영역에 남긴다.

## 19. D-01~D-08 판정

| ID | 판정 | 사유 |
| --- | --- | --- |
| D-01 | PASS | 규칙·선택적 모델 판단과 종료 예외를 정적으로 구분. HARNESS-008 |
| D-02 | PARTIAL | 역할 설정 확인, 프레임워크 강제·기본 도구 미검증. HARNESS-001 |
| D-03 | PARTIAL | 승인·지문·사건별 재확인 확인, 사용자 표시 바인딩·실행 미검증. HARNESS-002/004 |
| D-04 | PARTIAL | 국소 키·CAS 확인, 전체 원자성·동시성 미검증. HARNESS-003 |
| D-05 | PARTIAL | 재시도·검사·복구 정책 확인, 장애 재현 미실행. HARNESS-003/005 |
| D-06 | PARTIAL | 작성 블록·사후 callback 범위 확인, 전체 실행 예산 불확실. HARNESS-006 |
| D-07 | PARTIAL | 기록·동의별 마스킹 코드 확인, Trace·개인정보 효과 미검증. HARNESS-007 |
| D-08 | PARTIAL | 모의 outbox와 서비스 외부 행동 경계 확인, 실제 호출·권한 미검증. HARNESS-001/007 |

## 20. 후속 검증 후보 및 미검증 사항

- 승인 대상·동시성: 격리 테스트 환경에서 `cd backend; python -m pytest tests/test_safety.py`를 후보로 한다. 설치된 의존성과 가상 데이터 필요; 외부 API 차단, 비용 0 예상. 성공 조건은 화면 버전 불일치 및 중복 승인 사례의 명시적 기대 결과 확인이며 기존 테스트가 해당 범위를 다 다루는지는 먼저 검토한다.
- 복구·다중 worker: 격리된 테스트 Postgres와 별도 승인 후 `python -m pytest tests/test_postgres.py`를 후보로 한다. 실제 장애 경계와 두 worker 시나리오가 기존 테스트에 있는지 먼저 확인한다. 비용은 테스트 DB 운영비 외 모델 호출 0 예상; 성공 조건은 각 경계의 상태·checkpoint·outbox 일치다.
- 예산·모델 오류: API 없는 mock 모델로 callback·실패 주입 테스트를 별도 설계한다. 환경은 격리 테스트, 비용 0 예상; 성공 조건은 작성 전후 호출별 장부와 초과 처리 범위를 확인하는 것이다. 명령은 테스트 설계 후 확정한다.
- 프레임워크 권한, 실제 외부 Trace와 마스킹, 개인정보 삭제, Prompt Injection 방어, 실제 Slack 중복·수신은 미검증이다. 외부 서비스·유료 모델·LIVE 검증은 교수자 사전 승인 후 별도 범위에서만 수행한다. 제안 명령은 실행하지 않았다.

## 21. 종합 결론

Agent Harness는 규칙 분기, 역할별 설정, 초안 검사, 사람 승인, 지문 재확인, 국소 중복 방지와 복구·관측 수단을 갖춘다. 사용자에게 표시된 초안과 승인 요청의 명시적 결합, 전체 트랜잭션·다중 worker 안전성, 검사 실패 정책과 전체 예산 계측은 후속 검증이 필요하다. 기존 개선 수치는 문서상의 실험 결과이며 실제 안전성 전체가 검증되었다는 뜻은 아니다.
