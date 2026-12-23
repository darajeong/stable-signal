# 개인 기여 기록 — 정다라 (1쪽)

> Stable Signal · 2026 LangChain Personal Agent Hackathon · 팀원 다라, 안형준
> 아래 PR 번호는 https://github.com/darajeong/stable-signal 의 것입니다. 모두 머지됐습니다. 숫자는 2026-12-23 main(`9faf032`) 기준입니다.

## 맡은 영역

**화면(Next.js), 로그인, 화면과 백엔드 연결, 사건 2·4·7, 공고·공시 데이터, 알림과 외부 연결.** 판단 그래프, 경력 근거 검색(RAG), 평가, 배포는 형준이 맡았고, 둘이 같은 저장소에서 PR로 주고받았습니다(다라 PR 89건 머지).

## 한 일

| 영역 | 한 일 | PR |
| --- | --- | --- |
| 화면 | 홈·공고 검색·기업 분석·지원서·면접·지원 현황·시그 레이더 등 화면 40개. 화면 쪽 `src` 커밋 193건 중 161건 | #92 #96 #131 #138 #141 #164 |
| 화면 ↔ 백엔드 | `/api/backend` 중계, 잠든 서버 깨우기와 자동 재시도, 실시간 진행(SSE), 실제로 발송됐을 때만 '승인했어요' | #20 #22 #44 #69 |
| 사건 확장 | 사건 2 재도전 전략서, 4 새 공시 면접 포인트, 7 마감 D-3 체크리스트. 각각 ACTION·SILENT·HOLD 세 갈래 | #55 #61 #65 |
| 공고·공시 데이터 | 예제 데이터, 문단 나누기, 표현만 바뀐 요건은 같다고 보는 규칙 4(A08), 공고 버전 비교 도구 | #11 #15 #19 #35 |
| 실제 자료 | 기업 분석 12개 회사를 금융감독원 DART 자료로, 실제 공고 탭(Greenhouse·Lever·Ashby 공개 API) | #29 #135 #148 #150 |
| Deep Agents 보이기 | 팀장이 `write_todos`로 계획을 남기게 하고 계획·위임을 화면에 표시, 한 번 호출과 비교 | #40 #41 #42 #45 |
| 사이트 AI | 'AI'라고 적힌 화면 8곳을 실제 모델로 연결. 경력기술서 제안은 근거나 숫자가 자료에 없으면 서버가 버림 | #97 |
| 알림 | 매일 아침 스스로 확인하는 슬랙 소식, 시그에게 말로 알림 예약, Gmail·구글 캘린더 연결 | #101 #102 #107 #140 #151 #154 |
| 로그인 · 개인정보 | Supabase 계정 세션, 계정별 경력, 남의 사용자 id 막기, LangSmith 기록 동의, 개인정보 처리방침 | #68 #72 |
| 출처 · 평가 | 서버가 만드는 출처 절과 Markdown 다운로드, 검색 비교 Hit@3 8가지 | #63 #70 |

## 가장 크게 기여한 것: "에이전트가 한 일을 사용자가 보고 승인하게"

- **문제:** 백엔드는 ACTION·SILENT·HOLD를 판단하지만, 사용자는 왜 그렇게 판단했는지, 승인하면 무엇이 나가는지 볼 수 없었습니다.
- **방법:** 판단 하나를 끝까지 따라가는 화면을 만들었습니다. 공고 변화 → 근거와 결과물 → **승인 대기** → 보낸 기록. 팀장의 계획과 위임, 실시간 진행도 같은 곳에서 봅니다.
- **결과:** 12/23 배포 사이트에서 게스트로 직접 확인했습니다.

| 해 본 것 | 결과 |
| --- | --- |
| 승인 요청을 거절한 뒤 다시 승인 시도 | '거절' 유지, 보낸 기록 **0건** |
| 같은 요청을 두 번 승인 | 보낸 기록 **1건** |
| 다른 브라우저에서 그 기록 열기 | 404, 보이지 않음 |

## 목업에서 가져온 것 vs 새로 만든 것

| 구분 | 내용 |
| --- | --- |
| **목업에서 가져온 것** (12/14 첫 커밋 `6f6cce1`) | 가짜 데이터로 움직이는 화면 41개와 브라우저 안에서만 도는 판단 엔진. 시작 틀은 Create Next App이고 Radix UI, Recharts, Tiptap 같은 공개 라이브러리를 썼습니다. |
| **새로 만든 것** (#6 ~ #164) | 위 표의 모든 일입니다. 목업 화면을 실제 백엔드, 모델, DART, 공개 채용 API, 구글·슬랙에 연결하고 화면을 다시 만들었습니다. 그래프와 RAG는 형준이 만들었고, 다라는 사건 2·4·7 단계와 공고 조각, 출처 절을 더했습니다. |
| **아직 예시인 것** | 예시 공고, 시연에 쓰는 재무·공시, 데모 사용자 4명의 경력. |

## 돌린 테스트 (12/23 main 기준)

| 명령 | 결과 |
| --- | --- |
| `npm test` (화면) | 489 통과. 테스트 파일 74개 중 64개를 만듦 |
| `python -m pytest` (backend) | 563 통과, 3 건너뜀(Postgres 전용). 테스트 파일 46개 중 17개를 만듦 |
| `python -m evals.scenarios` | 필수 시나리오 S01~S07 **7/7** |
| `python -m evals.hit_at_3` (12/18) | 질문 27개: 키워드 7 → 필터 15 → 하이브리드 + 필터 + 제목 **19** |
| `python -m evals.compare_single` (12/17) | S01 한 번: Deep Agent 129,247토큰·86초, 한 번 호출 3,791토큰·12초. 둘 다 출처 검사 통과 |

## 커밋 링크

- 다라의 PR 전체: https://github.com/darajeong/stable-signal/pulls?q=is%3Apr+author%3Adarajeong
- 대표 PR:
  - 화면 ↔ 백엔드: [#20](https://github.com/darajeong/stable-signal/pull/20) · [#69](https://github.com/darajeong/stable-signal/pull/69)
  - 사건 확장: [#55](https://github.com/darajeong/stable-signal/pull/55) · [#61](https://github.com/darajeong/stable-signal/pull/61) · [#65](https://github.com/darajeong/stable-signal/pull/65)
  - 로그인: [#68](https://github.com/darajeong/stable-signal/pull/68)
  - 실제 자료와 AI: [#97](https://github.com/darajeong/stable-signal/pull/97) · [#135](https://github.com/darajeong/stable-signal/pull/135) · [#148](https://github.com/darajeong/stable-signal/pull/148)
  - 알림: [#102](https://github.com/darajeong/stable-signal/pull/102) · [#107](https://github.com/darajeong/stable-signal/pull/107)

## 배운 것

1. **화면은 일어난 일만 말해야 합니다.** 처음에는 처리 중이어도 '승인했어요'가 떴습니다. 서버가 실제로 보냈다고 답할 때만 띄우도록 고쳤습니다(#44).
2. **검색은 방식보다 거르기가 먼저였습니다.** 키워드 검색 그대로 자료 종류만 걸러도 정답이 7 → 15개로 늘고, 다른 자료가 섞인 질문은 26 → 0개가 됐습니다(#63).
3. **에이전트는 필요한 곳에만 씁니다.** S01 한 번에 한 번 호출보다 토큰을 34배 썼습니다. 중복이나 빠진 정보는 코드가 끝내고, 글쓰기처럼 필요한 때만 Deep Agents를 부르는 구조가 맞았습니다(#42).
