# API (화면 ↔ 백엔드)

노션 12/15 'API 5개 정하기'에서 정한 5개를 실제 주소에 맞춰 적었다. 예시 JSON은 모델 없이(임시 초안) 실제 서버를 돌려 받은 응답이며, 긴 글은 `…`으로 줄였다.

## 공통

- 주소: 개발 중에는 `http://localhost:8000`. `http://localhost:8000/docs`에서 직접 눌러 볼 수 있다.
- 게스트 세션: 처음에 `POST /sessions`로 `session_id`를 받고, 이후 모든 요청에 `Authorization: Bearer <session_id>`를 붙인다. 다른 세션의 자료는 404로 보인다. 401이 오면 세션을 새로 만든다.
- 화면 주소 허용: 백엔드 `ALLOWED_ORIGINS`(기본 `http://localhost:3000`).
- 사용자: 예시 데이터의 가상 사용자 `U1`~`U4` (`data/users/`).
- 판단 사유: `result.decision.reason_code`는 화면 `src/features/agent/engine.ts`의 `REASONS` 이름이다. 화면 문구는 이 코드로 고른다.

## 5개 요약

| 노션에서 정한 것 | 실제 주소 | 하는 일 |
| --- | --- | --- |
| `POST /events` → {run_id, decision, reason_code} | `POST /events` | 공고 사건을 보낸다. 바로 `처리 중` 실행을 돌려주고, 판단은 1번 아래 방법으로 읽는다. |
| `GET /runs/{run_id}` → 단계, 결과물, LangSmith 링크 | `GET /runs/{run_id}` | 실행 하나의 상태, 판단, 근거, 결과물 |
| `POST /approvals/{id}/approve`, `.../reject` | `POST /runs/{run_id}/decision` `{approved: true/false, feedback?, mute?}` | 승인하면 보낸 기록에 1건, 거절하면 0건. 승인 요청 ID는 실행 ID와 같다. `feedback`(200자까지)과 `mute`는 거절할 때만 쓰고 시그의 기억으로 남는다. |
| (시그의 기억) | `POST /memories` `{user_id, text}`, `DELETE /memories/{id}?user_id=` | 부탁을 더하고 지운다. 목록은 `GET /state`의 `memories`. 최근 부탁 5개를 다음 결과물에 반영하고, 반영한 부탁은 `result.wishes`, 반영하지 않은 부탁(경력에 없는 내용 등)은 `result.wishes_skipped`에 남는다. |
| `GET /outbox?user_id=` | `GET /outbox?user_id=U1` | 보낸 기록 |
| `POST /demo/reset?user_id=` | `POST /reset` | 이 게스트 세션 전체를 처음 상태로 |

그 밖에 화면이 쓰는 것: `GET /state?user_id=U1`(지원 상태, 보낼 수 있는 사건, 실행, 발송함을 한 번에), `POST /applications`(지원 상태 바꾸기), `GET /runs/{run_id}/stream`(진행 기록 SSE, 6번), `GET /postings/{event_id}`(공고 원문), `POST /postings/real`(Greenhouse·Lever·Ashby 주소의 실제 공고를 읽어 등록. 돌려준 `event_id`를 `POST /events`로 보내면 판단한다. `watch: true`면 바로 판단하고 매일 아침 다시 읽는다. 로그인한 계정만), `DELETE /postings/real?job_id=`(다시 읽기 그만두기), `GET /health`.

아직 없는 것: 실행 단계별 기록과 LangSmith 링크(`trace_url`). 모델과 LangSmith를 연결하는 날 `GET /runs/{run_id}`에 더한다.

## 1. 사건 보내기 `POST /events`

요청

```json
{"user_id": "U1", "event_id": "JOB-003-v1"}
```

응답 `202` (처리는 뒤에서 이어진다)

```json
{
  "id": "c62c261f-e0d6-451e-987e-9bb2ea9f176f",
  "status": "처리 중",
  "result": {},
  "user_id": "U1",
  "job_id": "JOB-003",
  "version": 1,
  "event_id": "JOB-003-v1",
  "application_status": "작성 중",
  "created_at": "2026-12-15T08:00:43.392724+00:00"
}
```

`status`가 `처리 중`이면 1초마다 `GET /runs/{id}`를 다시 읽는다. 오류: 404 없는 사건이거나 다른 사용자의 지원서 저장 사건, 429 체험 횟수(기본 30회) 초과.

관심 공고로 등록하지 않은 공고도 실행이 만들어지고 `application_status`가 `미등록`이 된다. 희망 직무(`data/profiles.json`)와 무관하면 SILENT `NOT_RELEVANT`(규칙 8), 관련 있으면 작성 중인 공고처럼 처리한다. `GET /state`의 `events`도 등록하지 않은 공고 사건까지 모두 보여 준다.

사건 6 일관성 경보는 같은 주소에 지원서 저장 사건을 보낸다: `{"user_id": "U1", "event_id": "U1-JOB-003-resume"}`.
`GET /state`의 `events`에 `event_type: "RESUME_SAVED"`로 보이고, 그 지원서를 낸 사용자(U1)에게만 보인다.
같은 프로젝트를 다른 지원서와 비교해 수치가 다르면 원본 경력 기록 기준 수정안(`draft`, 승인 대기),
같으면 `CONSISTENCY_OK`(완료), 원본에서도 못 찾으면 `CONSISTENCY_SOURCE_MISSING`(완료, `missing`에 다른 값)이다.
승인하면 보낸 기록에 `[일관성 경보] … 지원서 수치 수정안` 1건이 남는다. 실제 지원서 파일은 고치지 않는다.

사건 5 서류 합격은 먼저 `POST /applications`로 상태를 `서류 합격`으로 바꾼 뒤 `{"user_id": "U1", "event_id": "U1-JOB-001-docpass"}`를 보낸다.
`GET /state`의 `events`에 `event_type: "STAGE_CHANGED"`, `to: "서류 합격"`으로 보인다. 면접 일정·형식(`data/interviews.json`)이 있으면
면접 패키지(`draft.kind: "interview_package"`, 기업 요약 + 예상 질문 10개 + 역질문 3개, 승인 대기), 이미 만든 패키지가 있으면
`INTERVIEW_PACKAGE_READY`(완료), 일정이나 형식이 비어 있으면 `INTERVIEW_INFO_MISSING`(완료, `missing`에 빠진 항목)이다.
상태가 아직 `서류 합격`이 아니면 `NO_ACTION_NEEDED`. 승인하면 본인 주소로 `[면접 준비] … 면접 패키지` 1건이 보낸 기록에 남는다.

사건 3 숨은 강점은 `{"user_id": "U1", "event_id": "MARKET-001"}`를 보낸다(모든 사용자에게 보인다). `GET /state`의 `events`에 `event_type: "MARKET_TREND"`로 보인다.
사건의 `window` 공고 5건의 필수 요건에서 3건 이상 나온 경험을 세고, 그 경험이 경력기술서 '주요 업무' 3번째 이후나 밖에 있으면
`MARKET_BURIED`(맨 앞으로 올린 순서 수정안 `draft`, 승인 대기), 이미 1~2번째면 `MARKET_ALREADY_FRONT`, 경력에 없으면 `MARKET_NOT_IN_CAREER`,
3건 이상 나온 경험이 없으면 `MARKET_NO_TREND`, 그 프로젝트에 성과 수치나 역할이 없으면 `MARKET_PROOF_MISSING`(HOLD, `missing`에 빠진 항목)이다.
같은 제안이 승인 대기 중이면 `SIGNAL_DUPLICATE`. 집계와 위치는 `result.market`에 있다. 승인하면 `[숨은 강점] …` 1건이 보낸 기록에 남고, 다음 판단부터 그 프로젝트를 앞쪽으로 본다.

사건 2 재도전은 공고 사건 그대로 `{"user_id": "U1", "event_id": "JOB-005-v1"}`를 보낸다(`event_type: "NEW_POSTING"`). 공고의 회사와 같은 회사에서
불합격·지원 철회한 기록(`data/past_applications.json`)이 있으면 재도전으로 본다. 지난 직무와 같은 유형(`role_key`)이면 `RETRY_SAME_ROLE`(완료),
사유가 비어 있으면 `RETRY_REASON_MISSING`(HOLD, `missing`에 빠진 사유), 그 외에는 근거를 찾아 재도전 전략서(`draft.kind: "retry_strategy"`, 본인에게,
승인 대기)를 만든다(`RETRY_NEW_ROLE`). 판단에 쓴 지난 기록은 `result.retry`에 있다. JOB-005로 U1 ACTION, U2 HOLD, U3 SILENT.

사건 8 면접 전날은 `{"user_id": "U1", "event_id": "U1-JOB-001-eve"}`를 보낸다(면접 하루 전 11시로 시간을 옮긴 사건). `GET /state`의 `events`에 `event_type: "INTERVIEW_EVE"`로 보인다.
지원 상태가 `서류 합격`이고 면접 시간·장소(`data/interviews.json`)가 있으면 1페이지 브리핑(`draft.kind: "interview_briefing"`,
기업 요약 + 예상 질문 5개와 내 경력 근거 + 오늘의 면접 운세, 승인 대기)을 모델 없이 만든다(`INTERVIEW_EVE_BRIEFING`).
이미 만든 브리핑이 있으면 `INTERVIEW_BRIEFING_READY`(완료), 시간이나 장소가 비어 있으면 `INTERVIEW_TIME_PLACE_MISSING`(완료, `missing`에 빠진 항목),
아직 서류 합격 전이면 `NO_ACTION_NEEDED`. 운세는 면접 날의 일진만 쓰고 개인정보는 쓰지 않는다. 승인하면 본인 주소로 `[면접 전날] … 브리핑` 1건이 보낸 기록에 남는다.

사건 4 새 공시는 `{"user_id": "U1", "event_id": "DIS-D-001"}`처럼 보낸다(`DIS-D-001` 관련, `DIS-D-002` 무관, `DIS-D-003` 정정). `GET /state`의 `events`에 `event_type: "DISCLOSURE"`로 보인다.
공시 회사(무신사)의 지원 건(JOB-001)이 진행 중이 아니면 `DISCLOSURE_NOT_APPLIED`(SILENT). 공시 본문 문단과 지원 직무 요건의 BM25 최고 점수가 3 미만이면 `DISCLOSURE_UNRELATED`(SILENT).
정정 공시가 앞 공시의 숫자를 바꾸면 `DISCLOSURE_CONFLICT`(HOLD, `missing`에 바뀐 항목). 관련 있으면 `DISCLOSURE_RELEVANT`로 면접 포인트(`draft.kind: "disclosure_points"`,
공시 핵심 요약 + 지원 직무와의 연결 + 포인트 3개, 승인 대기)를 만든다. 결과물은 이번 공시 문단 출처(`[disclosures/D-001_related#5]`)가 1개 이상 있어야 하고, 판단에 쓴 점수와 문단은 `result.disclosure`에 있다.
같은 공시를 다시 보내면 `SIGNAL_DUPLICATE`.

사건 7 마감 D-3은 `{"user_id": "U1", "event_id": "U1-JOB-001-deadline"}`처럼 보낸다(`U2-JOB-001-deadline` 지원 완료, `U3-JOB-001-deadline` 지원 포기,
`U1-JOB-003-deadline` 상시 채용, `U4-JOB-004-deadline` 11일 남음). 모두 `received_at`이 2026-12-25 09:00(한국)인 '마감 3일 전으로 시간 이동' 사건이고 `event_type: "DEADLINE_CHECK"`다.
'오늘'은 `received_at`의 한국 날짜다. 작성 중이고 D-0~D-3이면 `DEADLINE_SOON`(ACTION)으로 남은 할 일 체크리스트(`draft.kind: "deadline_checklist"`, 제출 서류·승인하지 않은 수정안·제출 방법, 승인 대기)를 모델 없이 만들고 값은 `result.deadline_check`에 있다.
지원 완료·서류 합격은 `DEADLINE_SUBMITTED`, 지원 포기·미등록은 `NO_ACTION_NEEDED`, D-4 이상은 `DEADLINE_NOT_YET`, 마감 지남은 `DEADLINE_PASSED`(모두 SILENT), 마감일이 없으면 `DEADLINE_UNCLEAR`(HOLD, `missing: ["접수 마감일"]`).
같은 마감 사건이 승인 대기·발송됨이면 `SIGNAL_DUPLICATE`. 승인 직전에 지원 상태가 '작성 중'이 아니거나 실제 오늘(한국)이 마감을 넘겼으면 보내지 않고 `무효`가 된다.

## 2. 실행 읽기 `GET /runs/{run_id}`

```json
{
  "id": "c62c261f-e0d6-451e-987e-9bb2ea9f176f",
  "user_id": "U1",
  "job_id": "JOB-003",
  "version": 1,
  "event_id": "JOB-003-v1",
  "application_status": "작성 중",
  "status": "승인 대기",
  "result": {
    "event_type": "NEW_POSTING",
    "decision": {
      "action": "ACTION",
      "rule": 7,
      "reason": "모든 필수 요건에 경력 근거가 있습니다.",
      "reason_code": "NEW_RELEVANT_POSTING"
    },
    "facts": {
      "deadline": {"kind": "rolling", "value": "상시 채용 (채용 완료 시 종료)"},
      "required": ["웹 또는 앱 로그 분석 경험", "A/B 테스트를 직접 설계하고 결과를 해석한 경험", "…"],
      "preferred": ["여러 부서와 지표 기준을 합의한 경험"]
    },
    "evidence": {
      "A/B 테스트를 직접 설계하고 결과를 해석한 경험": [
        {"ref": "U1/P-06#2", "title": "웹 방문 기록 설계", "text": "상품 보기, 장바구니 담기, 결제 시작, …", "score": 7.001}
      ]
    },
    "searches": 1,
    "missing": [],
    "gaps": [],
    "draft": {
      "kind": "resume_revision",
      "made_by": "template",
      "recipient": "recruit@edu.example.com",
      "subject": "[지원] 그로스 분석가",
      "body": "# 요건별로 앞에 둘 경력 …",
      "files": {}
    }
  },
  "created_at": "2026-12-15T08:00:43.392724+00:00"
}
```

| 값 | 뜻 |
| --- | --- |
| `status` | `처리 중` → `완료`(SILENT, HOLD) 또는 `승인 대기`(ACTION) → `발송됨` / `거절` / `무효`(새 버전이나 접수가 끝난 공고가 와서 무효), 오류면 `실패` |
| `result.decision.action` | `ACTION` / `SILENT` / `HOLD` |
| `result.decision.reason_code` | 화면 REASONS 이름: `NEW_RELEVANT_POSTING`, `MATERIAL_CHANGE`, `DUPLICATE_EVENT`, `STALE_VERSION`, `NO_ACTION_NEEDED`, `NOT_RELEVANT`(규칙 8, 희망 직무와 무관), `POSTING_CLOSED`(규칙 9, 접수가 끝난 공고), `USER_MUTED`(규칙 10, 사용자가 그만 알려 달라고 한 공고), `MISSING_REQUIRED_INFO`, `INSUFFICIENT_EVIDENCE`, `NO_CAREER`(규칙 6, 실제 공고를 맡긴 계정에 저장된 경력이 없음). 사건 6은 화면 SIGNAL_REASONS 이름: `CONSISTENCY_CONFLICT`, `CONSISTENCY_OK`, `CONSISTENCY_SOURCE_MISSING` |
| `result.event_type` | `NEW_POSTING`(공고), `MARKET_TREND`(사건 3 숨은 강점), `STAGE_CHANGED`(사건 5 서류 합격), `INTERVIEW_EVE`(사건 8 면접 전날), `RESUME_SAVED`(사건 6 일관성 경보), `DISCLOSURE`(사건 4 새 공시), `DEADLINE_CHECK`(사건 7 마감 D-3) |
| `result.missing` | HOLD일 때 부족한 것 (예: `["마감 안내"]`) |
| `result.matching` | 적합도와 앞에 둘 프로젝트(검색 단계까지 간 실행만, 아니면 `null`). 모델 없이 계산해서 배포 서버에서도 나온다. `fit.score`(0~100, 필수 요건을 우대의 두 배로 침), `fit.required`·`fit.preferred`(`[근거 있는 수, 전체]`), `requirements`(요건마다 `requirement`, `kind`(`필수`/`우대`), `refs`(근거 출처, 없으면 빈 목록)), `top_projects`(최대 5개, 앞에 둘 순서: `project`(예 `U1/P-03`), `title`, `requirements`(이 프로젝트가 뒷받침하는 요건), `refs`, `points`, `score`) |
| `result.draft.kind` | `resume_revision`(경력기술서 수정안) / `interview_questions`(지원 완료 뒤 면접 준비) |
| `result.draft.made_by` | `template`(모델 없음, 임시 초안) / `agent`(Deep Agents) |
| `result.usage` | 모델을 쓴 실행의 비용 장부. 임시 초안이면 `null`. `roles`(역할별 모델), `by_model`(모델별 input·output·total 토큰), `total_tokens`, `token_limit`, `cost_usd`(추정, 가격을 모르면 `null`), `escalated`(상위 모델로 다시 실행한 이유, 없으면 `null`). 실패한 실행에도 남는다 |
| `ref` | 근거 문단 위치. `U1/P-06#2` = U1의 P-06 두 번째 문단 |

## 3. 승인·거절 `POST /runs/{run_id}/decision`

요청

```json
{"approved": true}
```

응답: 바뀐 실행. 승인이면 `"status": "발송됨"`, 거절이면 `"거절"`.

승인 내용 지문(payload_hash): 승인할 때 화면에 보인 결과물(받는 사람·제목·본문)의 sha256을 저장하고, 발송 직전(recheck)에 보낼 결과물의 지문과 다시 비교한다. 다르면 보내지 않고 `"status": "실패"`, `result.outcome_reason`에 "승인한 내용과 보낼 내용이 달라 보내지 않았습니다."를 남긴다(발송 0건). 같은 승인을 두 번 눌러도 발송함에는 1건만 남는다(S06). 오류: 404 없는 승인 요청, 409 같은 공고의 새 버전을 확인하는 중.

슬랙 소식 알림은 사건을 보낼 때(`POST /events`) 정해진다. 헤더 `X-Demo-Key`가 서버의 `DEMO_KEY`와 같고 `SLACK_ENABLED=true`이면, 준비가 끝났을 때(ACTION) 새 공고·공고 조건 변경·재도전·마감 임박·서류 합격·면접 전날 여섯 가지만 1건씩 보내고 `result.slack`에 `"보냄"` 또는 `"보내지 못함(이유)"`를 남긴다. 같은 헤더로 공고에 맞춘 지원서 수정안을 승인하면 '지원서가 완성됐어요'(조건 변경이면 '새 조건에 맞게 고쳤어요') 1건을 보내고 `result.slack_approved`에 남긴다. 조건 변경은 이전 버전과 요건이나 마감이 달라졌을 때만이고(앞 버전을 처리한 적이 없어도 등록한 공고면 바로 앞 버전 원문과 비교), 달라진 점은 `result.changes`에 있다. 다른 사건, SILENT·HOLD, 나머지 승인·거절은 알리지 않는다(DEPLOY.md '슬랙 시연 알림').

매일 아침 스스로 가는 알림(`app/daily.py`). 받는 곳은 서버가 정한다: 내 슬랙을 연결한 계정이면 시연 키가 있어도 언제나 자기 슬랙으로만, 아니면 헤더 `X-Demo-Key`가 맞을 때 팀 채널로. 둘 다 아니면 403이다(`/alerts/run` 제외).

- `POST /alerts/watch` `{"id", "watch", "check", "agree"}`: 지켜볼 마감일, 면접일, 희망 직무, 지난 지원 사유를 저장한다. `check: true`면 시간과 상관없이 바로 확인한다. 내 슬랙이면 본인이 켤 때 `agree: true`를 보내고, 켠 적이 없는 계정이면 저장하지 않고 `{"ok": false}`를 준다.
- `DELETE /alerts/watch/{id}`: 저장한 정보를 지운다(자동 알림 끄기). 내 슬랙이면 모든 브라우저가 맡긴 것을 지운다.
- `GET /alerts?id=`: 슬랙으로 보낸 알림을 새것부터 40건. 내 슬랙이면 그 계정에 보낸 것 전부다: 맡긴 공고가 바뀐 소식(`change`), 메일로 온 관심 공고(`mail`), 메일에서 고른 공고(`pick`), 지원 결과·면접 메일(`apply`), 예약한 알림(`reminder`)까지. 열어 볼 곳이 있으면 `detail.url`에 있고 `/`로 시작하면 사이트 안 주소다. 재도전이면 `detail.strategy`에 전략이 있다.
- `POST /alerts/now` `{"id", "name", "kind": "passed" | "ready", "company", "ref"}`: 서류 합격, 지원 준비 끝을 바로 알린다. 같은 `ref`는 한 번만.
- `POST /alerts/run`: 오늘 소식을 확인해 보내고 건수를 돌려준다. 한국 시간 8시 전에는 하지 않는다.

알림이 안 갈 때는 `GET /slack/check`(헤더 `X-Demo-Key`)로 이유를 본다. `{"key": 키가 맞는지, "slack": "ready" | "off" | "address" | null}`을 돌려주고, 키나 주소는 돌려주지 않는다. 슬랙에는 아무것도 보내지 않는다.

## 4. 보낸 기록 `GET /outbox?user_id=U1`

```json
[
  {
    "run_id": "c62c261f-e0d6-451e-987e-9bb2ea9f176f",
    "user_id": "U1",
    "recipient": "recruit@edu.example.com",
    "subject": "[지원] 그로스 분석가",
    "body": "# 요건별로 앞에 둘 경력 …",
    "created_at": "2026-12-15T08:00:43.472243+00:00"
  }
]
```

실제로 메일을 보내지 않는다. 받는 주소는 모두 `example.com`이다.

## 5. 처음부터 다시 `POST /reset`

요청 본문 없음. 응답 `{"ok": true}`. 이 게스트 세션의 지원 상태, 실행, 발송함을 처음 상태로 돌린다. 다른 게스트에는 영향이 없다.

## 6. 진행 기록 `GET /runs/{run_id}/stream` (SSE)

실행 중 일어난 일을 순번(seq)과 함께 흘려 보낸다. 화면은 `EventSource`로 받는다. 다른 게스트의 실행은 404.

```
id: 6
event: evidence
data: {"requirements": 4, "found": 4, "count": 9, "refs": ["U1/resume#4", "U1/P-01#2", …], "missing": 0, "seq": 6, "at": "2026-12-18T01:30:29+00:00"}
```

| event | data | 뜻 |
| --- | --- | --- |
| `started` | `event_id`, `event_type` | 실행 시작 |
| `step` | `node`, `label` | 그래프 단계 하나가 끝남(compare, extract, search, write …) |
| `evidence` | `requirements`, `found`, `count`, `refs`(최대 5), `missing` | 근거 찾음 |
| `plan` | `todos` | Deep Agents 조정자가 계획을 세움(write_todos) |
| `teammate` | `name`, `task` | 팀원에게 맡김(task) |
| `decision` | `action`, `reason_code` | 판단 |
| `approval_waiting` | `status` | 승인 대기. 여기서 스트림이 닫힌다 |
| `decided` | `approved` | 사용자가 승인·거절 |
| `finished` | `status`, `reason` | 끝(완료·발송됨·거절·무효·실패) |
| `end` | `status`, `seq` | 더 올 것이 없어 스트림을 닫음(기록이 아님, id 없음) |

- 이어 받기: `?after=마지막 seq` 또는 `Last-Event-ID` 헤더. `EventSource`는 끊기면 `Last-Event-ID`를 붙여 알아서 다시 연결한다.
- 승인 대기나 끝에 닿으면 `end`를 보내고 닫는다. 승인한 뒤에는 `?after=`로 다시 열면 `decided`부터 이어진다.
- 한 연결은 최대 50초(화면 중계 한도 60초). 그 뒤 닫히면 다시 연결한다.
- 기록에는 이름·개수·출처 이름만 넣는다. 결과물 본문이나 경력 문장은 넣지 않는다.
- 화면 중계(`/api/backend/runs/{id}/stream`)는 받는 대로 흘려보낸다.

## 6-2. 기업 분석 (금융감독원 DART)

`OPENDART_API_KEY`가 있어야 켜진다. 없으면 503이고 화면은 저장해 둔 자료(`src/data/dart`)를 보여 준다. `{company}`는 화면의 12개 회사 이름표(`samsung`)나 DART 고유번호 8자리(`00126186`)다. 고유번호 명단에 없으면 404, 하루에 새로 부를 수 있는 회사 수를 넘으면 429. 결과는 6시간 다시 쓴다. AI가 읽는 것만 세션이 필요하다.

| 주소 | 하는 일 |
| --- | --- |
| `GET /dart/{company}` | 기업개황, 직원 현황, 최근 공시 목록 `{"fetchedAt", "profile", "employees", "disclosures"}` |
| `GET /dart/search?q=` | DART에 등록된 모든 회사를 이름이나 종목코드로 찾기. 두 글자부터, 12개까지, 상장사 먼저. `삼성SDS`처럼 영문 약자로 적어도 찾는다 |
| `GET /dart/{company}/finance` | `{"연결": {"years", "quarters", "sources"}, "별도": {...}}`. 단위 억원. DART에 없는 값은 null |
| `POST /ai/company` `{"company"}` | 갖춰 두지 않은 회사(고유번호만)의 최근 사업보고서나 감사보고서를 AI가 읽고 정리: 소개, 강점과 약점, 전략, 사업부 매출. 같은 보고서는 한 번만 읽어 DB(`company_readings`)에 두고 모두에게 같은 결과를 준다. 읽을 보고서가 없으면 404 |
| `POST /ai/filing` `{"company", "name", "no"}` | 공시 하나의 원문을 AI가 읽고 정리 `{"ai", "summary", "points", "job", "interview"}`. 원문에 없는 근거와 숫자는 서버가 버린다 |

## 7. 로그인 계정 (Supabase Auth)

`SUPABASE_URL`과 `SUPABASE_PUBLISHABLE_KEY`가 둘 다 있어야 켜진다(`GET /health`의 `login`). 꺼져 있어도 게스트·예제 체험은 그대로다.

| 주소 | 하는 일 |
| --- | --- |
| `POST /sessions/account` `{"access_token"}` | Supabase 토큰을 `/auth/v1/user`로 확인하고 계정을 여는 새 열쇠를 준다 `{"session_id", "expires_at", "user_id", "email", "trace_consent"}`. `session_id`를 `Authorization: Bearer`로 쓴다. 꺼져 있으면 503, 토큰이 틀리면 401, Supabase에 잠시 닿지 못하면 502 |
| `DELETE /sessions/account` | 로그아웃. 들고 온 열쇠를 바로 없앤다 `{"ok": true}`. 이미 끝난 열쇠여도 같다. 다른 기기의 로그인과 자료는 그대로다 |
| `DELETE /account` | 계정 전체 삭제. 되돌릴 수 없다. 이 계정의 모든 줄·체크포인트·로그인과 구글 연결, Supabase 로그인 계정, LangSmith 기록을 지운다 `{"ok": true, "left": []}`. `left`는 지우지 못한 것: `login`(Supabase 로그인 계정. DB가 그 Supabase의 Postgres가 아니면 못 지운다), `traces`(LangSmith 기록). 게스트는 403. 우리 DB에서 실패하면 500이고 로그인이 남아 다시 부를 수 있다 |
| `GET /account` | `{"user_id", "trace_consent"}` |
| `POST /account/consent` `{"trace": true}` | LangSmith 기록 동의. false면 입력·출력은 가리고 단계·시간·토큰만 남긴다 |
| `GET /careers` | 내 경력 문서 `[{"doc_id", "title", "body"}]` |
| `PUT /careers/{doc_id}` `{"title", "body"}` | 저장(있으면 바꿈). doc_id는 영문·숫자·`_ . -` 80자, 본문 20,000자, 문서 30개까지 |
| `DELETE /careers/{doc_id}` | 삭제 |
| `POST /applications/add` `{"job_id", "status"}` | 관심 공고 등록(예제 공고만). 이미 있으면 `added: false` |
| `GET /my/career?rev=` | 계정에 저장한 내 경험 `{"ready", "on", "off", "rev", "saved_at", "data"}`. 화면이 가진 판(`rev`)과 같으면 `data`는 null. 저장한 적이 없으면 `on`이 false, 본인이 저장하지 않기로 했으면 `off`가 true(화면이 다시 켜지 않는다). 서버에 암호화 열쇠가 없으면 `ready`가 false. 합치는 일은 화면이 한다(`src/features/backend/career-box.ts`) |
| `PUT /my/career` `{"rev", "data"}` | 저장. `?first=true`는 화면이 저장한다고 알린 뒤 처음 저장할 때(`off`도 풀린다), 없으면 이미 저장하는 사람이 바꿀 때. 답은 `{"rev", "saved_at"}`. 그사이 다른 기기가 저장했으면 409(새로 받아 합친 뒤 다시), 켜지 않았으면 404, 4MB를 넘으면 413. 생년월일·성별·연봉·전화번호 칸은 보내도 버리고, 나머지는 암호화해 둔다 |
| `DELETE /my/career` | 끄기. 저장한 것을 바로 지우고, 저장하지 않기로 했다고 적어 둔다. 저장한 적이 없어도 부를 수 있다 |
| `GET /mails` | 채용 사이트 알림 메일에서 고른 소식 `{"ready", "on", "sites", "checked_at", "error", "boxes", "items", "mails", "read", "email", "checking", "pick"}`. 읽어 둔 것을 바로 돌려주고, 마지막 확인이 10분보다 오래됐으면 새 메일을 뒤에서 읽는다(`checking`이 true인 동안 화면이 다시 묻는다). `boxes`는 메일함마다의 상태 `{"gmail", "naver"}`이고 하나는 `{"ready", "on", "email", "error"}`다: `ready`는 서버가 켤 수 있는지(Gmail은 `GOOGLE_MAIL_READ=1`과 구글 키, 네이버는 `GOOGLE_CLIENT_SECRET`), `on`은 이 계정이 이었는지, `error`는 다시 이어야 하는 이유. 바깥의 `ready`와 `on`은 둘 가운데 하나라도 그런지. `items`는 최근 2주: `kind`(`바뀜`/`마감 임박`/`새 공고`), `company`, `title`, `change`(메일에 없으면 빈 글자), `link`(공고 주소, 없으면 null), `found`(회사 채용 목록에서 찾은 같은 공고 `{"url", "title"}`, 없으면 null), `source`, `received_at`, `mail`(그 메일을 여는 주소. 네이버는 메일함). `mails`는 공고가 든 메일마다 `{"source", "received_at", "mail", "postings"}`이고, `postings`에는 추천까지 모두 있다: `company`, `title`, `place`, `career`, `deadline`, `day`(마감 날짜, 없으면 null), `link`, `found`. `read`는 최근 2주에 읽은 채용 사이트 메일 수, `email`은 읽는 주소(둘이면 쉼표로 잇는다). `mails`, `read`, `email`, `checking`은 켠 계정에만 있다 |
| (`apply`) | 지원한 회사가 보낸 메일 `{"ready", "on", "items"}`. 최근 2주에 온 것 가운데 지난 면접과 기한은 빼고, 먼저 챙길 것부터다. 하나는 `{"id", "kind", "company", "role", "when", "when_day", "place", "bring", "due", "due_day", "note", "received_at", "slack", "mail"}`. `kind`는 `결과`/`면접`/`답장 필요`/`제출 필요`/`입사 안내`/`제안`, `when_day`와 `due_day`는 날짜를 알 수 있을 때만(없으면 null). 결과가 합격인지는 어디에도 없다 |
| (`pick`) | 메일마다 내 경력과 비교해 고른 결과 `{"ready", "on", "saved_at", "working", "slack", "picks", "quiet", "empty"}`. `on`은 동의하고 켰는지, `working`은 뒤에서 비교하는 중인지(화면이 다시 묻는다), `slack`은 내 슬랙을 연결했는지, `empty`는 공고가 없던 메일 수. `picks`(고름)와 `quiet`(조용히)의 한 줄은 `GET /mails/picks/{id}`와 같다 |
| `PUT /mails/profile` `{"roles", "years", "places", "styles", "skills", "experiences": [{"title", "text"}]}` | 비교에 쓸 경력 요약을 맡긴다. `?first=true`는 동의하고 켤 때(최근 7일 메일부터 비교), 없으면 이미 켠 사람이 내용만 바꿀 때. 답은 `GET /mails`와 같다. 메일 읽기가 꺼져 있거나 켜지 않고 바꾸려 하면 409, 희망 직무와 경험이 모두 비면 422 |
| `DELETE /mails/profile` | 고르기 끄기. 맡긴 요약과 고른 결과를 바로 지운다 `{"ok": true}` |
| `PUT /mails/apply` | 지원한 회사가 보낸 메일도 읽기(동의하고 켤 때). 답은 `GET /mails`와 같고, 메일은 뒤에서 읽는다(`checking`). 이어 둔 메일함이 없으면 409 |
| `DELETE /mails/apply` | 끄기. 찾아 둔 것을 바로 지운다 `{"ok": true}` |
| `GET /mails/picks/{id}` | 메일 한 통의 결과 `{"id", "source", "received_at", "total", "decision", "slack", "best", "reasons", "checks", "others", "why", "mail"}`. `decision`은 `고름`/`조용히`/`실패`, `slack`은 null/`보내는 중`/`보냄`/`보내지 못함(…)`. 내 것이 아니거나 60일이 지났으면 404 |
| `POST /mails/picks/{id}/slack` | 고른 공고를 내 슬랙으로 보낸다 `{"slack"}`. 이미 보냈거나 보내는 중이면 다시 보내지 않는다. 슬랙이 없으면 409 |
| `PUT /slack/link` `{"url"}` | 내 슬랙 웹훅 주소를 넣는다. 확인 메시지를 보내 보고 슬랙이 받아 준 주소만 잠가서 저장한다. 답에 주소는 없다. 틀리면 422 |
| `POST /slack/test` | 내 슬랙으로 시험 알림 하나. 메일에서 고른 공고가 오는 모양 그대로, 지어낸 공고로 보낸다 `{"ok": true}`. 연결이 없으면 409, 하루 10번을 넘기면 429, 슬랙이 받지 않으면 502 |
| `DELETE /slack/link` | 저장한 주소와 알림에 맡긴 정보, 보낸 기록을 지운다 `{"ok": true}` |
| `GET /notion/link` | 내 노션 연결 상태 `{"ready", "on", "name"}`. 토큰은 돌려주지 않는다 |
| `PUT /notion/link` `{"token"}` | 사용자가 만든 노션 연결의 토큰을 넣는다. 노션이 받아 준 토큰만 잠가서 저장한다. 틀리면 422 |
| `DELETE /notion/link` | 저장한 토큰을 지운다 `{"ok": true}` |
| `POST /notion/read` `{"url"}` | 허락받은 노션 페이지와 바로 아래 페이지, 데이터베이스의 글을 읽는다(25쪽, 50,000자까지). 읽은 글은 저장하지 않는다. 못 읽으면 200으로 `{"ok": false, "code", "reason"}` |
| `GET /notion/pages` | 새 페이지를 넣을 수 있는, 허락한 페이지 목록 `{"ok", "pages": [{"id", "title"}]}`. 못 가져오면 200으로 `{"ok": false, "code", "reason"}` |
| `POST /notion/write` `{"parent", "title", "lines": [{"tag", "text"}]}` | 고른 페이지 아래에 새 페이지로 넣는다. 있던 글은 고치지 않는다. 노션 연결의 Insert content가 꺼져 있으면 `code`가 `write`. `more`가 true면 앞부분만 들어간 것 |
| `POST /mails/check` | 지금 확인하고 `GET /mails`와 같은 모양으로 돌려준다. 켜지 않았으면 409, 1분 안에 다시 부르거나 오늘 AI 횟수를 다 썼으면 429 |
| `DELETE /mails` | Gmail 읽기만 끄고 Gmail에서 찾은 소식을 지운다 `{"ok": true, "on"}`. `on`은 아직 읽는 메일함이 있는지. 없으면 경력 요약도 지운다. 메일 보내기와 캘린더는 그대로다. `DELETE /google`의 답도 같다 |
| `PUT /mails/naver` `{"name", "password"}` | 네이버 아이디와 애플리케이션 비밀번호로 네이버 메일을 잇는다. 네이버가 받아 준 비밀번호만 잠가서 저장하고 돌려주지 않는다. 답은 `GET /mails`와 같고, 메일은 뒤에서 읽는다(`checking`). 틀리거나 네이버에 닿지 못하면 422, 하루 10번을 넘기면 429 |
| `DELETE /mails/naver` | 저장한 비밀번호와 네이버에서 찾은 소식을 지운다 `{"ok": true, "on"}` |

열쇠는 `LOGIN_TTL_HOURS`(기본 24시간) 뒤에 끝나고 401이 온다. 화면은 Supabase 로그인이 살아 있으면 새 열쇠를 받아 이어 가고, 아니면 로그아웃 상태로 돌린다(`src/features/backend/client.ts` `renewLogin`). DB(`logins`)에는 열쇠의 지문만 있다. 계정의 자료를 묶는 번호(`sessions.id`)는 열쇠가 아니라서 그것으로는 열리지 않는다.

쓸 수 있는 `user_id`: 게스트 세션은 예제 사용자(U1~U4)만, 계정 세션은 자기 계정 id만(`/state`, `/outbox`, `/events`, `/applications`). 다르면 403. 위의 계정 주소는 게스트가 부르면 403.
메일 읽기는 `POST /google/start`에 `"mail": true`를 넣어 켠다(게스트 403, 서버에서 꺼져 있으면 503). `GET /connections`의 구글 상태에 `mail_ready`와 `mail`이, `my_slack`에 내 슬랙 상태(`ready`, `on`, `error`)와 저절로 오는 알림을 켰는지(`alerts`)가 있다. 자세한 것은 `docs/MAIL_READING.md`.
계정 세션의 `/reset`은 실행 기록만 지우고 지원 건과 경력, 시그의 기억은 남긴다.
