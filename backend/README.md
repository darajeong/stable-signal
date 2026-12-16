# Stable Signal 백엔드

관심 공고가 새로 올라오거나 바뀌면 이전 버전과 비교하고, 내 경력에서 근거를 찾아 경력기술서 수정안을 준비한다. 할 일이 없으면 조용히 끝내고(SILENT), 정보가 부족하면 묻는다(HOLD). 회사, 공고, 인물은 모두 가상이다.

`apll970502/job-change-agent`(커밋 `a98f55f`)의 `backend/`, `data/`, `scripts/check_data.py`를 그대로 옮겨 왔다 (12/15 회의록 결정). 화면은 이 저장소의 `src/`(Next.js)이고, 화면에서 이 API를 부르는 연결은 다음 단계에서 한다.

지금은 뼈대다. API 키 없이도 공고 수신부터 승인, 모의 발송까지 돌아간다. 검색, 판단, 글쓰기에는 임시 구현이 들어 있고 `TODO(A)`, `TODO(B)`로 표시했다.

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
.venv\Scripts\python -m evals.hit_at_3
.venv\Scripts\python -m evals.hit_at_3 --method vector   # OpenAI 임베딩, OPENAI_API_KEY 필요
.venv\Scripts\python -m app.try_search                   # 터미널 검색 시험, TRY-SEARCH: PASS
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
| `backend/app/index_careers.py` | 경력·지원서를 문단 조각으로 나누고, 본인+공개 조각만 통과시키는 필터. `python -m app.index_careers`로 조각 수와 격리를 확인한다 | 형준 |
| `backend/app/search.py` | 경력·공고·공시 근거 검색의 공통 입구 `search_evidence`. `method`(또는 `SEARCH_METHOD`)로 keyword·vector를 고른다 | 함께 |
| `backend/app/vector_search.py` | 벡터 검색: InMemoryVectorStore + OpenAI 임베딩, 본인+공개 조각만. 공고·공시 조각은 `public_chunks()`에 더한다 | 함께 |
| `backend/app/try_search.py` | 터미널 검색 시험 (`python -m app.try_search "질문" --user U1`) | 함께 |
| `backend/app/steps/write.py` | Deep Agents로 결과물 작성 | B, 공고 분석 역할은 A |
| `backend/app/steps/approval.py` | 승인 대기, 발송 직전 재확인, 모의 발송 | B |
| `backend/app/store.py`, `service.py`, `main.py` | 저장소, 실행 관리, API | A |
| `data/` | 예시 데이터와 평가 자료([설명](../data/README.md)) | 함께 |
| `src/` (화면) | Stable Signal 화면 | 다라 |

A(공고 담당)·B(경력 담당)는 아직 정하지 않았다 (회의록 '아직 정할 것').

## 남은 일

### A 공고 담당

- `read_facts`: 모델로 요건과 마감을 뽑고 원문에 있는 문장인지 확인한다.
- `same_facts`: 표현만 다른 요건을 같다고 판단한다. 통과할 사례: A08
- `posting-analyst`: 이전 버전과 달라진 점을 정리한다.
- 공고에 지원 주소가 없을 때와 실행당 토큰 상한을 처리한다.
- 배포한다.

### B 경력 담당

- `KeywordRetriever`: 벡터 검색(기준)과 하이브리드 검색(개선)을 만든다. Hit@3은 키워드 8/20, 벡터 10/20이다(12/16). 남은 것은 하이브리드(개선).
- `rewrite` (12/16 처리): 다시 검색할수록 넓게 찾는다. 원문 → 흔한 낱말(경험·활용 등) 빼기 → 다른 표현 더하기(`SYNONYMS` 표, 예: 대시보드 → Looker Studio). 우대 요건이 비어도 다시 찾는다. A01 통과. 남은 것: 표에 없는 표현은 못 찾는다.
- `supports` (12/16 처리): 다른 팀이 맡은 문장("데이터팀이 맡았다")과 앞으로 할 일("수강 예정")을 빼고, 남은 본인 문장이 검색어와 겹칠 때만 근거로 본다. A03, A11, A12 통과. 남은 것: 규칙에 없는 말투("보조했다", "참여했다")는 거르지 못한다.
- `career-matcher`, `writer`: 지시문과 결과물 형식을 다듬는다.
- `check_refs`: 본문이 인용한 문단으로 뒷받침되는지 확인한다.
- 검색 질문을 LangSmith 데이터셋으로 올려 실험 두 개를 비교한다.

### 함께

- 화면 연결: `src/`에서 이 API를 부른다. `/demo` 연결 방식은 다라가 정한다 (사건 2·3·4·6 실행 카드 아래에 서버 연결 패널).

## 모델과 LangSmith 연결

`backend/.env.example`을 `backend/.env`로 복사해 값을 채운다. `.env`는 커밋하지 않는다. `MODEL`은 `제공사:모델` 형식이다. OpenAI, Anthropic, Google 모두 바로 쓸 수 있다(`langchain-openai`는 직접 넣었고, 나머지 둘은 deepagents가 함께 설치한다). 키는 서버 환경변수에만 두고, 각자 본인 키를 쓴다.

`MODEL`을 넣으면 `write.py`가 임시 초안 대신 Deep Agents를 쓴다.

## 배포할 때

- API는 맨 위 폴더에서 `docker build -f backend/Dockerfile .`로 만든다. 환경변수는 `DATABASE_URL`(Postgres), `ALLOWED_ORIGINS`(화면 주소)와 모델, LangSmith 값이 필요하다.
- `docker-compose.yml`은 내 컴퓨터에서 Postgres로 확인할 때만 쓰는 로컬용이다. 수업 DB에서는 본인 스키마와 본인 계정만 쓴다.
- 중단 복구가 서버 한 대를 가정하므로 API는 한 대만 띄운다. 새 버전을 배포할 때도 두 대가 겹치지 않게 한다.
- Postgres, Docker 이미지, 실제 모델 호출, LangSmith 기록은 아직 실행해 보지 않았다.
