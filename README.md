# Stable Signal

**관심 공고가 바뀌면 묻지 않아도 알아차리고, 정말 필요할 때만 근거가 붙은 경력기술서 수정안을 준비해 승인을 받는 이직 준비 에이전트**

2026 LangChain Personal Agent Hackathon 제출작 · 팀 **stable signal** (안형준, 정다라)

| 제출물 | 위치 |
| --- | --- |
| 배포 사이트 | https://stable-signal.vercel.app/demo (백엔드: Render, 첫 요청은 서버를 깨우느라 최대 1분) |
| 10쪽 설명서 | 제출 ZIP의 `Stable_Signal_설명서.pdf` |
| 3분 영상 | 제출 ZIP의 `Stable_Signal_영상.mp4` |
| 실행 기록 | 아래 [실행 기록](#실행-기록) 표, 자세한 내용은 [`data/eval/execution_records.md`](data/eval/execution_records.md), S01~S07 최종 결과는 [`data/eval/final_check.md`](data/eval/final_check.md) |
| 고정 커밋 | 설명서 10쪽에 적은 커밋 (커밋은 자기 번호를 스스로 담을 수 없어 여기에는 적지 않습니다) |

> 인물, 경력, 공고 내용은 모두 가상 데이터입니다. 회사 이름은 실제 기업명이고, 기업 분석 화면(`/companies`)의 재무와 공시는 금융감독원 DART의 실제 자료입니다. 그 밖의 화면과 에이전트 시연에 나오는 재무·공시는 가상 예시입니다. 실제 지원이나 메일 발송은 일어나지 않고, 승인하면 보낸 기록에만 남습니다.

## 한눈에

| | |
| --- | --- |
| **누구를 위해** | 이직을 준비하는 경력직. 관심 공고 몇 개를 정해 두고 지원서를 준비하는 사람 |
| **언제 움직이나** | 관심 공고가 새로 올라오거나 바뀌었을 때(공고 신규·변경 게시). 그 밖에 예전에 떨어지거나 철회한 회사에 새 공고가 떴을 때(사건 2), 최근 공고 5건이 쌓였을 때(사건 3), 지원 중인 회사에 공시가 올라왔을 때(사건 4), 서류 합격으로 바뀌었을 때(사건 5), 지원서를 저장했을 때(사건 6), 마감 3일 전(사건 7), 면접 전날(사건 8) |
| **무엇을 만드나** | 경력기술서 수정안: 수정 전, 수정 후, 바꾼 이유, 문장마다 경력 출처(`U1/P-03#2`). 이미 지원했다면 면접 준비 자료. 사건별로 재도전 전략서(사건 2), 경력기술서 순서 수정안(사건 3), 공시 면접 포인트(사건 4), 면접 패키지(사건 5), 지원서 수치 수정안(사건 6), 마감 전 할 일 체크리스트(사건 7), 면접 전날 1페이지 브리핑(사건 8) |
| **언제 가만히 있나** | 이미 처리한 공고, 내용이 같은 재게시, 표현만 바뀐 공고, 지원을 포기한 공고, 접수가 끝난 공고, 희망 직무와 무관한 공고 → **SILENT** (알림 없이 이유만 기록) |
| **언제 멈추고 묻나** | 공고에 마감이나 필수 요건이 없을 때, 내 경력에서 필수 요건의 근거를 못 찾았을 때 → **HOLD** |
| **밖으로 나가는 일** | 사람이 승인해야만 보낸 기록에 1건 남김. 승인 직전에 공고 최신 버전, 접수 마감, 만료를 다시 확인 |
| **기록** | 실행 ID가 곧 LangSmith Trace ID. 입력, 근거, 도구 호출, 판단 이유, 최종 행동을 따라갈 수 있음 |

**사용 전:** 관심 공고가 바뀌었는지 직접 다시 열어 보고, 이전 공고와 줄줄이 비교하고, 내 경력 자료에서 맞는 문장을 찾아 경력기술서를 고칩니다. 바뀐 게 문장 표현뿐이어도 확인은 해야 합니다.

**사용 후:** 바뀐 것이 실제로 중요할 때만 승인 요청이 하나 옵니다. 무엇이 바뀌었는지(예: SQL이 우대 → 필수), 내 경력의 어느 문단이 근거인지, 경력기술서를 어떻게 고치면 되는지가 준비돼 있고, 승인 한 번으로 끝납니다. 중복이나 사소한 변경에는 아무 알림도 없습니다.

## 심사위원 3분 재현

배포 사이트에서 설치 없이 확인할 수 있습니다. [`/demo`](https://stable-signal.vercel.app/demo)의 **AI 실제 실행 (LangGraph)** 카드를 씁니다.

> `/demo`의 '사용자별 비교', '판단 검증'과 홈의 '오늘 할 일'에서 여는 준비된 작업은 브라우저 안에서 도는 체험용 시뮬레이션입니다. Deep Agents를 부르지 않습니다. 실제 에이전트는 이 카드와 '시그 레이더' 화면의 실제 백엔드 칸입니다.

**데모 사용자**에서 사용자를 고르고(U1 정다라, U2 안형준, U3 박지훈, U4 김서윤), 카드에서 상황을 하나 누릅니다. 앞에 없는 상황은 **다른 예제 더 보기**에서 골라 **보내기**를 누릅니다(표의 4, 7, 8번). 결과는 카드 오른쪽에 나옵니다. 모델 없이 끝나는 판단은 몇 초, Deep Agents가 결과물을 쓰는 ACTION은 1~3분 걸립니다.

| 순서 | 사용자 | 누를 상황 (사건 번호) | 기대 결과 | 보여 주는 것 |
| --- | --- | --- | --- | --- |
| 1 | U1 · 작성 중 | LG전자 새 공고가 올라왔어요 (`JOB-010-v1`) | **ACTION** `NEW_RELEVANT_POSTING`, 승인 대기 1건, 요건별 근거 문단 | 정상 작동 |
| 2 | U1 | **방금 것 한 번 더 보내기** (`JOB-010-v1`) | **SILENT** `DUPLICATE_EVENT`, 새 승인 요청 없음 | 중복 무시 |
| 3 | U1 | LG전자 공고 조건이 바뀌었어요 (`JOB-010-v2`) | **ACTION** `MATERIAL_CHANGE` (SQL 우대 → 필수, 마감 12-30 → 12-28). 1번의 v1 승인 요청은 '무효' | 정정 반영 |
| 4 | U1 | LG전자 공고의 문장만 조금 바뀌었어요 (`JOB-010-v3`) | **SILENT** `NO_ACTION_NEEDED` (요건·마감은 같고 문장 표현만 바뀜) | 사소한 변경 무시 |
| 5 | U1 | 마감일이 안 적힌 공고예요 (`JOB-002-v1`) | **HOLD** `MISSING_REQUIRED_INFO` (마감 안내 없음, 게시일을 마감으로 착각하지 않음) | 보류 |
| 6 | U1 | 3번 요청에서 **승인하기**를 두 번 | 보낸 기록 **1건** | 승인 후에만, 한 번만 실행 |
| 7 | U1 | LG전자 접수가 끝났어요 (`JOB-010-v4`) | **SILENT** `POSTING_CLOSED` ('모집 상태: 접수 마감'이 붙었고 마감 다음 날 도착). 이 공고에 승인 대기 수정안이 남아 있었다면 '무효' | 끝난 공고 무시 |
| 8 | U1 | 쏘카 백엔드 개발자 공고 (`JOB-009-v1`) | **SILENT** `NOT_RELEVANT` (관심 공고로 등록하지 않은 백엔드 개발자 공고, 희망 직무는 데이터 분석) | 선호와 무관한 공고 무시 |
| 9 | U3 · 지원 포기 | LG전자 공고 조건이 바뀌었어요 (`JOB-010-v2`) | **SILENT** `NO_ACTION_NEEDED` | 개인화 (같은 공고, 다른 사용자) |
| 10 | U4 · 근거 부족 | LG전자 공고 조건이 바뀌었어요 (`JOB-010-v2`) | **HOLD** `INSUFFICIENT_EVIDENCE` (SQL이라는 단어만 있고 본인이 한 일이 아님) | 개인화, 근거 검사 |

같은 카드에서 다른 상황도 보낼 수 있습니다. 대부분 모델 없이 몇 초면 끝나고, 사건 2·5가 ACTION일 때만 Deep Agents가 결과물을 쓰느라 1~3분 걸립니다.

| 누를 상황 | 사용자 | 기대 결과 |
| --- | --- | --- |
| LG전자 서류에 합격했어요 (사건 5) | U1 | **ACTION** `STAGE_DOC_PASSED` 면접 패키지(예상 질문 10개, 역질문 3개). 한 번 더 누르면 **SILENT** `INTERVIEW_PACKAGE_READY` |
| 다른 예제 → 최근 공고 5건에서 내 숨은 강점 찾기 (사건 3) | U1 / U2 / U3 | U1 **ACTION** `MARKET_BURIED`(A/B 테스트 경험을 앞으로), U2 **HOLD** `MARKET_PROOF_MISSING`, U3 **SILENT** `MARKET_NOT_IN_CAREER` |
| 내일이 LG전자 면접이에요 (사건 8) | U1, 사건 5 다음 | **ACTION** `INTERVIEW_EVE_BRIEFING` 1페이지 브리핑. 서류 합격 전이면 **SILENT** `NO_ACTION_NEEDED` |
| LG전자 마감이 3일 남았어요 (사건 7) | U1, 사건 5보다 먼저 | **ACTION** `DEADLINE_SOON` 남은 할 일 체크리스트. 한 번 더 누르면 **SILENT** `SIGNAL_DUPLICATE` |
| 떨어졌던 쿠팡에 새 공고가 떴어요 (사건 2) | U1 / U2 / U3 | U1 **ACTION** `RETRY_NEW_ROLE`(재도전 전략서), U2 **HOLD** `RETRY_REASON_MISSING`(철회 사유가 비어 있음), U3 **SILENT** `RETRY_SAME_ROLE`(같은 유형 직무) |
| 다른 예제 → 데이원컴퍼니 지원서를 저장했어요 (사건 6) | U1 | **ACTION** `CONSISTENCY_CONFLICT` 일관성 경보(두 지원서의 수치가 다름 → 원본 기준 수정안) |

공모전에 낸 버전과 아래 실행 기록은 무신사 공고(`JOB-001`)로 만들었습니다. 요건과 마감이 LG전자 공고와 같아 판단도 같고, **다른 예제 더 보기**의 '무신사' 묶음에서 그대로 실행할 수 있습니다.

거절은 아무 승인 요청에서 **거절**을 누르면 됩니다. 상태가 '거절'이 되고 보낸 기록은 늘지 않습니다. 처음부터 다시 하려면 **처음 상태로 되돌리기**를 누릅니다.

**결과물 안내:** 배포 서버에는 모델(`openai:gpt-6-luna`)이 켜져 있어서, ACTION이면 Deep Agents(팀장 + 팀원 3)가 실제 결과물을 씁니다. 12/19 21시쯤 배포 서버에서 U1과 U2로 네 번 돌렸을 때 실행마다 67~89초, 8.7만~10.0만 토큰, $0.011~0.014가 들었습니다. 실행마다 토큰 20만까지만 쓰고, 게스트 세션마다 30번까지 실행할 수 있습니다. 모델이 쓴 글이 경력 출처 검사를 끝내 넘지 못하면 승인 요청 없이 HOLD로 멈춥니다. 모델을 설정하지 않은 서버(로컬 기본값)에서는 결과물에 '임시 초안' 표시가 붙고 근거 문단을 나열한 초안만 나오며, 판단, 승인, 발송 흐름은 같습니다.

**근거 확인 설정:** 배포 서버는 12/21부터 AI 재확인(`EVIDENCE_JUDGE=1`)과 AI 근거 찾기(`EVIDENCE_FALLBACK=1`)를 켜 두었습니다. 규칙이 찾은 경력 근거를 모델이 한 번 더 확인하고, 규칙이 못 찾은 요건은 전체 경력에서 다시 찾습니다. 코드 기본값은 꺼짐이라, 직접 실행할 때 배포 서버와 같게 하려면 `backend/.env`에 두 줄을 넣습니다([직접 실행](#직접-실행)). 켜기 전후로 배포 서버에서 U1에게 같은 공고(`JOB-003-v1`)를 보내면 이렇게 달라집니다.

| 공고 요건 | 켜기 전에 붙은 근거 | 켠 뒤 |
| --- | --- | --- |
| A/B 테스트를 직접 설계하고 결과를 해석한 경험 | 웹 방문 기록 설계 (`P-06`) | 실제로 한 A/B 테스트 (`P-04`) |
| 여러 부서와 지표 기준을 합의한 경험 (우대) | 상관없는 문단 3개 | 근거 없음 (실제로 없는 경험) |

켠 뒤 ACTION 세 가지(`JOB-001-v1`, `JOB-003-v1`, `JOB-005-v1`)는 111~174초, 10.8만~13.6만 토큰, $0.015~0.021이 들었습니다(결과물을 쓰는 데 든 값. 근거 확인에 쓴 토큰은 아직 세지 않습니다). 174초는 공고 두 개를 동시에 돌렸을 때이고, 화면은 5분까지 기다립니다.

## 동작 방식

확실한 것은 코드가 판단하고, 해석과 글쓰기만 모델에 맡깁니다. 중복, 버전, 발송 가능 여부를 모델에 맡기면 같은 입력에 다른 답이 나올 수 있어서입니다. SILENT로 끝나는 실행은 모델을 한 번도 부르지 않습니다. 근거가 부족해 HOLD로 끝나는 실행은 AI 재확인을 켠 서버(배포 서버)에서만 모델에 근거를 물어봅니다. 이때도 모델은 '이 문단이 근거가 되나'만 답하고, ACTION·SILENT·HOLD는 규칙이 정합니다.

> 설계 그림 3장(전체 아키텍처, 사건 2·3·5·6·8까지 포함한 LangGraph 분기, Deep Agents 역할과 도구 권한)은 [`docs/DESIGN.md`](docs/DESIGN.md)에 있습니다. 아래 그림은 공고 사건의 길만 보여 줍니다.

```mermaid
flowchart LR
  E["공고 사건<br/>신규·변경"] --> C["compare<br/>규칙 1~3, 10, 8"]
  C -->|"중복·과거 버전·지원 포기·희망 직무와 무관"| S1["SILENT"]
  C --> X["extract<br/>규칙 9, 4~5"]
  X -->|"접수 끝남·요건과 마감 같음"| S2["SILENT"]
  X -->|"마감·필수 요건 없음"| H1["HOLD"]
  X --> R["search<br/>규칙 6, 재검색 최대 2번"]
  R -->|"필수 요건 근거 없음"| H2["HOLD"]
  R --> A["accept<br/>규칙 7"]
  A --> W["write<br/>Deep Agents"]
  W --> P["approve<br/>사람 승인 대기"]
  P -->|"거절"| N["발송 0건"]
  P -->|"승인"| K["recheck<br/>최신 버전·만료"]
  K -->|"무효"| N
  K --> O["send<br/>보낸 기록 1건"]
```

| 규칙 | 단계 | 조건 | 판단 · 사유 코드 |
| --- | --- | --- | --- |
| 1 | compare | 이미 처리한 버전이거나, 이전 버전과 내용이 같은 재게시 | SILENT `DUPLICATE_EVENT` |
| 2 | compare | 더 새로운 버전을 이미 처리함 | SILENT `STALE_VERSION` |
| 3 | compare | 지원을 포기한 공고 | SILENT `NO_ACTION_NEEDED` |
| 10 | compare | 사용자가 거절하며 "이 공고는 그만 알려 주세요"를 고른 공고 (시그의 기억) | SILENT `USER_MUTED` |
| 8 | compare | 관심 공고로 등록하지 않았고, 공고 제목에 사용자의 희망 직무가 없음 | SILENT `NOT_RELEVANT` |
| 9 | extract | 공고에 '모집 상태: 마감·종료'가 있거나, 접수 마감일이 공고가 도착한 날보다 앞섬 | SILENT `POSTING_CLOSED` |
| 4 | extract | 이전 버전과 요건·마감이 같음 (표현만 바뀜) | SILENT `NO_ACTION_NEEDED` |
| 5 | extract | 공고 원문에 마감 안내나 필수 요건이 없음 | HOLD `MISSING_REQUIRED_INFO` |
| 6 | search | 표현을 바꿔 두 번 더 찾아도 필수 요건의 경력 근거가 없음 | HOLD `INSUFFICIENT_EVIDENCE` |
| 7 | accept | 필수 요건마다 근거가 있음 | ACTION `NEW_RELEVANT_POSTING` / `MATERIAL_CHANGE` |

표는 실제로 확인하는 순서입니다. 규칙 8·9는 "이유가 없으면 아무것도 하지 않는다"는 대회 기준에 맞춰 나중에 더해서, 기존 번호를 바꾸지 않으려고 뒤 번호를 붙였습니다. 마감은 오늘 날짜가 아니라 사건이 도착한 날과 비교하므로, 같은 사건은 언제 다시 재생해도 결과가 같습니다. 접수가 끝난 공고는 SILENT로 끝나지만, 같은 공고의 승인 대기 수정안을 '무효'로 바꾸고 승인 직전 재확인에서도 막습니다.

**시그의 기억 (12/22):** 결과물을 거절할 때 이유를 남기면("더 짧게 써 주세요") 시그가 기억했다가 다음 결과물부터 반영합니다. 출처 검사를 마친 글을 편집자 모델이 부탁대로 한 번 더 다듬고, 다듬은 글에 원래 없던 숫자나 출처가 생기면 서버가 버립니다(`backend/app/steps/wishes.py`). 그래서 "재구매율을 50% 올렸다고 써 줘" 같은 부탁은 반영하지 않습니다. "이 공고는 그만"은 모델을 부르지 않고 규칙 10으로 끝냅니다. 기억은 화면에서 보고 지울 수 있습니다. 부탁이 없으면 지시문과 결과가 전과 같습니다(`backend/tests/test_memory.py`).

같은 공고라도 사용자에 따라 결과가 달라집니다. 작성 중이면 경력기술서 수정안, 지원 완료면 면접 준비 자료, 지원 포기면 SILENT입니다. 관심 공고로 등록하지 않은 공고는 사용자의 희망 직무(`data/profiles.json`)와 견주어 관련 있을 때만 작성 중인 공고처럼 처리합니다. 근거 검색은 다른 팀이 한 일("데이터팀이 맡았다")과 앞으로 할 일("수강 예정")을 근거에서 뺍니다. 또 회사·기간 줄은 "경력 N년" 요건에만 근거로 쓰고, 요건에 도구 이름(SQL, Tableau 등)이 있으면 근거에도 그 도구가 있어야 하며, "데이터", "분석" 같은 흔한 말만 겹친 문단은 근거로 치지 않습니다. 그래서 없는 경험에는 근거가 붙지 않고 HOLD로 묻습니다.

승인 대기는 LangGraph `interrupt()`로 멈추고 체크포인트(배포는 Postgres, 로컬 기본은 SQLite)에 저장합니다. 서버를 다시 켜도 같은 자리에서 이어집니다. 승인 직전에는 그사이 새 버전이 왔는지, 72시간이 지났는지 다시 확인하고, 보낸 기록은 실행 ID를 고유 키로 써서 두 번 눌러도 1건만 남습니다.

### 네 가지 기술이 쓰인 곳

| 기술 | 하는 일 | 코드 |
| --- | --- | --- |
| LangChain | 경력 자료 검색기(`BaseRetriever`), 공고·공시 검색, 모델 초기화 | `backend/app/steps/search.py`, `backend/app/search.py`, `backend/app/vector_search.py` |
| LangGraph | 판단 그래프, 승인 대기(`interrupt`), 체크포인트(SQLite·Postgres) | `backend/app/graph.py`, `backend/app/steps/`, `backend/app/service.py` |
| Deep Agents | ACTION일 때 결과물 작성 (팀장 1 + 팀원 3), 쓴 뒤 서버 검사·고치기 | `backend/app/steps/write.py`, `backend/app/steps/draft_check.py`, `backend/app/steps/tenure.py` |
| LangSmith | 실행마다 Trace, 실행 ID = Trace ID, 평가 실행 기록 | `backend/app/service.py`, `backend/evals/` |

## Deep Agents가 하는 일

그래프가 ACTION으로 판단한 뒤에만 부릅니다. 팀장이 계획을 세우고 팀원에게 맡기며, 팀원끼리는 대화 대신 파일로 결과를 넘깁니다. 어떤 역할도 발송 도구를 갖지 않습니다.

| 역할 | 모델 | 따로 준 도구 (모두 조회·검색) | 쓸 수 있는 파일 |
| --- | --- | --- | --- |
| 팀장 (조정자) | `MODEL` | `write_todos`(계획), `task`(위임) | `/work/**`, `/result.md` |
| posting-analyst | `MODEL_LIGHT` | `read_posting`, `search_postings`, `read_previous_posting` | `/work/requirements.md` |
| career-matcher | `MODEL_LIGHT` | `search_my_career` | `/work/matching.json` |
| writer | `MODEL` | 없음 (정리된 파일만 읽음) | `/result.md` |

모든 역할은 Deep Agents 기본 파일 도구로 파일을 읽을 수 있고, 쓰기는 오른쪽 칸의 경로로만 허용됩니다.

한 번의 실행에서 일어나는 순서 (12/19 기준. 실행 기록 R01은 5번 서버 검사를 넣기 전, R06과 R07은 넣은 뒤 기록입니다):

1. 팀장이 `write_todos`로 할 일 4개를 적습니다: 공고 분석, 경력 대조, 수정안 작성, 규칙 확인.
2. posting-analyst와 career-matcher에게 동시에 맡깁니다. posting-analyst는 `read_previous_posting`으로 **이전 버전을 읽고** 달라진 점(우대 → 필수, 마감 변경)을 정리합니다. career-matcher는 근거가 빈 요건을 다른 표현으로 다시 찾습니다. 공고 변경점은 서버도 규칙으로 계산해 `/input/changes.md`로 줍니다.
3. writer가 두 팀원의 파일과 본인 프로젝트 기록 전부(`/input/projects.md`, 다른 팀이 한 일·예정인 일 문장은 뺌)를 근거로 수정안을 씁니다. 이력서의 회사 줄에는 서버가 사건을 받은 날을 기준으로 계산한 근무 기간(예: "2024-03 ~ 재직 중 (2026-12-15 기준 근무 2년 9개월)")이 붙어 있어, 모델이 날짜를 몰라 "2년 이상인지 확인할 수 없다"고 쓰지 않습니다.
4. 팀장이 결과물에 빠진 부분이 없는지 확인하고 할 일을 완료로 표시합니다.
5. **서버 검사** (`steps/draft_check.py`, 12/19): 규칙(없는 출처, 출처 없음, 작업 파일 이름·작업 용어 노출, 공고 변경점 누락)과 모델 검사 두 가지(문장마다 붙인 문단이 그 내용을 뒷받침하나, "근거 없음"이라고 쓴 내용이 실제로는 본인 경력 문단에 있나)를 하고, 문제가 있으면 무엇이 틀렸는지 문장 단위로 집어 writer 모델에게 고치게 합니다. 고친 글을 다시 검사해 문제가 더 적은 글만 받고(최대 2번), 너무 짧아지거나 출처가 사라진 글은 버립니다. 검사 기록은 `/plan.json`의 `checks`에 남고 처리 기록 화면에 '서버 검사'로 보입니다.
6. 서버가 결과물의 출처가 실제 본인 경력에 있는지 마지막으로 검사합니다. 없는 출처가 남으면 작업자 모델을 썼을 때 상위 모델만으로 한 번 다시 실행하고, 그래도 남으면 승인 요청 없이 **HOLD** `INSUFFICIENT_EVIDENCE`로 끝냅니다.

모든 역할에는 일시적인 모델 오류(연결, 과부하, 사용 정책 오탐 400)만 두 번까지 다시 부르는 미들웨어가 붙어 있습니다. 토큰 상한 초과는 다시 하지 않습니다.

### 12/19 하네스 개선: 같은 모델로 얼마나 좋아졌나

모델은 그대로(gpt-6-luna 하나) 두고 하네스만 고쳤습니다. 사례 7개를 3번씩(21실행) 돌려, 필수 조건(완료·꾸민 문장 0·없는 숫자 0·작업 이름 노출 0·필수 요건 누락 0·형식·공고 변경 반영)을 **하나라도 어기면 불합격**으로 셌습니다. 같은 회사 모델의 채점만 믿지 않으려고 다른 회사 모델(Claude)이 설정 이름을 모르는 채로 다시 채점했습니다.

| | 고치기 전 | 고친 뒤 |
| --- | --- | --- |
| 필수 조건 모두 지킴 (luna 채점) | 2/21 | **19/21** |
| luna·Claude 두 채점 모두 통과 | 2/21 | **18/21** |
| 끝까지 완성 | 12/21 (토큰 상한 초과 6, 정책 차단 2, HOLD 1) | **21/21** |
| 꾸민 문장 (100문장당) | 3.4 | 0.9 |
| 있는 경력을 "근거 없음"이라고 쓴 문장 (Claude 채점, 글 1개당) | 2.67 | **0** |
| 공고 변경 반영 (SQL 필수·마감 변경) | 1/5 | 6/6 |
| 평균 토큰 / 통과 1건당 비용 | 14.1만 / $0.185 | 10.6만 / $0.016 |

무엇을 바꿨나 (자세한 측정과 실패 분석: [`data/eval/agent_quality.md`](data/eval/agent_quality.md))

- **헛걸음 줄이기**: 자료 파일 목록을 첫 메시지에 적고 `ls`를 금지, 팀장은 `/input`을 직접 읽지 않고 두 팀원에게 한 번에 맡김, writer는 한 번에 씀. 토큰 상한 초과가 사라졌습니다.
- **서버 검사와 고치기**(위 5번): 문장마다 출처 문단과 대조하고, 틀린 곳을 문장 단위로 집어 고치게 한 뒤 다시 검사해 더 나은 글만 받습니다.
- **모델이 모르는 사실은 서버가 계산해 줌**: 공고 변경점(이전 버전과 비교), 근무 기간(기준일 기준).
- **본인 프로젝트 기록 전부를 writer에게 줌**: 검색에 걸린 문단만 받을 때는 실제 성과가 있는데도 "근거 없음"이라고 썼습니다.
- **일시적 오류만 다시 부르기**: 연결 오류·과부하·정책 오탐 400은 역할마다 두 번까지 다시 부릅니다.
- **해 보고 안 쓴 것**: writer의 추론 강도를 high로 올리면 비용 +14%, 시간 +29%인데 결과는 나아지지 않아 기본값을 그대로 둡니다.
- **남은 문제**: Claude 채점에서 21개 중 1개가 경력기술서 항목 하나의 수정안에 다른 프로젝트 내용을 옮겨 썼습니다(A04). 문장마다 출처만 보는 검사로는 잡히지 않아 다음에 고칠 곳입니다.

#### 더 고쳐 봤지만 넣지 않은 것 (12/19)

최종판에서 떨어진 2개(A03, A23)와 Claude 채점이 찾은 A04는 모두 **서버 검사가 놓친 문장**이었습니다. 그래서 검사를 더 촘촘하게 만드는 세 가지를 함께 넣고, 같은 21실행을 두 번 쟀습니다. 넣을지 정하는 기준은 두 번째 측정 전에 문서에 먼저 적었습니다.

- 출처 검사를 두 번 돌려 한 번이라도 문제라고 하면 고치기
- 경력기술서 항목의 수정안이 그 항목의 프로젝트 문단을 쓰는지 규칙으로 확인하기
- 출처만 잘못 붙인 문장은 서버가 맞는 출처를 덧붙이기

| | 지금 쓰는 최종판 | 세 가지를 더한 것 (두 번 측정) |
| --- | --- | --- |
| 필수 조건 모두 지킴 | 19/21 | 18/21, 19/21 |
| 꾸민 문장 (100문장당) | 0.9 | 0.3, 0.6 |
| 항목에 다른 프로젝트를 섞은 결과물 (목표 0) | 세지 않음 | 1, 2 |
| 실행당 비용 / 중간 시간 | $0.0149 / 69초 | 약 $0.018 / 87~90초 |

꾸민 문장은 조금 줄었지만 필수 조건을 모두 지킨 결과물은 늘지 않았고, 목표로 한 '섞임 0'도 못 넘었습니다. 비용과 시간만 늘어 **넣지 않았습니다.** 자세한 기준과 결과는 [`data/eval/agent_quality.md`](data/eval/agent_quality.md)의 3차에 있습니다.

실행 하나의 토큰 상한은 200,000(재실행 포함)이고, 게스트 세션 하나는 30번까지 실행할 수 있습니다. 공고와 입력 파일 안에 지시문이 있어도 따르지 않도록 팀장과 posting-analyst의 프롬프트에 적어 두었습니다. 처리 기록 화면에서 팀장의 계획과 위임 순서를 LangSmith를 열지 않고도 볼 수 있습니다.

## 실행 기록

| ID | 사례 | 판단 | 누가 판단 | 실행 ID | 공개 링크 |
| --- | --- | --- | --- | --- | --- |
| R01 | S01 공고 변경 (SQL 필수) | ACTION `MATERIAL_CHANGE`, 승인 대기 | Deep Agents (모델 24번, 129,247토큰, 86초) | `5f7146dc-9b9c-432c-aac9-e357e51df5ee` | [LangSmith 공개 기록](https://smith.langchain.com/public/ce5d14a1-7dc4-4b89-9841-96ee8aeb0e88/r) |
| R02 | S04 마감 안내 없음 | HOLD `MISSING_REQUIRED_INFO` | 코드 (모델 0번) | `dd5dc792-acb0-4167-8a5e-0e40c05bcb6e` | [LangSmith 공개 기록](https://smith.langchain.com/public/2f8f1c9f-74fc-49fb-9d58-fca7ab56b2aa/r) |
| R03 | S02 같은 공고 재전송 | SILENT `DUPLICATE_EVENT` | 코드 (모델 0번) | `a36b91a9-2392-4a04-aeaf-17dbcd24a812` | [LangSmith 공개 기록](https://smith.langchain.com/public/875f6b26-a689-4c23-9417-639106eabac2/r) |
| R04 | S03 승인 대기 중 정정 공고 | 이전 승인 요청 무효, 새 버전 ACTION | 코드 (모델 없이 기록) | `dc6176e0-1b9b-4c0c-99d6-2b76dcf1cc73` | [LangSmith 공개 기록](https://smith.langchain.com/public/02a68b74-153b-43b8-8b28-a7efd8570511/r) |
| R05 | S07 승인 요청 거절 | 거절 유지, 발송 0건 | 사람 | `60184993-b9cf-4a28-8759-acff4e4710bf` | [LangSmith 공개 기록](https://smith.langchain.com/public/328c93d6-06fd-4d66-be40-21a5160bd9bb/r) |
| R06 | S01을 새 코드로 다시 (서버 검사 포함) | ACTION `MATERIAL_CHANGE`, 승인 대기 | Deep Agents (93,643토큰, 53.5초, $0.0123) | `0a2c58cc-67f4-4716-ad53-3c3f46eaeb08` | [기록 파일](data/eval/records/R06.json) |
| R07 | S03을 실제 모델로 (서버 검사 포함) | 이전 승인 요청 무효, 새 버전 ACTION | Deep Agents (v1 84,351토큰, v2 98,509토큰) | `f797b374-0b84-413c-a4eb-b0512eabb378` | [기록 파일](data/eval/records/R07.json) |

R01, R06, R07은 실제 모델로 돌린 기록입니다. R01은 서버 검사를 넣기 전, R06과 R07은 넣은 뒤(12/19, main `980b108`)입니다. 이번 달 LangSmith 기록 한도를 다 써서 R06과 R07은 공개 링크 대신 계획, 위임 순서, 서버 검사 결과, 근거, 글 전문, 비용을 담은 파일로 남겼습니다. R02~R05는 12/17에 모델 없이 그래프만 돌려 LangSmith에 남긴 기록입니다(`python -m evals.scenarios S02 S03 S07 --trace`). 공개 링크는 로그인 없이 열리며, 올리기 전에 다섯 기록 모두에 API 키·DB 주소·배포 훅 같은 비밀값이 없는지 확인했습니다. 다루는 사용자는 모두 가상 사용자(U1)입니다. 각 기록의 입력, 이전 상태, 근거, 도구 호출, 비용은 [`data/eval/execution_records.md`](data/eval/execution_records.md)에 있습니다.

## 평가 결과

| 항목 | 결과 | 확인 방법 |
| --- | --- | --- |
| 행동 사례 30건 (ACTION 10·SILENT 11·HOLD 9, 공고 사건 12건 + 사건 2·3·5·6·7·8 16건 + 규칙 8·9 2건, 규칙 1~9 모두 포함) | 판단과 규칙 번호 30/30 일치, ACTION 결과물의 근거 일치 | `pytest tests/test_action_cases.py` |
| 판단·효율 측정 (기본 = 12/16 첫 그래프, 개선 = 지금, 사례 20개 × 3번) | 행동 일치율 기본 18/20 → 개선 20/20, 응답 시간 중앙값 0.03초, 토큰 0(모델 없이 판단). [표](data/eval/judgment_efficiency.md), [실패 분석 A11](data/eval/failure_analysis.md) | `python -m evals.judgment --repetitions 3` (LangSmith 실험) |
| 필수 시나리오 S01~S07 (정상·중복·정정·근거 부족·개인화·승인·거절) | 7/7 통과 | `python -m evals.scenarios` |
| Deep Agents 결과물: 필수 조건(완료·꾸민 문장 0·없는 숫자 0·작업 이름 노출 0·필수 요건 누락 0·형식·공고 변경 반영)을 모두 지켰나 (사례 7개 × 3번, 같은 모델 luna) | 하네스 고치기 전 2/21 → 후 19/21, 다른 회사 모델(Claude) 블라인드 채점까지 함께 통과 2/21 → 18/21. 꾸민 문장 100문장당 3.4 → 0.9, 평균 토큰 14.1만 → 10.6만, 통과 1건당 비용 $0.185 → $0.016. [기록](data/eval/agent_quality.md) (검사 끈 비교, 추론 강도 비교 포함) | `python -m evals.agent_quality --repeat 3` |
| 근거 검색 Hit@3 (질문 20개) | 서버 기본 키워드 검색 9/20 (12/19). 벡터 10/20 (12/18, 비교 실험). 첫 단계만 잰 값이고, 배포 서버처럼 AI 재확인과 근거 찾기까지 거치면 20문항 모두 정답 문단이 근거에 들어감(12/21, 두 번) | `python -m evals.graph_hit_at_3`, [검색기 8가지 비교](data/eval/hit_at_3.md) |
| 근거 판정: 없는 경험에 근거가 붙지 않나 (새 문항 40개, 미리 정한 기준으로 한 번만 잼) | 가짜 근거 17/24 → 5/24, 있는 경험이 HOLD로 바뀐 것 1/16 ([기록](data/eval/evidence_rules.md)) | `python -m evals.evidence_check --split all` |
| 근거 판정, 남이 만든 문항 48개 (규칙을 안 본 다른 모델이 씀, 한 번만 잼) | 가짜 근거 17/24 → 9/24(기준 8 이하에 1개 미달), 있는 경험 정답 문단 16/24 → 제목 낱말 뒤 18/24 ([기록](data/eval/evidence_rules.md) 3차) | `python -m evals.evidence_check --split indep` |
| 근거 판정 + AI 재확인(`EVIDENCE_JUDGE=1`, luna), 또 다른 독립 문항 48개 (한 번만 잼) | 가짜 근거 8/23 → 0/23, 정답 문단 18/24 → 20/24, 근거 없음 3 → 4. 켠 상태 행동 사례 30/30·근거 8/9라 코드 기본은 꺼 둠, 배포 서버는 12/21부터 켬 ([기록](data/eval/evidence_rules.md) 4차) | `python -m evals.evidence_check --split indep2 --judge` |
| 근거 판정 + AI 재확인 + **AI 근거 찾기**(`EVIDENCE_FALLBACK=1`), 경력 문서와 다른 말로 쓴 독립 문항 48개 (한 번만 잼) | 재확인만 켠 것과 비교: 근거 없음(HOLD) 4/24 → 0/24, 정답 문단 19/24 → 23/24, 가짜 근거 0/24 그대로. 켠 상태 행동 사례 30/30·시나리오 7/7. 코드 기본은 꺼 둠, 배포 서버는 12/21부터 켬 ([기록](data/eval/evidence_rules.md) 5차) | `python -m evals.evidence_check --split indep3 --judge --fallback` |
| 내 자료 RAG(나와의 적합도·AI 매니저, luna): A = 고치며 본 예시 경력, B = 보고도 고치지 않은 가상 경력 (각 3번) | 경력에 없는 요건을 '충족'이라고 함 0/42·0/30(고치기 전 방식은 A 요건 14개 중 12개), 정답과 같은 판단 78/78·57/60, 맞는 프로젝트를 출처로 댐 24/24·15/15 ([기록](data/eval/career_rag.md)) | `python -m evals.career_rag --repeat 3` |
| **배포 서버 RAG 점검** (12/21, 사이트에 올라간 그대로) | 새로 쓴 공고 요건 26개 52/52, 새 질문 20개 40/40, 돌려 말한 질문 32개 64/64 (각 두 번). 없는 경험을 있다고 한 답 0건. 모두 가상 경력 ([기록](data/eval/rag_live.md)) | `python -m evals.rag_live` (모델 키 없이) |
| AI 매니저 지시문 고치기: 도구 이름만 적힌 경험을 분야로 물을 때 (12/21) | 질문 28개를 두 번. 배포 서버에서 고치기 전 50/56, 고친 뒤 56/56. 위 점검 문항은 고친 뒤 155/156 ([기록](data/eval/rag_live.md)) |
| 배포 서버와 같은 설정으로 다시 잰 근거 판정 (독립 문항 세 벌, 12/21) | 가짜 근거 0/71, 정답 문단 70/72, 근거 없음 1/72. 켠 상태 행동 사례 두 번 60/60, 근거 16/18 ([기록](data/eval/rag_live.md)) | `python -m evals.evidence_check --split indep2 --judge --fallback` |
| 백엔드 테스트 | 620개 통과, 5개 건너뜀 (`DATABASE_URL`이 Postgres이고 `POSTGRES_TESTS=1`일 때만 도는 테스트) | `pytest` |
| 화면 테스트 | 522개 통과 | `npm test` |

**Deep Agent와 모델 한 번 호출 비교 (S01, 같은 입력):** Deep Agent는 모델 24번, 129,247토큰, 86.2초, 추정 $0.0163이고, 한 번 호출은 1번, 3,791토큰, 12.1초, $0.0011입니다. 이 사례에서는 둘 다 출처 검사와 공고 변화 확인을 통과했습니다. Deep Agent가 더하는 것은 역할별 도구·쓰기 권한, 중간 파일로 남는 과정, Trace로 보이는 계획과 위임, 실패 시 상위 모델 재실행입니다. 전체 표는 [`data/eval/compare_single.md`](data/eval/compare_single.md)에 있습니다.

**에이전트를 묶어 둔 장치 7가지(하네스):** 규칙 판단, 역할별 쓰기 권한, 비용 상한과 승격, 서버 검사와 고치기, 사람 승인, 발송 직전 재확인, 전 과정 기록. 각 장치가 무엇을 막는지와 증거 테스트는 [`docs/HARNESS.md`](docs/HARNESS.md)에 1쪽으로 정리했습니다.

## 직접 실행

### 백엔드 (Python 3.12)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS·Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # 선택. 비워 두면 모델 없이 '임시 초안'으로 동작
uvicorn app.main:app --port 8000
```

Windows에서는 `powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1`이 가상환경 생성, 설치, `.env` 복사를 한 번에 합니다. API 문서는 http://localhost:8000/docs, 화면 연결 설명은 [`backend/API.md`](backend/API.md)에 있습니다.

확인 명령 (`backend` 폴더에서):

```bash
python -m pytest                       # 테스트, API 키 필요 없음
python -m evals.scenarios              # S01~S07, 모델 없이
python -m evals.scenarios S01 --live   # .env의 모델로 실제 실행 (비용 발생)
python -m evals.graph_hit_at_3         # 검색 Hit@3, API 키 필요 없음
python -m evals.compare_single         # Deep Agent와 한 번 호출 비교 (비용 발생)
```

Deep Agents로 결과물을 만들려면 `backend/.env`에 아래 값을 넣습니다. 전체 목록과 설명은 [`backend/.env.example`](backend/.env.example)에 있습니다.

| 이름 | 예 | 뜻 |
| --- | --- | --- |
| `MODEL` | `openai:gpt-6-luna` | 팀장과 writer가 쓰는 모델. 비우면 모델 없이 임시 초안 |
| `MODEL_LIGHT` | (선택) | posting-analyst와 career-matcher가 쓰는 모델. 비우면 `MODEL` |
| `OPENAI_API_KEY` 등 | | `MODEL` 제공사의 키 |
| `LANGSMITH_TRACING`, `LANGSMITH_API_KEY`, `LANGSMITH_PROJECT` | `true`, ..., `stable-signal` | Trace 기록 |
| `DATABASE_URL` | (선택) | 비우면 `backend/local.db`(SQLite). Postgres면 `stable_signal` 스키마에 표를 만듦 |
| `EVIDENCE_JUDGE`, `EVIDENCE_FALLBACK` | `1`, `1` | AI 재확인과 AI 근거 찾기. 비우면 꺼짐. 배포 서버와 같게 하려면 둘 다 `1` (`MODEL`이 있어야 켜짐) |
| `RUN_TOKEN_LIMIT`, `RUN_LIMIT` | `200000`, `30` | 실행 하나의 토큰 상한, 게스트 세션 하나의 실행 횟수 |
| `LOGIN_TTL_HOURS` | `24` | 로그인 열쇠 하나가 통하는 시간 |

Docker로 띄우려면 저장소 맨 위에서 `docker build -f backend/Dockerfile .`을 실행합니다. Render 배포 순서는 [`backend/DEPLOY.md`](backend/DEPLOY.md)에 있습니다.

### 화면 (Node.js 20.9 이상)

```bash
npm install
npm run dev        # http://localhost:3000/demo
npm test           # 화면 쪽 단위 테스트 (vitest)
```

`BACKEND_URL`을 비워 두면 개발 중에는 http://localhost:8000의 백엔드로 연결합니다. 배포에서는 Vercel 환경변수 `BACKEND_URL`에 백엔드 주소를 넣습니다(`NEXT_PUBLIC_`을 붙이지 않음).

## 예제 데이터

모든 예제는 [`data/`](data/)에 있고, 이벤트는 실시간 연동 대신 `data/events.json`을 재생합니다. 자세한 규칙은 [`data/README.md`](data/README.md)에 있습니다.

| 경로 | 내용 |
| --- | --- |
| `data/jobs/JOB-001/v1.md` ~ `v5.md` | 같은 공고의 다섯 버전: v2는 SQL이 우대 → 필수, v3은 게시일만 바뀐 재게시, v4는 표현만 바뀜, v5는 접수 마감 |
| `data/jobs/JOB-010/v1.md` ~ `v4.md` | 시연에서 쓰는 LG전자 공고. JOB-001의 v1·v2·v4·v5와 요건·마감이 같고 회사만 다름 |
| `data/jobs/JOB-002` ~ `JOB-009` | 마감 안내 없음, 상시 채용, 요건이 이미지에만 있음, 재도전용 공고, 사건 3의 시장 공고(JOB-007 토스, JOB-008 배달의민족), 희망 직무와 무관한 백엔드 개발자 공고(JOB-009) |
| `data/users/U1` ~ `U4` | 가상 사용자 4명의 경력기술서와 프로젝트 기록 |
| `data/applications.json` | 사용자별 관심 공고와 지원 상태 (U1 작성 중, U2 지원 완료, U3 지원 포기, U4 작성 중·근거 부족) |
| `data/profiles.json` | 사용자별 희망 직무 (등록하지 않은 공고를 거를 때 씀) |
| `data/eval/` | 기대 결과 (행동 사례 30, 검색 질문 20, 시나리오 7, 평가 시트, 실행 기록, 판단·효율 측정, 실패 분석). 서비스와 에이전트는 읽지 않음 |

예제를 고쳤다면 저장소 맨 위에서 `python scripts/check_data.py`로 인용, 해시, 참조를 검사합니다.

## 기존 자산과 새로 구현한 범위

이 저장소는 대회 기간 중인 2026-12-14에 만들었습니다.

**가져오거나 참고한 것**
- 백엔드 초기 코드: 팀원이 12/15에 만든 `apll970502/job-change-agent`(커밋 `a98f55f`)의 `backend/`, `data/`, `scripts/check_data.py`를 옮겨 와 이어서 개발했습니다.
- 문길래 특강(SS01 Deep Agents) 실습 저장소 [GilbertMoon/ai-agent-practice](https://github.com/GilbertMoon/ai-agent-practice)의 subagent 정의, 승인 대기·재개 방식, 계획(`write_todos`) 표시, 한 번 호출 비교 방식을 참고했습니다.
- 출처 검사는 정규 수업 Chapter 02의 `validate_sources`를 참고했습니다.
- 오픈소스: LangChain, LangGraph, Deep Agents, LangSmith SDK, FastAPI, Next.js, Radix UI 기반 shadcn 스타일 컴포넌트 등 (`backend/requirements.txt`, `package.json`).

**새로 구현한 것**
- 판단 그래프와 규칙 1~9, 지원 상태에 따른 개인화, 사건 2 재도전(`NEW_POSTING`), 사건 3 숨은 강점(`MARKET_TREND`), 사건 4 새 공시(`DISCLOSURE`), 사건 5 서류 합격(`STAGE_CHANGED`), 사건 6 일관성 경보(`RESUME_SAVED`), 사건 7 마감 D-3(`DEADLINE_CHECK`), 사건 8 면접 전날(`INTERVIEW_EVE`)
- 경력 근거 검색기, 표현을 바꾼 재검색, 다른 사람이 한 일·예정인 일 걸러내기
- Deep Agents 역할 구성, 역할별 도구·쓰기 권한, 출처 검사와 상위 모델 재실행, 토큰 상한
- 승인 대기·재확인·한 번만 발송, Postgres 체크포인트, 게스트 세션 분리와 실행 횟수 제한
- 예제 데이터, 평가 데이터와 스크립트, 테스트
- 화면 전체 (Next.js). 이 중 브라우저 시뮬레이션 화면은 위 '심사위원 3분 재현'의 안내와 같습니다.

## 알려진 한계

- 공고 요건을 읽는 코드는 예제 공고의 형식(`## 필수 요건`, `- 접수 마감:`)만 압니다. Greenhouse·Lever·Ashby 주소의 실제 공고는 모델이 줄마다 무슨 줄인지 나눠 이 형식으로 옮긴 뒤 같은 판단 경로를 탑니다(문장은 원문에서 그대로 옮김, [`backend/app/real_postings.py`](backend/app/real_postings.py)). 그 밖의 채용 사이트 공고는 화면의 분석 기능에만 쓰입니다.
- 희망 직무와의 비교는 공고 제목에 희망 직무 문구가 들어 있는지만 봅니다(띄어쓰기 무시). 그래서 데이터 분석을 원하는 U1에게 '마케팅 데이터 담당자'도 무관한 공고로 판단합니다.
- 접수 마감은 실제 오늘 날짜가 아니라 사건이 도착한 날을 기준으로 봅니다(예제를 언제 재생해도 결과가 같게). 공고 사건과 사건 7을 승인할 때는 그동안 기다린 시간을 더해 마감이 지났는지 다시 보고, 지났으면 막습니다. 마감 날짜가 없는 공고와 이미 지원한 사람의 면접 준비 자료는 마감으로 막지 않습니다.
- 사건 3(공고 5건이 쌓일 때), 사건 7(마감 3일 전), 사건 8(면접 전날 저녁)의 결과물은 예제 사건 재생과 `/demo` 버튼으로 만듭니다. 매일 아침 스스로 도는 확인(Vercel이 서버를 깨우면 서버가 확인하고, GitHub Actions는 보조)은 마감(기본 3일 전·1일 전·당일), 면접 전날, 새 공고, 재도전을 슬랙으로 알리지만, 사건 3·7·8의 결과물까지 만들지는 않습니다. 종류와 마감 며칠 전에 받을지는 환경설정 › 알림에서 고르고, 슬랙으로는 팀 시연 키가 있는 브라우저에서만 받을 수 있습니다.
- 사건 3·6·7·8의 결과물은 모델 없이 규칙과 템플릿으로 씁니다(비용 0). 사건 2·4·5는 모델이 설정돼 있으면 Deep Agents가, 없으면 템플릿이 씁니다. 사건 6은 승인해도 지원서 파일을 고치지 않고 보낸 기록에만 남깁니다.
- 자기소개서 초안, 면접 예상 질문, AI 모의 면접 채점, 공고 분석, 지원 전략, 경력기술서 수정 제안은 이제 모델이 씁니다([`backend/app/site_ai.py`](backend/app/site_ai.py)). 모델이 응답하지 않으면 그렇다고 알리고, 화면 안의 규칙과 틀로 만든 기본 결과를 보여 줍니다. 강점과 약점 분석은 아직 모델이 아니라 규칙으로 답하고, 기업 분석 리포트는 가상 데이터입니다.
- 공고 검색의 실제 공고 탭은 회사들이 Greenhouse·Lever·Ashby 공개 API로 내놓은 한국 근무 공고를 한 시간마다 읽습니다(회사 목록: [`src/features/real-jobs/boards.ts`](src/features/real-jobs/boards.ts)). 이 프로그램을 쓰지 않는 회사의 공고는 없고, 연봉과 마감일은 회사가 거의 적지 않아 보여 주지 않습니다. 경력 연수와 하는 일은 본문에서 규칙으로 뽑아 틀릴 수 있어 원문 링크를 함께 둡니다.
- 기본 검색은 키워드(BM25)이고, 벡터 검색(`SEARCH_METHOD=vector`)은 OpenAI 키가 필요합니다. 하이브리드(`SEARCH_METHOD=hybrid`, 키워드 후보를 벡터 순위로 다시 줄 세움, 벡터 색인에는 문서 제목을 붙임)는 Hit@3 10/20, 이력서 줄 → 프로젝트 상세 문단 보강(`SEARCH_EXPAND=1`)까지 켜면 12/20이고 두 경우 모두 행동 사례 25/25입니다(12/18 측정, 당시 사례 25건). 비교와 한계는 [`data/eval/search_comparison.md`](data/eval/search_comparison.md)에 있습니다.
- Deep Agents 실행 하나에 1분~1분 30초 정도(AI 재확인을 켠 배포 서버에서는 1~3분) 걸리고, 같은 입력의 한 번 호출(3,791토큰)보다 토큰을 약 25배 씁니다(R06 기준. 하네스를 고치기 전 R01은 약 34배).
- 배포 백엔드는 Render 무료 인스턴스라 한동안 요청이 없으면 잠들고, 첫 요청에 1분 가까이 걸립니다.
- 로그아웃은 그 기기의 로그인만 끝냅니다. 모든 기기에서 한 번에 로그아웃하는 버튼은 아직 없습니다. 로그인 열쇠를 브라우저의 localStorage에 두므로, 실서비스라면 화면 스크립트가 읽을 수 없는 HttpOnly 쿠키로 옮겨야 합니다. 게스트 세션에는 만료가 없습니다.

## 다음 할 일: 경력 검색을 pgvector로

지금 벡터 검색은 서버 메모리(`InMemoryVectorStore`)에 예제 사용자(U1~U4) 경력만 담습니다. 그래서 로그인 계정은 키워드 검색으로 돌아가고, 서버가 다시 켜질 때마다 전부 다시 임베딩합니다.
제출 전에는 바꾸지 않았습니다. 그래프의 하이브리드 검색은 키워드가 후보를 정하고 벡터는 순서만 바꾸는 '안전판'이라 얻는 것이 작고(그래프 Hit@3 8 → 9, 제목을 붙이면 10/20), Render에 OpenAI 키와 Supabase 확장·표·권한이 더 필요하기 때문입니다.

설계

- 표 `stable_signal.career_chunks` (Supabase Postgres, `vector` 확장)

  | 열 | 형식 | 내용 |
  | --- | --- | --- |
  | `user_id` | `varchar(36)` | 계정 id (예제 사용자는 `U1`~`U4`) |
  | `ref` | `text` | 출처 이름 `U1/P-03#2`, `<계정 id>/resume#3`. `(user_id, ref)`가 기본 키 |
  | `text` | `text` | 문단 원문 (출처 검사에 그대로 쓴다) |
  | `embedding` | `vector(1536)` | `text-embedding-3-small`, 제목을 앞에 붙인 문단으로 만든다 |
  | `updated_at` | `timestamptz` | 다시 임베딩할지 판단 |

- 저장할 때 임베딩: 경력 문서(`stable_signal.careers`)를 저장하면 그 문서의 문단만 지우고 다시 넣는다. 검색할 때는 질문 하나만 임베딩한다.
- 검색: `where user_id = :user_id order by embedding <=> :query limit k` (코사인 거리). 다른 사용자의 경력은 SQL 단계에서 걸러진다.
- 권한: 서버만 쓰고 읽는다(RLS는 `careers`와 같게). 화면은 이 표를 직접 읽지 않는다.
- 그래프는 지금처럼 키워드가 후보를 정하고 벡터는 순서만 바꾼다. 근거가 없으면 HOLD가 되는 규칙은 그대로 둔다.
- 바뀌는 코드: `backend/app/vector_search.py`(메모리 대신 표), `backend/app/store.py`(표 정의·저장할 때 임베딩), `backend/evals/hit_at_3.py`로 전후 비교.

## 안전과 개인정보

- 로그인(구글·카카오·깃허브, Supabase Auth)한 계정은 자기 경력·지원 기록만 쓰고 볼 수 있습니다. 게스트는 예제 사용자(U1~U4)만 쓸 수 있습니다. 서버는 Supabase 토큰을 확인해 계정 id를 정하고, 요청 본문의 사용자 id는 믿지 않습니다.
- 로그인할 때마다 서버가 새 열쇠를 주고, DB에는 열쇠의 지문(SHA-256)만 저장합니다. 로그아웃하면 서버에서 바로 없어지고, 로그아웃하지 않아도 24시간 뒤 끝나 Supabase 로그인을 다시 확인합니다. 끝난 열쇠로 보호된 주소 전부를 불러 거부하는지 보는 테스트: `backend/tests/test_login.py`.
- 환경설정 › 개인정보의 '계정 전체 삭제'는 서버의 모든 자료(체크포인트 포함)와 로그인 계정, 구글 연결, LangSmith 기록, 그 브라우저의 작업 공간을 지웁니다. 지우는 규칙은 `backend/app/erase.py` 한 곳에 있고, 규칙이 없는 표가 생기면 테스트가 실패합니다. 다른 기기의 브라우저에 저장된 작업 공간은 그 기기에서 지워야 합니다.
- 로그인 계정의 실행은 첫 로그인 때 동의를 받습니다. 기본값은 '동의 안 함'입니다. 동의하면 LangSmith(미국 서버)에 실행 내용까지 남기고, 동의하지 않으면 입력·출력은 빈 값, 오류는 종류 이름만 보내고 계정 id·단계·시간·토큰만 남깁니다. 환경설정 > 개인정보에서 철회할 수 있습니다. 운세는 생년월일이 있어 누구든 기록하지 않습니다. 실제 그래프로 보내는 내용을 잡아 확인하는 테스트: `backend/tests/test_trace_masking.py`.
- README·발표 자료의 공개 Trace 링크는 예제 사용자나 동의한 시연 계정의 실행만 씁니다.
- 외부로 나가는 일은 사람이 승인한 뒤에만, 보낸 기록에만 남깁니다. 실제 메일은 보내지 않습니다.
- API 키, DB 주소, 웹훅 주소는 `backend/.env`와 서버 환경변수에만 두고 저장소에 올리지 않습니다.
- 팀원의 실제 경력 자료(노션)를 쓰는 '내 경력 물어보기'(R1)는 로컬에서만 켜지고, 배포 서버와 화면 중계는 이 경로를 막습니다. 자료는 커밋하지 않습니다.

## 폴더 구조

```text
backend/
  app/graph.py          판단 그래프
  app/steps/            compare · extract · search · write(Deep Agents) · draft_check(결과물 검사) · tenure(근무 기간) · approval · consistency
  app/service.py        실행 기록, 승인·거절, 체크포인트
  app/main.py           API (FastAPI)
  evals/                시나리오, Hit@3, 한 번 호출 비교, Deep Agents 결과물 품질(agent_quality)
  tests/                pytest
data/                   예제 공고·사용자·이벤트·평가 데이터
src/
  app/(app)/demo/       데모 화면 ('AI 실제 실행' 카드)
  app/api/backend/      화면 → 백엔드 중계 (허용한 주소만 통과)
  components/agents/    실행 결과·승인 화면
  features/agent/       브라우저 시뮬레이션 엔진 (체험용)
  features/backend/     백엔드 호출
docs/                   PRD, 백엔드 가이드, QA 리포트, 라우트 목록
```

## 화면 기술 스택

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Radix UI 기반 shadcn 스타일 컴포넌트 · Zustand · TanStack Query · Recharts · Tiptap 3. 화면의 다른 메뉴(직무 분석, 기업 분석, 지원서 스튜디오, 면접 준비 등)는 목업 데이터로 동작하며, 설명은 [`docs/`](docs/)에 있습니다.
