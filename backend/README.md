# Stable Signal 백엔드

관심 공고가 새로 올라오거나 바뀌면 이전 버전과 비교하고, 내 경력에서 근거를 찾아 경력기술서 수정안을 준비한다. 할 일이 없으면 조용히 끝내고(SILENT), 정보가 부족하면 묻는다(HOLD). 회사, 공고, 인물은 모두 가상이다.

`apll970502/job-change-agent`(커밋 `a98f55f`)의 `backend/`, `data/`, `scripts/check_data.py`를 그대로 옮겨 왔다 (12/15 회의록 결정). 화면은 이 저장소의 `src/`(Next.js)이고, 서버 중계(`src/app/api/backend`)를 거쳐 이 API를 부른다.

API 키 없이도 공고 수신부터 승인, 모의 발송까지 돌아간다. `MODEL`을 넣으면 ACTION 결과물을 Deep Agents가 쓰고, 서버가 문장마다 출처와 대조해 고친다. 아직 못 하는 것은 저장소 [README의 알려진 한계](../README.md#알려진-한계)에 있다.

## 실행

Python 3.12가 필요하다. `backend` 폴더에서 처음 한 번 설치하고 점검한다. 점검은 키 값을 보여 주지 않고 있음/없음만 표시하며, 외부 API는 부르지 않는다.

```powershell
cd C:\dev\stable-signal\backend
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\check-env.ps1
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

`setup.ps1`은 `.venv`를 만들고 `requirements.txt`를 설치한 뒤 `pip check`를 하고, `.env`가 없으면 `.env.example`을 복사해 만든다(키는 비어 있음). `requirements.txt`가 바뀌었을 때도 다시 실행하면 된다.

http://localhost:8000/docs 에서 API를 볼 수 있다. 화면 연결용 설명과 예시는 [API.md](API.md)에 있다.

## 확인

`backend` 폴더에서 실행한다.

```powershell
.venv\Scripts\python -m pytest -rx
.venv\Scripts\python -m evals.graph_hit_at_3            # 서버가 쓰는 검색기의 Hit@3, API 키 필요 없음
.venv\Scripts\python -m evals.hit_at_3                  # 검색기 8가지 비교, OPENAI_API_KEY 필요. data/eval/hit_at_3.md를 새로 쓴다
.venv\Scripts\python -m app.try_search                   # 터미널 검색 시험, TRY-SEARCH: PASS
.venv\Scripts\python -m evals.scenarios S01 S02 S04 S05  # 시나리오 터미널 시험(모델 없음), SCENARIOS: PASS
.venv\Scripts\python -m evals.scenarios S01 --live       # .env 모델로 실제 실행(비용 발생) + 비용 장부 출력
.venv\Scripts\python -m evals.scenarios S01 --trace      # 모델 없이 LangSmith에만 기록(비용 없음). 평가 시트 실행 ID용
.venv\Scripts\python -m evals.judgment --repetitions 3  # 판단·효율 측정: 행동 사례를 기본/개선으로 LangSmith 실험(모델 없음, 비용 없음) → data/eval/judgment_efficiency.md
.venv\Scripts\python scripts\check_deploy.py <배포 주소>  # 배포한 서버 확인, CHECK-DEPLOY: PASS
$env:POSTGRES_TESTS=1; .venv\Scripts\python -m pytest tests/test_postgres.py -v  # .env의 DATABASE_URL이 Postgres일 때만. 임시 스키마를 만들었다 지운다
```

`xfailed`로 나오는 항목이 남은 일이다. 구현이 끝나 통과하면 테스트가 `XPASS(strict)` 실패로 알려 준다. 그때 `tests/test_action_cases.py`의 목록에서 지운다.

예시 데이터를 고쳤으면 저장소 맨 위에서 `python scripts/check_data.py`도 실행한다.

옮긴 직후(12/15) 결과: 테스트 30개 통과 + 남은 일 5개(xfail), 검색 Hit@3 8/20, 데이터 검사 통과.

## 구조

| 위치 | 하는 일 | 담당 |
| --- | --- | --- |
| `backend/app/contracts.py` | 두 사람이 함께 쓰는 상태와 약속 | 함께 |
| `backend/app/graph.py` | LangGraph 처리 흐름 | 함께 |
| `backend/app/steps/compare.py` | 중복, 옛 버전, 지원 포기 거르기(규칙 1~3) | A |
| `backend/app/steps/extract.py` | 요건과 마감 추출, 변경 판단(규칙 4~5) | A |
| `backend/app/steps/search.py` | 경력 검색, 재검색, 보류(규칙 6~7) | B |
| `backend/app/steps/match.py` | 적합도와 앞에 둘 프로젝트 TOP5 계산(모델 없음, `result.matching`) | B |
| `backend/app/index_careers.py` | 경력·지원서를 문단 조각으로 나누고, 본인+공개 조각만 통과시키는 필터. `python -m app.index_careers`로 조각 수와 격리를 확인한다 | 형준 |
| `backend/app/search.py` | 경력·공고·공시 근거 검색의 공통 입구 `search_evidence`. `method`(또는 `SEARCH_METHOD`)로 keyword·vector를 고른다 | 함께 |
| `backend/app/vector_search.py` | 벡터 검색: InMemoryVectorStore + OpenAI 임베딩, 본인+공개 조각만. 공고·공시 조각은 `public_chunks()`에 더한다 | 함께 |
| `backend/app/try_search.py` | 터미널 검색 시험 (`python -m app.try_search "질문" --user U1`) | 함께 |
| `backend/app/steps/retry.py` | 사건 2 재도전: 같은 회사에서 불합격·철회한 기록이 있으면 다른 유형 직무는 재도전 전략서(ACTION), 같은 유형(SILENT), 사유 없음(HOLD) | 다라 |
| `backend/app/steps/eve.py` | 사건 8 면접 전날: 1페이지 브리핑을 만들지(ACTION), 이미 있는지(SILENT), 면접 시간·장소가 빠졌는지(HOLD). 브리핑 글과 면접 날 운세 | 형준 |
| `backend/app/steps/market.py` | 사건 3 숨은 강점: 최근 공고 5건에서 자주 나온 경험이 경력기술서 뒤쪽에 묻혔는지(ACTION), 이미 앞쪽·경력에 없음(SILENT), 성과 수치 없음(HOLD) | 형준 |
| `backend/app/steps/stage.py` | 사건 5 서류 합격: 면접 패키지를 만들지(ACTION), 이미 있는지(SILENT), 면접 정보가 빠졌는지(HOLD) | 형준 |
| `backend/app/steps/write.py` | Deep Agents로 결과물 작성. 역할별 모델(상위·작업자)과 상위 모델 재실행(승격) | B, 공고 분석 역할은 A |
| `backend/app/usage.py` | 실행 하나의 토큰을 모델별로 세는 비용 장부와 토큰 상한 | 형준 |
| `backend/evals/scenarios.py` | 필수 시나리오 S01~S07을 터미널에서 돌려 정답과 비교. `--live`면 실제 모델과 비용 장부, `--trace`면 모델 없이 LangSmith 기록 | 형준 |
| `backend/scripts/check_deploy.py` | 배포한 서버가 화면 흐름대로 동작하는지 확인(사건 3개, 승인, 세션, 화면 주소 허용) | 형준 |
| `backend/app/steps/approval.py` | 승인 대기, 발송 직전 재확인, 모의 발송 | B |
| `backend/app/store.py`, `service.py`, `main.py` | 저장소, 실행 관리, API | A |
| `data/` | 예시 데이터와 평가 자료([설명](../data/README.md)) | 함께 |
| `src/` (화면) | Stable Signal 화면 | 다라 |

A(공고 담당)·B(경력 담당)는 아직 정하지 않았다 (회의록 '아직 정할 것').

## 남은 일

### A 공고 담당

- `read_facts`: 모델로 요건과 마감을 뽑고 원문에 있는 문장인지 확인한다.
- ~~`same_facts`: 표현만 다른 요건을 같다고 판단한다. 통과할 사례: A08~~ → 12/17 완료(규칙 기반, `tests/test_same_facts.py`)
- ~~`posting-analyst`: 이전 버전과 달라진 점을 정리한다.~~ → 완료(`read_previous_posting`, 12/19부터 서버도 변경점을 계산해 준다)
- 공고에 지원 주소가 없을 때를 처리한다. (실행당 토큰 상한은 12/16 `RUN_TOKEN_LIMIT`으로 처리)
- ~~배포한다.~~ → 완료(Render, `DEPLOY.md`)

### B 경력 담당

- `KeywordRetriever`: 벡터 검색(기준)과 하이브리드 검색(개선)을 만든다. Hit@3은 키워드 8/20(제목 낱말을 본 뒤 9/20, 12/19), 벡터 10/20(12/16), 안전판 하이브리드 10/20, 보강까지 12/20(12/18, `HybridRetriever`, 벡터 색인에만 문서 제목을 붙임). 비교는 `data/eval/search_comparison.md`.
- `rewrite` (12/16 처리): 다시 검색할수록 넓게 찾는다. 원문 → 흔한 낱말(경험·활용 등) 빼기 → 다른 표현 더하기(`SYNONYMS` 표, 예: 대시보드 → Looker Studio). 우대 요건이 비어도 다시 찾는다. A01 통과. 남은 것: 표에 없는 표현은 못 찾는다.
- `supports` (12/16 처리): 다른 팀이 맡은 문장("데이터팀이 맡았다")과 앞으로 할 일("수강 예정")을 빼고, 남은 본인 문장이 검색어와 겹칠 때만 근거로 본다. A03, A11, A12 통과. 남은 것: 규칙에 없는 말투("보조했다", "참여했다")는 거르지 못한다.
- `career-matcher` (12/18 처리): 검색으로 계산한 적합도·TOP5(`/input/matching.json`)를 받아 요건별 본인이 한 일과 프로젝트 순위 이유를 `/work/matching.json`에 쓴다. 쓰는 검색 도구도 다른 팀이 한 일과 예정인 일을 뺀다. 남은 것: `writer` 결과물 형식 다듬기.
- ~~`check_refs`: 본문이 인용한 문단으로 뒷받침되는지 확인한다.~~ → 12/19 완료(`steps/draft_check.py`, 측정 `data/eval/agent_quality.md`)
- 검색 질문을 LangSmith 데이터셋으로 올려 실험 두 개를 비교한다.

### 함께

- ~~화면 연결: `src/`에서 이 API를 부른다.~~ → 완료(`/demo`의 '실제 백엔드 실행 (LangGraph)' 카드)

## 모델과 LangSmith 연결

`backend/.env.example`을 `backend/.env`로 복사해 값을 채운다. `.env`는 커밋하지 않는다. `MODEL`은 `제공사:모델` 형식이다. OpenAI, Anthropic, Google 모두 바로 쓸 수 있다(`langchain-openai`는 직접 넣었고, 나머지 둘은 deepagents가 함께 설치한다). 키는 서버 환경변수에만 두고, 각자 본인 키를 쓴다.

`MODEL`을 넣으면 `write.py`가 임시 초안 대신 Deep Agents를 쓴다.

### 역할별 모델과 비용 장부 (12/16)

| 역할 | 모델 | 팀 약속 |
| --- | --- | --- |
| 조정자, `writer` | `MODEL` (상위) | 팀 Claude 키 (오기 전까지는 luna) |
| `posting-analyst`, `career-matcher` | `MODEL_LIGHT` (작업자, 비우면 `MODEL`) | 실행하는 사람 본인 OpenAI 키 |
| 임베딩 (`SEARCH_METHOD=vector`) | `OPENAI_EMBEDDING_MODEL` | 본인 OpenAI 키 |

- 승격: 작업자 모델을 쓴 결과가 출처 확인(`check_refs`)을 통과하지 못하면 상위 모델만으로 한 번 다시 실행하고, 그 이유를 `result.usage.escalated`에 남긴다.
- 출처 검사: 다시 실행해도(작업자 모델이 없으면 처음부터) 경력 자료에 없는 출처가 남거나 출처가 하나도 없으면, 실패가 아니라 **HOLD**(`INSUFFICIENT_EVIDENCE`, 규칙 6)로 끝난다. 승인 요청과 모의 발송은 만들지 않고, 쓴 토큰은 `result.usage`에 남는다.
- 토큰 상한: `RUN_TOKEN_LIMIT`(기본 200000, 재실행 포함). 넘으면 그 자리에서 멈추고 실패로 기록한다.
- 비용 장부: 실행 결과의 `result.usage`에 역할별 모델, 모델별 토큰, 추정 비용(`usage.py`의 가격표)이 남는다. 실패한 실행에도 남는다.
- 12/22 비교: `MODEL_LIGHT`를 비운 실행(전부 상위)과 채운 실행(나눠 쓰기)의 `result.usage`를 같은 사건으로 비교한다.

## 내 노션 자료 (R1, 로컬 전용)

내 노션의 실제 경력기술서·면접 기록(기업별 지원 현황)·프로젝트 아카이브를 가져와 화면 **MY 커리어 → 내 노션 자료**와 대시보드 카드에서 본다. 튜터 규칙에 따라 로컬에서만 쓴다.

```
.venv\Scripts\python scripts\import_notion.py   # backend/.env의 NOTION_TOKEN 필요
```

- 가져온 자료는 `backend/private/notion/`에만 저장된다(.gitignore로 막힘). 노션을 고쳤으면 다시 실행한다.
- `backend/.env`에 `PRIVATE_NOTES=true`를 넣고 백엔드를 다시 켜야 열린다. 배포 서버에는 넣지 않는다.
- 두 겹으로 막는다: 백엔드는 꺼져 있으면 `/private/*`를 404로 답하고, 화면 중계는 배포(production)에서 백엔드에 닿기 전에 404를 준다.
- 질문할 때 LangSmith 기록을 끈다. 예시 사용자(U1~U4)의 검색·평가에는 섞지 않는다.
- 노션에서 안 보이는 페이지는 그 페이지 ··· → 연결(Connections) → 우리 통합을 추가한다.

## 배포할 때

- Render 배포 순서, 정할 것, 확인 방법은 [DEPLOY.md](DEPLOY.md)에 있다.
- API는 맨 위 폴더에서 `docker build -f backend/Dockerfile .`로 만든다. 환경변수는 `DATABASE_URL`(Postgres), `ALLOWED_ORIGINS`(화면 주소)와 모델, LangSmith 값이 필요하다.
- Postgres에서는 표를 public이 아닌 `DATABASE_SCHEMA`(기본 `stable_signal`) 스키마에 자동으로 만든다. SQL을 손으로 실행할 필요가 없다. 체크포인터 표(`checkpoints` 등)도 같은 스키마에 생긴다.
- `docker-compose.yml`은 내 컴퓨터에서 Postgres로 확인할 때만 쓰는 로컬용이다. 수업 DB에서는 본인 스키마와 본인 계정만 쓴다.
- 중단 복구가 서버 한 대를 가정하므로 API는 한 대만 띄운다. 새 버전을 배포할 때도 두 대가 겹치지 않게 한다.
- 12/16 확인: 로컬 PostgreSQL 18에서 표가 전용 스키마에만 생기고(public 그대로), 승인 대기 중 서버를 껐다 켜도 승인하면 발송함 1건, `check_deploy.py` 8/8. Docker 이미지는 Render가 빌드해 배포했다. 실제 모델 호출과 LangSmith 기록도 12/16에 확인했다. Supabase는 아직이다.
