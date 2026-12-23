# 백엔드 배포 (Render, 노션 12/17)

배포 주소가 생기면 다라가 Vercel의 `BACKEND_URL`에 넣어 사이트와 연결한다. 키와 비밀번호는 Render 화면의 환경변수에만 넣는다. GitHub, Slack, 화면 공유에는 올리지 않는다.

## 1. 먼저 정할 것 (다라·형준)

| 정할 것 | 추천 | 이유 |
| --- | --- | --- |
| 모델 (`MODEL`) | `openai:gpt-6-luna` (12/19부터 켜 둠) | ACTION 결과물을 Deep Agents가 쓴다. 비워도 판단(ACTION·SILENT·HOLD), 승인, 모의 발송함은 모두 동작하고(12/16 확인), 결과물만 임시 초안이 된다(비용 0). |
| 키와 비용 상한 | 본인 OpenAI 키, `RUN_TOKEN_LIMIT`은 기본값 200,000 그대로, OpenAI 계정의 사용 한도 | 실행 하나에 평균 10.6만 토큰을 쓰므로 상한을 크게 낮추면 글이 중간에 끊긴다. 공개 사이트라 누가 눌러도 키 주인에게 비용이 나간다. 세션당 30회(`RUN_LIMIT`) 상한은 있지만 세션은 새로 만들 수 있다. Claude 팀 키는 넣지 않는다(로컬 최종 데모용). |
| DB (`DATABASE_URL`) | 처음에는 비운다 → 나중에 Postgres | 비우면 서버 안 SQLite를 쓴다. Render 무료 서버는 잠들거나 다시 배포하면 파일이 지워져 게스트 기록이 사라진다. 오래 남기려면 Postgres 주소를 넣는다. 표는 `DATABASE_SCHEMA`(기본 `stable_signal`) 스키마에 자동으로 생긴다. Supabase는 session pooler 주소를 쓴다. |
| LangSmith 기록 | 처음에는 끈다 | 켜면 사이트 방문자의 실행까지 키 주인의 LangSmith에 쌓인다. |

## 2. Render에서 만드는 순서 (Docker 방법, 추천)

1. render.com에 로그인한다(가입과 비밀번호는 본인이 직접).
2. **New → Web Service** → **Public Git Repository**에 `https://github.com/darajeong/stable-signal`을 넣는다.
3. 설정을 이렇게 고른다.

   | 칸 | 값 |
   | --- | --- |
   | Name | `stable-signal-api` (Render가 뒤에 글자를 붙여 `https://stable-signal-api-9id9.onrender.com`처럼 된다. 지금 서버 주소가 이것이다) |
   | Region | Singapore (한국과 가장 가깝다) |
   | Branch | `main` |
   | Language | Docker |
   | Root Directory | 비운다 |
   | Dockerfile Path | `backend/Dockerfile` |
   | Docker Build Context Directory | `.` |
   | Instance Type | Free |
   | Health Check Path | `/health` (Advanced 안에 있다) |

4. **Environment Variables**에 넣는다. `PORT`는 Render가 알아서 넣는다.

   | 이름 | 값 |
   | --- | --- |
   | `ALLOWED_ORIGINS` | `https://stable-signal.vercel.app` |
   | `MODEL` | 1번에서 정한 대로. 비우려면 이 줄을 넣지 않는다 |
   | `EVIDENCE_JUDGE`, `EVIDENCE_FALLBACK` | 둘 다 `1` (12/21부터 켜 둠). AI 재확인과 AI 근거 찾기이고 같이 켠다. 끄려면 두 줄을 지운다. 기록: `data/eval/evidence_rules.md` 4·5차 |
   | `DATABASE_URL` | 1번에서 정한 대로. 비우려면 이 줄을 넣지 않는다 |
   | `LANGSMITH_TRACING` | `false` (기록을 켜려면 `true`와 `LANGSMITH_API_KEY`, `LANGSMITH_PROJECT=stable-signal`) |
   | `SLACK_ENABLED` | `true`면 시연 알림과 매일 아침 자동 알림을 보낸다. 안 쓸 때는 넣지 않는다 |
   | `SLACK_WEBHOOK_URL` | 슬랙 웹훅 주소(`https://hooks.slack.com/...`). 비밀번호처럼 다룬다 |
   | `DEMO_KEY` | 팀만 아는 아무 문자열. 이 키로 보낸 사건만 슬랙에 알린다 |

5. **Create Web Service**를 누른다. 빌드 로그 끝에 `Application startup complete`가 나오면 된다(처음 빌드는 몇 분 걸린다).
6. 확인한다. 내 컴퓨터 `backend` 폴더에서:

   ```
   .venv\Scripts\python scripts\check_deploy.py https://stable-signal-api-9id9.onrender.com
   ```

   `CHECK-DEPLOY: PASS (8/8)`이면 끝이다. 사건 3개(ACTION·SILENT·HOLD), 승인 → 모의 발송함 1건, 세션 없는 요청 차단, 화면 주소 허용과 다른 주소 차단, `/docs`를 확인한다. 키는 필요 없다. 서버에 모델을 넣었다면 첫 사건에서 비용이 들고, 비용 장부가 함께 나온다.
7. 주소를 다라에게 보낸다 → Vercel `BACKEND_URL`.

## 3. 알아 둘 것

- **잠자기**: 무료 서버는 15분 동안 요청이 없으면 잠든다. 다음 첫 요청은 1분쯤 걸린다. 시연 전에 `주소/health`를 한 번 열어 깨운다. 화면(`route.ts`)도 첫 요청을 오래 기다리게 둔다.
- **서버는 한 대만**: 승인과 중단 복구가 서버 한 대를 가정한다. 인스턴스 수를 늘리지 않는다.
- **새 코드 반영**: main에 `backend/`나 `data/`가 바뀌어 머지되면 GitHub Actions(`.github/workflows/render-deploy.yml`)가 Render 배포 훅을 불러 자동으로 다시 배포한다. 아래 '자동 배포 연결'을 한 번 해 둬야 한다. 급하면 Render에서 **Manual Deploy → Deploy latest commit**을 누르거나 Actions 탭에서 **Render 배포 → Run workflow**를 누른다.
- **노션의 다른 방법(Python 직접)**: Root Directory `backend`, Build `pip install -r requirements.txt`, Start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, 환경변수 `PYTHON_VERSION=3.12.8`. 예시 데이터(`data/`)가 `backend` 밖에 있어서, 우리가 내 컴퓨터에서 같은 배치로 확인한 Docker 방법을 추천한다.

## 자동 배포 연결 (12/17)

저장소(다라 계정)와 Render 서비스(형준 계정)가 달라 Render의 'On Commit' 자동 배포가 머지 소식을 받지 못했다(#31·#32·#35 자동 배포 안 됨). 그래서 배포 훅을 쓴다.

1. (형준) Render → Settings → **Deploy Hook** 주소를 복사해 다라에게 **카톡으로만** 보낸다. 이 주소만 있으면 누구나 배포를 부를 수 있으니 비밀번호처럼 다룬다(슬랙·GitHub·노션에 적지 않는다).
2. (다라, 저장소 관리자) GitHub → Settings → Secrets and variables → Actions → **New repository secret**: 이름 `RENDER_DEPLOY_HOOK_URL`, 값은 받은 주소.
3. (형준) 두 번 배포되지 않게 Render → Settings → **Auto-Deploy**를 Off로 바꾼다.
4. 확인: Actions 탭 → Render 배포 → Run workflow → 초록색 → Render Events에 새 배포 → `scripts/check_deploy.py`로 8/8.

- 훅 주소가 새 나왔거나 새어 나갔으면 Render에서 **Regenerate**로 바꾸고 2번 값을 고친다.

## 4. 12/16 확인한 것

- Docker 이미지와 같은 배치(`app`과 `data`만, `.env` 없음, 키 없음)로 서버를 띄우고 `check_deploy.py`로 8/8 통과.
- 이미지에는 `.env`가 들어가지 않는다(`.dockerignore`가 `backend/requirements.txt`, `backend/app`, `data`만 넣는다. 평가 자료 `data/eval`도 뺀다).
- 실제 Docker 빌드는 이 컴퓨터에서 Docker Desktop이 꺼져 있어 해 보지 못했다. Render에서 처음 빌드할 때 확인한다.

## 매일 아침 자동 알림 (`app/daily.py`)

`.github/workflows/daily-alerts.yml`이 한국 시간 09:07, 10:07, 12:07에 `POST /alerts/run`을 부른다. 비밀값은 필요 없다. 이미 보낸 소식은 다시 보내지 않고, 응답과 로그에는 건수만 남는다.

- `SLACK_ENABLED=true`일 때만 보낸다. 자동 알림을 쓰려면 평소에도 켜 둔다. 끄면 `{"ok": false, "reason": "slack_off"}`이고 Actions에 빨간불이 뜬다.
- 시연 키가 있는 브라우저가 사이트를 열면 마감일, 면접일, 희망 직무가 서버에 저장된다. 30일 동안 열지 않으면 지운다.
- 새 공고는 쿠팡, 당근, 크래프톤, 센드버드, 몰로코, 포티투닷, 퓨리오사AI, 서울로보틱스, 네오위즈, 트웰브랩스, 프렌들리AI의 공개 채용 목록에서 찾는다. 다른 회사는 `BOARDS`에 더한다.
- 바로 확인하려면 Actions 탭 → 매일 아침 알림 → Run workflow, 또는 사이트의 알림·승인 → '지금 확인하기'.

## 슬랙 시연 알림 (노션 9. 알림 정책)

발표 중 사건을 보내고 AI가 준비를 마치면(ACTION) 슬랙 시연 채널에 소식이 1건 올라가게 한다. 새 공고, 공고 조건 변경, 재도전, 마감 임박, 서류 합격, 면접 전날 여섯 가지와, 공고에 맞춘 지원서 수정안을 승인했을 때의 '지원 준비 끝'까지 모두 여섯 가지다. 실제 메일은 보내지 않는다.

1. Render 환경변수에 `SLACK_ENABLED=true`, `SLACK_WEBHOOK_URL`, `DEMO_KEY`를 넣고 저장·배포한다.
2. 발표용 브라우저에서 `https://stable-signal.vercel.app/demo#demo-key=DEMO_KEY와같은값`을 한 번 연다. 키는 그 브라우저에만 저장되고 주소창에서는 바로 지워진다. 지우려면 `/demo#demo-key=`로 연다.
3. /demo '실제 백엔드' 카드에서 사건을 보낸다. 준비가 끝나면 슬랙에 1건이 올라오고, 실행 기록 `result.slack`에 `보냄`이 남는다.

- 시연 키가 없는 일반 방문자의 사건은 슬랙에 가지 않는다. SILENT, HOLD, 다른 승인, 거절, 문장만 바뀐 새 버전도 알리지 않는다.
- 슬랙이 실패해도 실행 결과는 그대로다. `result.slack`에 `보내지 못함(이유)`만 남기고 다시 보내지 않는다. 이유에 웹훅 주소는 들어가지 않는다.
- 메시지에는 회사와 공고 이름, 공고에서 달라진 점, 예제 사용자 이름만 넣는다. 받는 사람, 메일 제목·본문, 경력 내용은 넣지 않는다.
- 발표가 끝나면 `SLACK_ENABLED`를 지우거나 `false`로 바꾼다.
