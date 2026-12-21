# 개인 기여 기록 — 정다라 (1쪽)

> Stable Signal · 2026 LangChain Personal Agent Hackathon · 팀원 다라, 안형준
> 아래 PR 번호는 https://github.com/darajeong/stable-signal 의 것입니다. 모두 머지됐습니다. 12/20~21 화면 개편은 `dara/landing-hero` 브랜치에서 작업해 #86으로 main에 합쳤습니다.

## 맡은 영역

**화면(Next.js) 전체, 로그인, 화면과 백엔드 연결, 사건 2·4·7, 공고·공시 데이터, 발표 자료.** 판단 그래프 백엔드·경력 근거 검색(RAG)·평가·배포는 형준이 맡았고, 둘이 같은 저장소에서 PR로 주고받았습니다(다라 PR 31건 머지, 12/21 기준).

## 한 일

| 영역 | 한 일 | PR |
| --- | --- | --- |
| 화면 전체 | 시제품부터 대시보드·직무 탐색·기업 분석·지원서 작성·면접 준비·지원 관리·알림·승인까지 화면 38개. 화면 쪽 `src` 커밋 96건(main 기준) | 초기 커밋 `6f6cce1`, #86 |
| 화면 ↔ 백엔드 | `/api/backend` 중계, `/demo` 실제 백엔드 카드, 잠든 서버 깨우기·자동 재시도, 실시간 진행 탭(SSE), 승인했을 때만 '보냈어요' | #20 #22 #44 #69 |
| 사건 확장 | 사건 2 재도전 전략서, 사건 4 새 공시 → 면접 포인트, 사건 7 마감 D-3(발송 직전 재확인). 각각 ACTION·SILENT·HOLD 세 갈래 | #55 #61 #65 |
| 공고·공시 데이터 | 예제 데이터, 공고·공시 조각 나누기(public_chunks), 표현만 바뀐 요건을 같다고 판단(A08), 공고 URL 불러오기(Greenhouse·Lever), 공고 검색·버전 비교 | #11 #13 #15 #19 #29 #35 |
| Deep Agents 보이기 | 팀장이 `write_todos`로 계획을 남기게 하고, 처리 기록 화면에 계획·위임 표시, Deep Agent vs 한 번 호출 비교표 | #40 #41 #42 #74 |
| 로그인 · 개인정보 | Supabase 계정 세션, 계정별 경력, 남의 사용자 id 막기, LangSmith 동의, 개인정보 처리방침 | #68 #72 |
| 내 실제 자료 (R1) | 내 노션 경력기술서·면접 기록을 **내 컴퓨터에서만** 쓰는 화면, 적용/적용 안 함 | #31 #32 |
| 출처 · 내보내기 | 서버가 만드는 출처 절, Markdown 다운로드 | #70 |
| 검색 비교 · 평가 | 검색 함수 모양(search_evidence), Hit@3 8가지 비교(키워드·벡터·하이브리드 × 필터·제목), 평가 시트 5줄 | #6 #8 #63 |
| 준비 · 문서 | LangSmith 연결 확인, 사건 1 흐름 확인 스크립트, 발표용 실행 기록 2건, pgvector 설계 메모 | #9 #10 #17 #45 #66 |

## 가장 크게 기여한 것: "에이전트가 한 일을 사용자가 보고 승인하게"

- **문제:** 백엔드는 ACTION·SILENT·HOLD를 판단하지만, 사용자는 왜 그렇게 판단했는지, 무엇이 나가려는지 볼 수 없었습니다.
- **방법:** 판단 하나를 끝까지 따라가는 화면을 만들었습니다. 공고 변화 → AI가 준비한 작업(근거·결과물) → **승인 대기** → 승인했을 때만 발송 → 보낸 기록·처리 과정(계획·위임·실시간 진행).
- **결과:**
  - 승인 전에는 아무것도 밖으로 나가지 않습니다. 실제로 발송된 경우에만 '승인했어요'를 띄웁니다(#44).
  - 처리 기록 화면에서 팀장의 계획(`write_todos`)과 작업자 위임을 볼 수 있습니다(#40 #41).
  - 공고 하나로 분석 → 나와의 적합도 → 지원서 → 모의 면접 → 지원 관리까지 이어집니다(12/20 개편).

## 가져온 것 vs 새로 만든 것

| 구분 | 내용 |
| --- | --- |
| **가져온 것** | Create Next App 기본 틀(12/14). 화면 부품은 Tailwind와 recharts 같은 공개 라이브러리를 썼습니다. [확인 필요: 해커톤 전에 만들어 둔 화면이나 디자인이 있으면 여기에 적기] |
| **새로 만든 것** | 위 표의 모든 일입니다: 화면 38개, 백엔드 연결, 사건 2·4·7, 공고·공시 데이터, 로그인, R1 로컬 화면, 12/20~21 메뉴·랜딩 개편. 백엔드 그래프와 RAG는 형준이 만들었고, 다라는 화면이 부르는 데 필요한 부분(사건 2·4·7 단계, 공고 조각, 출처 절)만 더했습니다. |

## 돌린 테스트 (12/21 기준)

| 명령 | 결과 |
| --- | --- |
| `npx vitest run` (화면) | 27개 파일, 183개 통과 |
| `npx tsc --noEmit` | 타입 오류 0 |
| 발표용 실행 기록 | Deep Agent ACTION 1건, 코드 HOLD 1건 (#45) |

## 커밋 링크

- 다라의 PR 전체: https://github.com/darajeong/stable-signal/pulls?q=is%3Apr+author%3Adarajeong
- 대표 PR:
  - 화면 ↔ 백엔드: [#20](https://github.com/darajeong/stable-signal/pull/20) · [#69](https://github.com/darajeong/stable-signal/pull/69)
  - 사건 확장: [#55](https://github.com/darajeong/stable-signal/pull/55) · [#61](https://github.com/darajeong/stable-signal/pull/61) · [#65](https://github.com/darajeong/stable-signal/pull/65)
  - Deep Agents 보이기: [#40](https://github.com/darajeong/stable-signal/pull/40) · [#41](https://github.com/darajeong/stable-signal/pull/41)
  - 로그인: [#68](https://github.com/darajeong/stable-signal/pull/68)
  - 화면 개편: [#86](https://github.com/darajeong/stable-signal/pull/86)

## 배운 것

1. [확인 필요: 다라가 직접 적기. 예) 에이전트는 '무엇을 했는지 보여 주는 화면'이 있어야 믿고 맡길 수 있다]
2. [확인 필요: 예) 실제 회사 이름은 공고·공시에만 쓰고, 경력은 가상 인물로. 내 실제 경력은 내 컴퓨터에서만(R1)]
3. [확인 필요: 예) 같은 폴더를 여러 AI 도구가 동시에 고치면 덮어쓰기가 생겨서, 파일을 나누고 내 줄만 커밋했다]
