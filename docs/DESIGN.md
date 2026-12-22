# 설계 그림

Stable Signal이 어떻게 생겼고 어떻게 판단하는지 그림 3장으로 정리했습니다. 그림은 GitHub에서 바로 보이는 Mermaid로 그렸고, 코드(`backend/app/graph.py`, `backend/app/steps/write.py`)와 같은 내용입니다.

1. [전체 아키텍처](#1-전체-아키텍처): 화면, 백엔드, DB, 바깥 서비스가 어떻게 이어지는지
2. [LangGraph 분기](#2-langgraph-분기): 사건마다 어느 단계를 거쳐 ACTION·SILENT·HOLD가 되는지
3. [Deep Agents 역할과 도구 권한](#3-deep-agents-역할과-도구-권한): 결과물을 쓰는 팀이 무엇을 할 수 있고 무엇을 못 하는지

## 1. 전체 아키텍처

```mermaid
flowchart LR
  user["사용자 브라우저"]

  subgraph vercel["Vercel"]
    ui["Next.js 화면<br/>홈 · 지원 현황 · 지원서 편집 · /demo"]
    proxy["/api/backend 중계<br/>허용한 주소만 통과"]
  end

  subgraph render["Render"]
    api["FastAPI<br/>/events · /state · /runs/:id/decision"]
    lg["LangGraph 판단 그래프"]
    retriever["검색기 (LangChain)<br/>BM25 키워드 · 벡터는 선택"]
    agents["Deep Agents<br/>팀장 1 + 팀원 3"]
  end

  subgraph supabase["Supabase Postgres · stable_signal 스키마"]
    tables["표: sessions · applications · seen · runs · outbox"]
    checkpoint["LangGraph 체크포인트<br/>승인 대기를 저장"]
  end

  files["예제 자료 data/<br/>공고 · 경력 · 지원서 · 면접 (가상)"]
  model["모델 API<br/>MODEL · MODEL_LIGHT"]
  langsmith["LangSmith<br/>실행 ID = Trace ID"]
  slack["Slack 시연 채널<br/>시연 키가 있는 사건만"]

  user --> ui --> proxy --> api
  api --> lg
  api <--> tables
  lg <--> checkpoint
  lg --> retriever --> files
  lg -- "ACTION일 때만" --> agents --> model
  lg -. "모든 실행 기록" .-> langsmith
  api -. "준비 완료 소식" .-> slack
```

| 칸 | 하는 일 |
| --- | --- |
| Next.js 화면 (Vercel) | 사용자가 보는 화면. 백엔드 주소를 모르고, 같은 사이트의 `/api/backend/*`만 부릅니다. |
| `/api/backend` 중계 | 서버에서 `BACKEND_URL`로 그대로 넘깁니다. `API.md`에 있는 주소만 통과시키고, 내 실제 경력 자료(`private/*`)는 배포 사이트에서 막습니다. |
| FastAPI (Render) | 사건을 받고(`/events`), 화면에 상태를 주고(`/state`), 승인·거절을 받습니다(`/runs/:id/decision`). 게스트 세션마다 실행 횟수를 30번으로 제한합니다. |
| LangGraph | 사건을 판단하는 그래프. 확실한 것(중복, 버전, 마감, 근거 유무)은 코드가 판단하고, 결과물 쓰기만 Deep Agents에 맡깁니다. |
| 검색기 | 공고 문단과 내 경력 문단을 찾습니다. 기본은 BM25 키워드 검색이고, `SEARCH_METHOD=vector`면 임베딩 검색을 씁니다. |
| Deep Agents | ACTION으로 판단된 뒤에만 불러서 수정안, 면접 패키지, 재도전 전략서를 씁니다. 모델이 없으면 규칙으로 만든 임시 초안을 씁니다. |
| Supabase Postgres | 지원 상태, 처리한 사건, 실행 기록, 보낸 기록과 LangGraph 체크포인트. 모두 `stable_signal` 스키마에 둡니다(로컬은 SQLite). |
| LangSmith | 실행마다 Trace를 남깁니다. 화면의 실행 ID로 바로 찾아갈 수 있습니다. |
| Slack | 팀 시연 키(`X-Demo-Key`)가 맞는 사건의 준비가 끝났을 때만 새 공고·서류 합격·마감 임박·면접 전날 소식을 시연 채널에 알립니다. 받는 사람, 메일 제목·본문, 경력 내용은 넣지 않습니다. |

배포: `main`에 머지하면 Vercel은 바로 다시 배포되고, Render는 GitHub Actions(`render-deploy.yml`)가 배포 훅을 불러 다시 배포합니다.

**실제 경력은 로그인한 본인 계정에서만 씁니다.** 로그인하지 않은 게스트 체험에는 지금처럼 예제 데이터(`data/`, U1~U4)만 나옵니다. 팀원의 실제 경력은 로그인한 계정에만 묶이고, 다른 계정과 기록에 섞이지 않게 나눴습니다(12/18 팀 결정, 일부 진행 중).

| 장치 | 내용 | 상태 |
| --- | --- | --- |
| 로그인 | Supabase 로그인을 붙이고, 게스트 체험 버튼은 그대로 둡니다(발제의 로그아웃 체험). 백엔드는 로그인 토큰으로 확인된 계정 id만 받습니다. | 다라, 진행 중 |
| 계정별 저장 | 실제 경력은 저장소 파일이 아니라 DB `careers` 표에 계정별로 넣고, Supabase RLS로 본인만 읽고 씁니다. | 다라, 진행 중 |
| 계정별 검색·출처 검사 | 그래프의 경력 검색과 출처 검사가 로그인한 계정의 경력만 봅니다. 출처 이름은 `<계정 id>/resume#3` 형식이고, 다른 계정의 출처가 섞이면 HOLD입니다. 형준 계정으로 돌리면 다라 경력이 0건이라는 테스트가 있습니다. | 형준, [#59](https://github.com/darajeong/stable-signal/pull/59) |
| 기록 끄기 | 실제 경력이 들어간 계정으로 돌린 실행은 LangSmith 기록을 끕니다. 시연은 예제 경력 계정이나 게스트로 해서 발표 화면에는 예제만 나옵니다. | 다라, 진행 중 |

로컬 전용 화면 'MY 커리어 → 내 노션 자료'(`backend/private/notion/`, `PRIVATE_NOTES=true`일 때만, 배포 사이트에서는 `/api/backend` 중계가 `private/*`를 404로 막음)는 그대로 둡니다. 이 화면도 LangSmith 기록을 끄고 실행합니다.

## 2. LangGraph 분기

사건 종류에 따라 첫 단계가 정해지고, 각 단계는 판단이 나면 그 자리에서 끝냅니다. SILENT로 끝나는 실행은 모델을 한 번도 부르지 않습니다. 근거가 부족해 HOLD로 끝나는 실행은 AI 재확인을 켠 서버(배포 서버)에서만 모델에 근거를 물어봅니다. 결과물이 생긴 실행만 사람의 승인을 기다립니다.

```mermaid
flowchart TD
  start(["사건 도착"])

  start -->|"공고 신규·변경"| compare
  start -->|"사건 6 지원서 저장"| consistency
  start -->|"사건 5 서류 합격"| stage
  start -->|"사건 3 최근 공고 5건"| market
  start -->|"사건 8 면접 전날"| eve

  compare["compare<br/>규칙 1·2·3·10·8"]
  retry["retry<br/>사건 2 재도전"]
  extract["extract<br/>규칙 9·4·5"]
  search["search<br/>근거 검색, 다시 찾기 최대 2번"]
  hold["hold<br/>규칙 6"]
  accept["accept<br/>규칙 7"]
  write["write<br/>Deep Agents 또는 규칙 초안"]
  consistency["consistency<br/>지원서끼리 수치 비교"]
  stage["stage<br/>면접 정보 확인"]
  market["market<br/>공고에 자주 나온 경험"]
  eve["eve<br/>면접 시간·장소 확인"]
  approve["approve<br/>사람 승인 대기 (interrupt)"]
  recheck["recheck<br/>최신 버전 · 72시간 만료"]
  send["send<br/>보낸 기록 1건"]

  compare -->|"중복 · 지난 버전 · 지원 포기 · 희망 직무와 무관"| silent1["SILENT"]
  compare --> retry
  retry -->|"같은 유형 직무"| silent2["SILENT"]
  retry -->|"지난 탈락·철회 사유 없음"| hold2["HOLD"]
  retry -->|"지난 기록 없음 또는 다른 직무"| extract
  extract -->|"접수 끝남 · 요건과 마감이 그대로"| silent3["SILENT"]
  extract -->|"마감·필수 요건 없음"| hold3["HOLD"]
  extract --> search

  stage -->|"서류 합격 아님 · 패키지 이미 있음"| silent4["SILENT"]
  stage -->|"면접 일정·형식 없음"| hold4["HOLD"]
  stage --> search
  eve -->|"서류 합격 전 · 브리핑 이미 있음"| silent5["SILENT"]
  eve -->|"면접 시간·장소 없음"| hold5["HOLD"]
  eve --> search

  search -->|"근거가 빈 요건"| search
  search -->|"필수 요건 근거 없음 (사건 2·5·8은 '근거 없음'으로 적고 계속)"| hold
  search --> accept
  hold --> hold6["HOLD"]
  accept --> write
  write -->|"없는 출처를 썼음"| hold7["HOLD"]
  write --> approve

  consistency -->|"수치가 모두 같음"| silent6["SILENT"]
  consistency -->|"원본에서도 못 찾음"| hold8["HOLD"]
  consistency -->|"원본 기준 수정안"| approve
  market -->|"이미 앞쪽 · 경력에 없음 · 반복 없음"| silent7["SILENT"]
  market -->|"성과 수치·역할 없음"| hold9["HOLD"]
  market -->|"순서 수정안"| approve

  approve -->|"거절"| none["발송 0건"]
  approve -->|"승인"| recheck
  recheck -->|"새 버전 도착 · 만료"| none
  recheck --> send

  classDef silent fill:#eef1f5,stroke:#8a94a6,color:#333
  classDef holdc fill:#fff4dc,stroke:#d99a00,color:#333
  classDef act fill:#e3f6ea,stroke:#2e9d5b,color:#333
  class silent1,silent2,silent3,silent4,silent5,silent6,silent7 silent
  class hold,hold2,hold3,hold4,hold5,hold6,hold7,hold8,hold9 holdc
  class approve,recheck,send act
```

| 사건 | 첫 단계 | ACTION이면 만드는 것 | 결과물을 쓰는 곳 |
| --- | --- | --- | --- |
| 공고 신규·변경 | compare | 경력기술서 수정안(작성 중) 또는 면접 예상 질문(지원 완료) | Deep Agents |
| 사건 2 재도전 | compare → retry | 재도전 전략서 | Deep Agents |
| 사건 3 숨은 강점 | market | 경력기술서 '주요 업무' 순서 수정안 | 규칙 (모델 없음) |
| 사건 5 서류 합격 | stage | 면접 패키지 (예상 질문 10개, 역질문 3개) | Deep Agents |
| 사건 6 지원서 저장 | consistency | 원본 경력 기준 수치 수정안 | 규칙 (모델 없음) |
| 사건 8 면접 전날 | eve | 1페이지 브리핑 | 규칙 (모델 없음) |

모델이 설정되지 않은 서버에서는 'Deep Agents' 칸도 규칙으로 만든 임시 초안을 씁니다. 판단, 승인, 발송 흐름은 같습니다. 규칙 번호별 조건과 사유 코드는 [README의 동작 방식](../README.md#동작-방식) 표에 있습니다.

<details>
<summary>코드에서 바로 뽑은 그래프 (<code>graph.get_graph().draw_mermaid()</code>)</summary>

점선은 조건에 따라 갈라지는 길, 실선은 늘 가는 길입니다. 위 그림은 이 그래프에 갈림길마다 조건을 적은 것입니다.

```mermaid
graph TD;
	__start__([<p>__start__</p>]):::first
	compare(compare)
	retry(retry)
	extract(extract)
	search(search)
	hold(hold)
	accept(accept)
	write(write)
	approve(approve)
	recheck(recheck)
	send(send)
	consistency(consistency)
	stage(stage)
	market(market)
	eve(eve)
	__end__([<p>__end__</p>]):::last
	__start__ -.-> compare;
	__start__ -.-> consistency;
	__start__ -.-> eve;
	__start__ -.-> market;
	__start__ -.-> stage;
	accept --> write;
	approve -.-> __end__;
	approve -.-> recheck;
	compare -.-> __end__;
	compare -.-> retry;
	consistency -.-> __end__;
	consistency -.-> approve;
	eve -.-> __end__;
	eve -.-> search;
	extract -.-> __end__;
	extract -.-> search;
	market -.-> __end__;
	market -.-> approve;
	recheck -.-> __end__;
	recheck -.-> send;
	retry -.-> __end__;
	retry -.-> extract;
	search -.-> accept;
	search -.-> hold;
	stage -.-> __end__;
	stage -.-> search;
	write -.-> __end__;
	write -.-> approve;
	hold --> __end__;
	send --> __end__;
	search -.-> search;
	classDef default fill:#f2f0ff,line-height:1.2
	classDef first fill-opacity:0
	classDef last fill:#bfb6fc
```

</details>

## 3. Deep Agents 역할과 도구 권한

그래프가 ACTION으로 판단한 뒤 `write` 단계에서만 부릅니다. 팀장이 할 일을 적고 팀원에게 맡기며, 팀원끼리는 대화 대신 파일로 결과를 넘깁니다. 어떤 역할에도 발송 도구가 없습니다. 발송은 사람이 승인한 뒤 그래프의 `send` 단계만 합니다.

```mermaid
flowchart TB
  input[("/input<br/>공고 원문 · 경력기술서 · 검색한 근거 · 적합도")]

  lead["팀장 (조정자) · MODEL<br/>도구: write_todos, task"]

  subgraph workers["팀원"]
    analyst["posting-analyst · MODEL_LIGHT<br/>도구: read_posting, search_postings, read_previous_posting"]
    matcher["career-matcher · MODEL_LIGHT<br/>도구: search_my_career"]
    writer["writer · MODEL<br/>도구: 없음 (파일만 읽음)"]
  end

  req[("/work/requirements.md<br/>요건 · 원문 위치 · 이전 버전과 달라진 점")]
  match[("/work/matching.json<br/>요건별 본인 근거 · 앞에 둘 프로젝트")]
  result[("/result.md<br/>결과물, 문장마다 경력 출처")]

  check{"출처 검사<br/>자료에 없는 출처?"}
  approve["그래프의 approve<br/>사람 승인 대기"]
  held["HOLD<br/>승인 요청 없음"]

  input -.-> lead
  lead -- "task" --> analyst
  lead -- "task" --> matcher
  lead -- "task" --> writer
  analyst -- "쓰기" --> req
  matcher -- "쓰기" --> match
  req -.-> writer
  match -.-> writer
  writer -- "쓰기" --> result
  result --> check
  check -- "통과" --> approve
  check -- "상위 모델로 다시 써도 실패" --> held
```

| 역할 | 모델 | 따로 준 도구 (모두 읽기·검색) | 쓸 수 있는 파일 | 못 하는 것 |
| --- | --- | --- | --- | --- |
| 팀장 (조정자) | `MODEL` | `write_todos`(할 일 적기), `task`(팀원에게 맡기기) | `/work/**`, `/result.md` | 발송, `/input` 고치기 |
| posting-analyst | `MODEL_LIGHT` | `read_posting`, `search_postings`, `read_previous_posting` | `/work/requirements.md` | 경력 검색, 결과물 쓰기, 발송 |
| career-matcher | `MODEL_LIGHT` | `search_my_career` (본인 경력만, 다른 팀이 한 일·예정인 일은 빠짐) | `/work/matching.json` | 공고 읽기 도구, 결과물 쓰기, 발송 |
| writer | `MODEL` | 없음 | `/result.md` | 검색, 다른 파일 쓰기, 발송 |

- **읽기와 쓰기:** 모든 역할은 Deep Agents 기본 파일 도구로 파일을 읽을 수 있고, 쓰기는 표의 경로만 허용하고 나머지는 모두 막습니다(`files_rule`, `FilesystemPermission`).
- **역할별 모델:** 판단이 필요한 팀장과 writer는 상위 모델(`MODEL`), 자료 정리만 하는 두 팀원은 작은 모델(`MODEL_LIGHT`)을 씁니다. 작은 모델 결과가 출처 검사를 통과하지 못하면 상위 모델 하나로 한 번 다시 씁니다.
- **비용 상한:** 실행 하나가 쓸 수 있는 토큰은 다시 쓰기까지 합쳐 `RUN_TOKEN_LIMIT`(기본 200,000)입니다. 넘으면 멈춥니다.
- **출처 검사:** `/result.md`의 `[U1/P-03#2]` 같은 출처가 본인 경력 자료에 실제로 있는지 코드가 확인합니다. 없는 출처가 남으면 승인 요청을 만들지 않고 HOLD `INSUFFICIENT_EVIDENCE`로 끝냅니다.
- **자료 속 지시 무시:** `/input`의 공고 글은 자료로만 읽고, 그 안에 지시가 있어도 따르지 않도록 팀장 지침에 적었습니다.
