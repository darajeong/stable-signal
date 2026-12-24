# STEP 08 — Agent 비용 효율 및 성능 정적 조사

## 1. 조사 개요

기준 커밋 `487e60ea872c2317e24a8f16321056b1ad7a67d0`에서 F-01~F-07을 정적 조사했다. 링크는 별도 SHA가 없으면 고정 기준이다. STEP 03~07의 증적을 재사용하며 신규 테스트·모델·임베딩·LIVE·부하 측정 및 패키지 설치는 하지 않았다. STEP 07 정적 조사는 완료, 독립 실행은 교수자 지시에 따라 **BLOCKED_DEFERRED**, E-07은 `NOT_VERIFIED`다. 미실행은 학생 기능의 실패를 뜻하지 않는다 ([테스트 보고서](05_TEST_EVALUATION.md)).

`DOCUMENTED`는 기존 기록, `CODE_VERIFIED`는 정적 코드, `INFERRED`는 근거 기반 해석, `NOT_VERIFIED`는 미확인, `SIMULATED`는 명시적 가정으로 산술 계산한 수치다. 신규 TEST_VERIFIED/LIVE_VERIFIED는 없다. 기존 금액은 저장소의 추정치로 현재 공급자 청구 가격이 아니며 외부 가격은 조회하지 않았다.

## 2. 전체 모델 호출 구조

```mermaid
flowchart LR
 IN[사건 입력] --> RET[검색 및 규칙]
 RET -. 조건부 .-> EMB[임베딩]
 RET -. 조건부 .-> J[근거 judge finder]
 RET --> DEC[판단]
 DEC -->|ACTION 작성| TRACK[작성 블록 track]
 TRACK --> A[Coordinator 및 세 역할]
 A --> V[선택적 결과 검사 수정]
 V --> W[선택적 선호 편집]
 W --> ESC[조건부 상위 모델 재실행]
 SCREEN[화면 AI 매니저] --> SE[별도 검색 임베딩]
 SE --> ST[별도 모델 track]
```

조건부 호출과 실패 처리는 [service 83–89](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L83), [search 295–324](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L295), [write 309–329, 487–532](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L309), [career_rag 365–434](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L365)을 따른다. 필요한 호출 수는 입력·요건·모델 응답에 따라 달라지므로 전체 고정 횟수는 없다.

### Model Call Matrix

| 호출 경로 | 모델 | 호출 조건 | 호출 횟수 | 계측 범위 | 필요성 | 개선 방향 |
| --- | --- | --- | --- | --- | --- | --- |
| Embedding | 기본 text-embedding-3-small, 설정 가능 | 벡터 검색/화면 임베딩 활성화 | 최초 색인·질의/캐시 미스에 따름 | 작성 블록 바깥, 단일 실행 합산 미확인 | 의미 검색 | 캐시·색인 갱신, 키워드 대비 실험 |
| 근거 judge | MODEL_LIGHT 또는 MODEL | judge 켜짐·후보 존재·일부 요건 | 미해결 요건·검색 시도에 의존 | 작성 track 바깥, 전체 장부 미확인 | 후보 의미 확인 | 불확실할 때만 호출 |
| 근거 finder | MODEL_LIGHT 또는 MODEL | fallback 켜짐·최종 재검색 후 미해결 | 해당 요건별 | 작성 track 바깥 | 어휘 검색 누락 보완 | 제한적 fallback·호출별 평가 |
| Coordinator | MODEL | Agent 작성 경로 | 응답/도구 흐름에 따라 가변 | 작성 track | 계획·통합 | 단순 작업은 단일 호출 비교 |
| Posting analyst | MODEL_LIGHT 또는 MODEL | 조정자 위임 시 | 가변, 프롬프트상 1회 요청 | 작성 track | 공고 비교 | 서버 추출 결과 재사용 검토 |
| Career matcher | MODEL_LIGHT 또는 MODEL | 조정자 위임 시 | 가변, 프롬프트상 1회 요청 | 작성 track | 근거 매칭 | 서버 점수와 중복 측정 |
| Writer | MODEL | 조정자 위임 시 | 생성·재위임에 따라 가변 | 작성 track | 근거 기반 생성 | 출력 길이·역할 대안 평가 |
| 결과 품질 검사 | writer 모델 | `DRAFT_CHECK`·Agent 결과 | 검사 내용 및 반복에 따라 가변 | 작성 track | 근거·변경점 등 검사 | 불확실 사례에 선택 적용 검토 |
| 결과 수정 | writer 모델 | 검사 문제 발견 | 최대 2라운드, 각 재검사 포함 | 작성 track | 문제 복구 | 재시도별 예산·효과 측정 |
| 사용자 선호 반영 | writer 모델 | wishes·본문 존재 | 편집 호출, 재시도는 호출 helper 설정에 따름 | 작성 track | 선호 반영 | 단순 형식은 규칙 대안 비교 |
| 일시 오류 재시도 | 해당 역할 모델 | 일시 오류 판정 | middleware 최대 2회 재시도 | track 내 성공 callback 기준; 실패 메타데이터 미확인 | 일시 장애 회복 | timeout·재시도 예산 계측 |
| 상위 모델 재실행 | MODEL | 별도 light 사용 중 DraftError | 전체 작성 최대 1회 | 같은 작성 track | 작업자 실패 회복 | 실패 역할만 재실행 검토 |
| 화면 AI 매니저 | 설정된 선택 모델 | `/rag/ask` 모델 설정 | 생성·검사·조건부 재작성, 입력별 가변 | 별도 track; embedding 별도 | 대화·개인화 | 질문 복잡도별 라우팅 |

네 개 사용자 정의 검색 도구 자체는 조회이지만 선택한 검색 방식에 따라 벡터 임베딩이 발생할 수 있다. `write_todos`/`task` 호출 수는 모델이 결정하며 모든 위임이 실제 실행됐다고가정하지 않는다. 화면 RAG `ask`는 결과가 없을 때 추가 문서로 다시 묻고, 숫자·출처 및 rewrite 검사를 거쳐 재작성할 수 있다. [career_rag 365–434](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L365).

## 3. 토큰 및 비용 계측

[usage 13–67](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/usage.py#L13)은 모델 이름 접두어별 input/output/total을 모으고 `sum((input*입력단가 + output*출력단가)/1,000,000)`을 소수 6자리로 산출한다. 저장소의 100만 토큰당 추정 단가 `(입력, 출력)`는 `gpt-6-luna=(0.10,0.50)`, `claude-sonnet-5-5=(2,10)`, `claude-opus-5-5=(4,20)` 달러다. 알 수 없는 모델이 하나라도 있으면 총 비용은 `None`이다. 이는 코드에 고정된 추정 단가이지 실제·현재 청구 단가가 아니다.

보고 필드는 모델별 input·output·total과 합계다. 캐시된 입력·reasoning 세부 항목의 별도 단가/별도 보고는 해당 `report`와 `cost`에서 확인되지 않는다. 실제 공급자 메타데이터가 이들을 input/output에 어떻게 포함하는지는 미검증이다. 실패 호출이 usage metadata를 반환하지 않으면 비용 누락 가능성이 있다. 성공 응답의 재시도와 subagent는 같은 작성 블록 callback 문맥에 속하도록 설계되어 있으나 모든 공급자·동시 실행에서 완전 계량되는지는 독립 검증하지 않았다. embedding 비용은 이 chat-model 장부의 명시 필드에 없다.

## 4. 비용 계측 누락 범위

```mermaid
flowchart LR
 A[사건 전체] --> B[검색 전처리]
 B --> E[임베딩]
 B --> J[judge finder]
 B --> W[run_with_roles track]
 subgraph REC[같은 작성 track 범위]
 W --> R[역할 모델]
 R --> C[검사 수정 선호]
 C --> X[조건부 상위 모델 재실행]
 end
 E -. 통합 장부 미확인 .-> TOTAL[전체 실행 비용]
 J -. 통합 장부 미확인 .-> TOTAL
 REC --> TOTAL
```

### Cost Coverage Matrix

| 비용 항목 | 현재 계측 | 상한 적용 | 누락 가능성 | 근거 |
| --- | --- | --- | --- | --- |
| 작성 역할·subagent | callback 모델별 토큰·추정 비용 | 작성 블록 200,000 기본 | 메타데이터 누락·실패 호출 | [write 309–330](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L309) |
| 검사·수정·선호 | 작성 track 내 | 같은 블록 | 실패 응답 usage·범위 검증 필요 | [write 517–532](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L517) |
| judge·finder | 모델 호출 코드·별도 평가 사용량 기록 | 작성 track 이전 | 전체 run 장부·상한 포함 미확인 | [verify 55–115](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/verify.py#L55) |
| embedding | 캐시·호출 코드 | 작성 track 전/별도 | embedding 토큰·가격 명시 미확인 | [career_rag 119–142](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L119) |
| 화면 AI 매니저 | 요청별 별도 track | 별도 한도 | 전체 Agent 비용과 합산 안 됨; 검색 embedding 별도 | [career_rag 365–428](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L365) |
| LLM 채점·서버·DB·Trace | 프로젝트 평가/운영 비용 별도 | 통합 상한 미확인 | 본문 추정 실행당 금액에 포함 가정 불가 | [agent_quality 114–118](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L114) |

## 5. 단일 LLM 비교 실험

### Cost-Quality Comparison Matrix

| 실행 방식 | 토큰 | 시간 | 비용 | 품질 지표 | 검증 한계 |
| --- | --- | --- | --- | --- | --- |
| 단일 LLM | 3,791 | 12.1초 | $0.0011 추정 | 출처 검사·S01 공고 변경 2항 통과 | 1회, 1,168자, 완전한 품질 평가 아님 |
| Deep Agents | 129,247 | 86.2초 | $0.0163 추정 | 같은 범위 통과, 중간 파일·역할 기록 | 1회, 2,259자, 개선 전 R01 |

[compare_single 1–25](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/compare_single.md#L1): 2026-12-17 같은 모델·S01·공고/이전 버전/경력/근거/적합도, 단일 호출 1회 vs Deep Agents 24회·도구 40회. 기록값 기준 Deep Agents는 토큰 **34.09배(+3,309.3%)**, 시간 **7.12배(+612.4%)**, 비용 **14.82배(+1,381.8%)**다. 비율은 반올림된 달러에 기초한다. 판단은 서버 규칙이며 결과 길이와 경로가 달라 완전한 동등 품질 실험이 아니다. 다중 역할의 중간 파일·권한·복구는 설계상 가치가 있으나 이 단일 사례에서 비용 대비 효과가 계량된 것은 아니다. 저렴한 단일 호출이 기록된 제한적 검사를 통과한 것은 확인되지만 다른 작업의 동등 품질은 미검증이다.

## 6. Harness 개선 전후 비교

[agent_quality 114–145, 166–172](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L114)의 7사례×3회 기록: 필수 조건 2/21→19/21, 두 모델 모두 18/21, 완료 12/21→21/21, 평균 토큰 141,000→106,000 (**24.82% 감소**), 실행당 $0.0176→$0.0149 (**15.34% 감소**), 품질 통과 결과물당 $0.185→$0.016 (**91.35% 감소**), 중앙시간 77→69초 (**10.39% 감소**). 실행당 비용과 통과 결과물당 비용은 분모가 다르다.

표시된 반올림 평균을 이용한 검산: 21×$0.0176/2=$0.1848≈$0.185, 21×$0.0149/19≈$0.01647≈$0.016이다. 각각 전체 평가 실행 비용을 평균×21로 환산하면 약 $0.3696/$0.3129이나 반올림을 사용한 **계산치**이고 원본 총 청구액은 아니다. 이 값들은 실패 실행을 포함한 전체 실행비를 기준으로 한 통과 결과물당 지표이며, **완료한 실행당 비용**, LLM 채점 비용 및 실패 호출별 실제 과금의 정확한 분리는 확인되지 않았다. 비용과 성공률 변화는 여러 변경이 함께 적용된 작은 표본으로 개별 원인의 인과관계를 확정할 수 없다.

## 7. 토큰 소비 최적화

[agent_quality 54–59, 72–80](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L54)은 기준 실행에서 coordinator·writer의 반복 파일 탐색·읽기·재수정과 호출 누적을 기록하고, 이후 파일 목록 전달·직접 읽기 제한·서버 검사로 개선했다고 설명한다. 이는 해당 실행 기록이고 현재 모든 실행의 낭비를 입증하지 않는다. 현재도 조정·분석·매칭이 서버 `extract/matching`과 일부 중복될 가능성, 긴 prompts/전체 프로젝트 context, 검증·수정 반복, light 실패 시 전체 재실행 가능성이 있다(INFERRED). 각 단계의 실제 호출·중복률은 미측정이다. 추론 강도 실험은 low와 기본의 차이가 채점 변동 범위에 있고 writer high는 이 실험에서 비용·시간이 늘었다 ([agent_quality 193–204](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L193)).

## 8. 모델 및 실행 전략

```mermaid
flowchart TD
 I[입력 복잡도와 위험 평가] --> R{규칙으로 충분한가}
 R -->|예| D[결정론 규칙 또는 템플릿]
 R -->|아니오| L{단일 생성으로 검증 가능한가}
 L -->|예| S[검색 및 단일 LLM]
 L -->|복합 도구와 권한 필요| A[Agent 또는 Deep Agents]
 S --> V[조건부 검증과 승격]
 A --> V
```

위는 **개선 제안**, 현재 자동 라우터가 아니다. 비용보다 근거 정확성·승인·권한을 선행 기준으로 하고 단일 tool-calling Agent와 workflow+LLM도 비교한다.

### Execution Strategy Matrix

| 사건·기능 | 현재 방식 | 필요한 복잡도 | 권장 방식 | 선택 근거 |
| --- | --- | --- | --- | --- |
| 1 신규·변경 | 규칙 검색 후 모델 설정 시 Deep Agents | 변경점·근거·문서 작성 | workflow+단일 LLM 대조, 위험 시 다중 역할 | S01 단일 사례의 제한적 통과; 일반화 불가 |
| 2 재도전 | 규칙·조건부 Deep Agents | 이력·이유·작성 | 검색+단일 또는 workflow+LLM | 부정확한 과거 사유 방지·검증 필요 |
| 3 공고 흐름 | 규칙 템플릿 | 순위·근거 | 현 규칙 우선 | 단순 순서 변경은 규칙 비교 가능 |
| 4 공시 | 관련성 규칙·조건부 Agent | 공시·경력 결합 | workflow+LLM, 복잡 시 다중 | 원문 근거와 위험 기반 검증 |
| 5 서류 합격 | 규칙·조건부 Agent | 면접 자료 생성 | 단일 LLM vs 다중 역할 평가 | 다중 자료 처리 이득 미측정 |
| 6 지원서 수치 | 규칙 템플릿 | 수치 대조 | 결정론 규칙+승인 | 원문 수치 보존 중요 |
| 7 마감 | 규칙 템플릿 | 일정·상태 | 결정론 규칙 | 모델 불필요한 시간·상태 판단 |
| 8 면접 전날 | 검색·규칙 브리핑 | 정보 정리 | 검색+템플릿; 필요 시 단일 LLM | 기본 결과물은 규칙, 검색 judge는 별도 가능 |
| 화면 AI 매니저 | 별도 검색·모델 | 질문에 따라 다양 | 경량 검색·단일 LLM, 불확실 시 검증 | 기존 별도 경로, 비용·품질 계측 필요 |
| 고위험 복합 작업 | 현재 일반 Agent 경로로 한정 | 다단계 권한·자료 | 단일 tool-calling Agent 또는 Deep Agents를 비교 | 역할 격리가 실제 이득일 때만 채택 |

현재 사건 경로는 [graph 27–65](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/graph.py#L27), [write 43–79](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L43). 권고는 실험 전 제안이다.

## 9. 계층적 비용 통제

현재 [config 26–34](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/config.py#L26)의 작성 토큰 200,000, 세션 실행 30, 화면 RAG 세션당 80·전체 2,000은 기본 설정이다. `DailyLimit`은 프로세스 메모리이며 재시작 시 리셋된다. `rag_limit`와 `ai_limit`는 별도 객체이므로 합쳐진 전 서비스 전역 2,000으로 간주하지 않는다 ([main 255–276](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/main.py#L255), [career_rag 439–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L439)). 모델 retry 최대 2회, 승인 실행 예산은 응답 후 callback 기준이며 초과 전 비용 예약이 아니다. 세션은 새로 생성될 수 있어 사용자·서비스 기간별 상한을 보장하지 않는다.

```mermaid
flowchart TD
 subgraph PROPOSED[개선 제안: 미구현]
 B[서비스 일 주 월 예산] --> U[사용자 기간 한도]
 U --> RUN[실행 전체 예상비 예약]
 RUN --> E[검색 임베딩 예산]
 RUN --> A[역할별 모델 예산]
 RUN --> V[검증 및 재시도 예산]
 A --> MAX[모델별 최대 출력 제한]
 E --> OBS[예상 대비 실제 사용량 및 이상 탐지]
 V --> OBS
 MAX --> OBS
 OBS --> ASK[필요시 사용자 승인 후 예산 상향]
 end
```

실행 전 잔여 예산, subagent별/검증별 할당, 일·주·월 사용자 및 서비스 상한, 모델 최대 출력, 예상 대비 실제 비용, 급증 탐지·승인 상향은 제안이다. 데이터 보존·실패 과금·동시 예약의 원자성도 함께 설계해야 한다.

## 10. 월간 운영 비용 시뮬레이션

`SIMULATED`: 일일 활성 사용자(DAU) × 1·3·5회/일 × 30일 × 실행당 금액. 모든 요청을 Agent 실행 1단위로 취급하는 가상 계산이다. 실제 사용자·매출을 추정하지 않는다. Deep 전용 $0.0163과 단일 전용 $0.0011은 같은 S01의 **단일 기록**이다. 혼합 가정은 규칙 50% × $0, 단일 35% × $0.0011, Deep 15% × $0.0163 = **$0.002830/실행**이다. 비율은 임의의 예시이며 각 방식의 동등 품질·적용 가능성을 가정하지 않는다. 금액은 USD, 기존 기록의 추정 단가 기준이다. 서버·DB·네트워크·임베딩·검색 judge/finder·화면 RAG·Trace·평가/채점·실패 재시도·세금 등은 제외한다. $0 규칙은 모델 비용만을 뜻한다.

### Monthly Cost Simulation Matrix

| 일일 활성 사용자 | 사용자당 일일 실행 수 | 실행 전략 | 월간 예상 비용 | 가정 및 제외 비용 |
| --- | --- | --- | --- | --- |
| 10 | 1 | Deep 전체 | $4.89 | 30일; 모델 외 비용 등 제외 |
| 10 | 1 | 단일 전체 | $0.33 | 30일; 모델 외 비용 등 제외 |
| 10 | 1 | 혼합 50/35/15 | $0.85 | 30일; 모델 외 비용 등 제외 |
| 10 | 3 | Deep 전체 | $14.67 | 30일; 모델 외 비용 등 제외 |
| 10 | 3 | 단일 전체 | $0.99 | 30일; 모델 외 비용 등 제외 |
| 10 | 3 | 혼합 50/35/15 | $2.55 | 30일; 모델 외 비용 등 제외 |
| 10 | 5 | Deep 전체 | $24.45 | 30일; 모델 외 비용 등 제외 |
| 10 | 5 | 단일 전체 | $1.65 | 30일; 모델 외 비용 등 제외 |
| 10 | 5 | 혼합 50/35/15 | $4.25 | 30일; 모델 외 비용 등 제외 |
| 100 | 1 | Deep 전체 | $48.90 | 30일; 모델 외 비용 등 제외 |
| 100 | 1 | 단일 전체 | $3.30 | 30일; 모델 외 비용 등 제외 |
| 100 | 1 | 혼합 50/35/15 | $8.49 | 30일; 모델 외 비용 등 제외 |
| 100 | 3 | Deep 전체 | $146.70 | 30일; 모델 외 비용 등 제외 |
| 100 | 3 | 단일 전체 | $9.90 | 30일; 모델 외 비용 등 제외 |
| 100 | 3 | 혼합 50/35/15 | $25.47 | 30일; 모델 외 비용 등 제외 |
| 100 | 5 | Deep 전체 | $244.50 | 30일; 모델 외 비용 등 제외 |
| 100 | 5 | 단일 전체 | $16.50 | 30일; 모델 외 비용 등 제외 |
| 100 | 5 | 혼합 50/35/15 | $42.45 | 30일; 모델 외 비용 등 제외 |
| 1,000 | 1 | Deep 전체 | $489.00 | 30일; 모델 외 비용 등 제외 |
| 1,000 | 1 | 단일 전체 | $33.00 | 30일; 모델 외 비용 등 제외 |
| 1,000 | 1 | 혼합 50/35/15 | $84.90 | 30일; 모델 외 비용 등 제외 |
| 1,000 | 3 | Deep 전체 | $1,467.00 | 30일; 모델 외 비용 등 제외 |
| 1,000 | 3 | 단일 전체 | $99.00 | 30일; 모델 외 비용 등 제외 |
| 1,000 | 3 | 혼합 50/35/15 | $254.70 | 30일; 모델 외 비용 등 제외 |
| 1,000 | 5 | Deep 전체 | $2,445.00 | 30일; 모델 외 비용 등 제외 |
| 1,000 | 5 | 단일 전체 | $165.00 | 30일; 모델 외 비용 등 제외 |
| 1,000 | 5 | 혼합 50/35/15 | $424.50 | 30일; 모델 외 비용 등 제외 |
| 10,000 | 1 | Deep 전체 | $4,890.00 | 30일; 모델 외 비용 등 제외 |
| 10,000 | 1 | 단일 전체 | $330.00 | 30일; 모델 외 비용 등 제외 |
| 10,000 | 1 | 혼합 50/35/15 | $849.00 | 30일; 모델 외 비용 등 제외 |
| 10,000 | 3 | Deep 전체 | $14,670.00 | 30일; 모델 외 비용 등 제외 |
| 10,000 | 3 | 단일 전체 | $990.00 | 30일; 모델 외 비용 등 제외 |
| 10,000 | 3 | 혼합 50/35/15 | $2,547.00 | 30일; 모델 외 비용 등 제외 |
| 10,000 | 5 | Deep 전체 | $24,450.00 | 30일; 모델 외 비용 등 제외 |
| 10,000 | 5 | 단일 전체 | $1,650.00 | 30일; 모델 외 비용 등 제외 |
| 10,000 | 5 | 혼합 50/35/15 | $4,245.00 | 30일; 모델 외 비용 등 제외 |

## 11. 실행 성능 및 병목

S01의 86.2초·24회 호출과 12.1초 단일 호출은 1회 기록이다. [execution_records 81–98](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/execution_records.md#L81)의 R06은 53.5초·93,643토큰이며 다른 코드 시점의 단일 사례다. README는 AI 재확인 배포 설정에서 1~3분을 설명한다. 프롬프트상 analyst/matcher의 동시 위임 요청은 실제 병렬 실행의 독립 증거가 아니다. 반복 모델 호출·큰 입력·검사·재시도는 잠재 병목이나 단계별 지연과 임계 경로는 측정하지 않았다. 처리량·P95·P99 수치는 제공하지 않는다.

## 12. 확장성

SQLite 기본 및 Postgres checkpoint 전환 코드가 있고 SQLite WAL·timeout 설정은 존재한다. [store 457–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L457)의 recovery는 단일 서버를 전제로 한다. 서비스 전체에 대한 durable queue·backpressure·사용자별 동시 실행 제한의 구현은 조사한 실행 경로에서 확인하지 못했다. 세션 실행 횟수와 동시 실행 제한을 혼동하지 않는다. 프로세스 메모리 벡터·화면 embedding 캐시·일별 제한은 프로세스 재시작/다중 worker에서 공유·유지되지 않는 구조다 ([vector_search 35–64](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/vector_search.py#L35), [career_rag 114–142, 439–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L114)). Postgres 전환 자체가 큐·멀티 worker 안전성을 보장하지 않는다. [DEPLOY 7–12, 55–57](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/DEPLOY.md#L7)은 무료 서버 cold start와 SQLite 지속성 한계를 문서화한다. 운영 배포는 LIVE로 확인하지 않았다.

## 13. 주요 기술적 강점

COST-001의 모델별 장부와 한도, COST-003의 단일 호출 비교, COST-004의 품질 대비 비용·실패 공개, COST-005의 역할별 모델·추론 강도 설정은 교육·개선의 출발점이다. 문서의 수치가 독립 재실행을 뜻하지는 않는다.

## 14. 개선 권고

공통 기준 SHA와 정적 검증은 1절. 각 발견은 확인 결과·영향·권고를 포함한다.

- **COST-001 / F-01,F-05 / CODE_VERIFIED / P2 (강점과 한계):** 작성 블록의 모델별 토큰·단가와 사후 상한이 존재한다 ([usage 26–67](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/usage.py#L26)). 영향: 작성 비용 추정에 도움이 되나 캐시·reasoning 할인과 실패 메타데이터는 별도 미확인. 권고: 세부 usage와 가격 버전을 기록한다.
- **COST-002 / F-01,F-05 / CODE_VERIFIED, NOT_VERIFIED / P1:** embedding·judge/finder는 작성 track 바깥이며 전체 장부 합산은 확인되지 않았다 ([search 295–308](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L295), [write 309–329](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L309)). 영향: end-to-end 비용과 상한 과소평가 가능성. 권고: 전체 호출을 run ID로 연결하고 비용 누락을 표시한다.
- **COST-003 / F-03,F-07 / DOCUMENTED / P2 (강점):** S01 동일 입력의 1회 비교와 품질 검사 범위를 공개했다 ([compare 1–25](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/compare_single.md#L1)). 영향: 비용 규모와 역할 trade-off를 논의할 수 있다. 권고: 독립 사례·반복·동일 출력 품질 기준으로 확장한다.
- **COST-004 / F-02,F-03 / DOCUMENTED / P2 (강점과 한계):** 실행당 비용 15.34% 감소와 통과 결과물당 91.35% 감소는 다른 분모다 ([agent_quality 120–128](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/agent_quality.md#L120)). 영향: 비용·품질을 함께 볼 수 있지만 수치 일반화는 불가하다. 권고: 채점비·실패비 포함 총비용을 분리한다.
- **COST-005 / F-04,F-05 / CODE_VERIFIED, DOCUMENTED / P2 (강점과 한계):** 역할별 모델·추론 강도·오류 재시도·조건부 전체 승격이 있다 ([write 289–329](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L289)). 영향: 경량화 선택은 가능하나 전체 재실행·중복 문맥이 비용을 키울 수 있다. 권고: 역할별 단계 계측·국소 재시도와 복잡도 라우팅을 비교한다.
- **COST-006 / F-05,F-06 / CODE_VERIFIED, INFERRED / P1:** 프로세스 메모리 일별 한도·캐시와 단일 서버 전제 복구는 다중 worker 공통 상한이나 안전성을 보장하지 않는다 ([career_rag 439–455](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L439), [store 457–465](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/store.py#L457)). 영향: 확장 시 한도·복구 일관성 위험. 권고: 공유 원자 카운터·worker lease·durable queue를 검토한다.
- **COST-007 / F-06 / INFERRED, NOT_VERIFIED / P2:** S01 지연·콜드 스타트 기록은 있으나 처리량·P95/P99·동시 부하 자료는 확인하지 못했다 ([DEPLOY 55–57](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/DEPLOY.md#L55)). 영향: 사용자 증가 시 용량을 산정할 수 없다. 권고: 별도 승인된 부하 실험과 단계별 latency 계측을 계획한다.

### Optimization Roadmap Matrix

| 개선 ID | 현재 문제 | 개선안 | 기대 효과 | 구현 난이도 | 검증 방법 | 우선순위 |
| --- | --- | --- | --- | --- | --- | --- |
| COST-002 | 전체 호출 비용 누락 가능 | embedding·judge·writer 통합 장부 | 총비용 가시성 | 중 | mock 사용량 합산 및 실패 주입 | P1 |
| COST-006 | 세션/프로세스 단위 한도 | 공유 일·주·월 사용자/서비스 예산, 예약 | 예산 우회·동시 초과 감소 | 높음 | 다중 worker 격리 테스트 | P1 |
| COST-001 | 사후 상한·세부 항목 불명 | 사전 예산·최대 출력·가격 버전 | 초과 비용 제어 | 중 | mock overshoot 및 가격 누락 검증 | P2 |
| COST-003 | 단일 사례 비교 | 독립 사례·동일 품질·반복 ablation | 실행 방식 선택 근거 | 중 | 사전 승인된 블라인드 평가 | P2 |
| COST-004 | 채점·실패 비용 미분리 | 전체 실험 및 실패별 장부 | 비용 대비 품질 비교 | 중 | 비용 표본 재계산·정산 대조 | P2 |
| COST-005 | 중복 문맥·전체 재실행 가능 | 역할별 예산·국소 재시도·복잡도 라우팅 | 불필요 호출 감소 가능 | 높음 | 단계별 품질·호출수 비교 | P2 |
| COST-007 | 부하·분위수 미측정 | queue/backpressure·단계 지연·이상 탐지 | 운영 용량 가시성 | 높음 | 승인된 가상 데이터 부하 테스트 | P2 |

## 15. 교육적 활용 가치

모델별 사용량 수집과 unknown 가격 처리, 같은 입력의 단일·다중 역할 비교, 품질 통과 분모를 바꾼 비용 지표, 검사 ablation, 역할별 모델·추론 강도 실험은 좋은 수업 자료가 될 수 있다. 동시에 사후 callback의 한계, 전체 비용 경계, 작은 사례에서의 인과추론, 실패·채점비 포함 여부를 함께 가르친다. 강의 원본과 독자 기여 비교는 H 영역이다.

## 16. F-01~F-07 판정

| ID | 판정 | 사유 |
| --- | --- | --- |
| F-01 | PARTIAL | 작성 장부·기록 확인; 검색 및 embedding 전체 계측 미검증. COST-001/002 |
| F-02 | PARTIAL | 기존 지연·단가·비용 공식 확인; 분포·실제 청구 미검증. COST-004/007 |
| F-03 | PARTIAL | 단일 사례·품질 범위·개선 실험 대조; 일반화 불가. COST-003/004 |
| F-04 | PARTIAL | 기존 반복 사례와 개선·잠재 중복 확인; 현 낭비량 미측정. COST-005 |
| F-05 | PARTIAL | 역할별 모델·제한 구현 확인; 통합·기간별 상한 미검증. COST-001/002/006 |
| F-06 | PARTIAL | 아키텍처 병목·단일 서버 전제 검토; 처리량·부하 미측정. COST-006/007 |
| F-07 | PASS | README 단일 비교 수치를 원본 기록과 산술 대조; 독립 재실행 PASS 아님. COST-003 |

## 17. 미검증 사항

실제 과금·공식 현행 단가, 전 호출 누락 없는 사용량, 캐시·reasoning·실패 비용, 공급자 timeout, 각 역할 실제 호출수·병렬성, latency 분포·부하·P95/P99, 다중 worker·배포 비용은 미검증이다. 모델 평가·부하 실험에는 교수자의 별도 사전 승인이 필요하다. STEP 07 독립 실행은 보류되었고 E-07은 NOT_VERIFIED다. 운영 데이터·실제 사용자 수·매출은 추정하지 않았다.

## 18. 종합 결론

기존 기록은 다중 역할의 과정과 품질 검증에 드는 비용을 단일 호출과 비교할 출발점을 제공한다. 단, 작성 블록 장부는 전체 실행비와 구분해야 하고 작은 반복 사례의 수치로 운영 청구액이나 품질을 일반화할 수 없다. 우선 전체 호출 계측·공유 예산과 독립 품질 대비 실험이 필요하다. 월간 표는 그 범위를 명시한 가상 산술이다.
