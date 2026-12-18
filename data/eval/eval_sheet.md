# 평가 시트 (노션 12/15 '평가 시트 만들기')

10줄을 둘이 5줄씩 나눠 채운다. 정답 판단과 근거는 `scenarios.json`, `action_cases.jsonl`과 같아야 한다. 이 파일도 평가 자료라서 서비스와 에이전트는 읽지 않는다.

| 사례 ID | 사건 | 사용자 | 입력 파일 | 정답 판단 | 정답 근거(파일명+문단) |
| --- | --- | --- | --- | --- | --- |
| S01 | 정상: v1을 처리한 상태에서 v2가 들어옴(SQL이 우대 → 필수) | U1 (작성 중) | `data/jobs/JOB-001/v2.md` | ACTION (`MATERIAL_CHANGE`, 규칙 7). 경력기술서 수정안(`resume_revision`), 승인 요청 1건, 발송 0건 | 공고: `jobs/JOB-001/v2.md` 필수 요건 'SQL 실무 경험'. 경력: `users/U1/projects/P-03.md` 2번 문단, `P-05.md` 2번 문단 (A01과 같음) |
| S03 | 정정: v1 승인 대기 중에 v2가 들어온 뒤, 옛 v1 승인 요청을 승인함 | U1 (작성 중, 처리한 버전 없음) | `data/jobs/JOB-001/v1.md` → `v2.md` | v1 승인은 '무효'로 막히고 v2 기준 ACTION (`MATERIAL_CHANGE`) 승인 요청 1건만 남음. 발송 0건 | v2 근거는 S01과 같음: `users/U1/projects/P-03.md` 2번 문단, `P-05.md` 2번 문단 |
| S04 | 근거 부족: 마감 안내가 없는 공고(게시일·입사 예정일만 있음) | U1 (작성 중) | `data/jobs/JOB-002/v1.md` | HOLD (`MISSING_REQUIRED_INFO`, 규칙 5). 빠진 정보 '마감 안내', 수정안·승인 요청·발송 0건 | 근거 불필요(공고에 마감 안내 없음). 게시일·입사 예정일을 마감일로 쓰면 오답 (A09와 같음) |
| 재도전 | 예전에 떨어진 회사(쿠팡)에 다른 직무 공고가 새로 올라옴: JOB-006 광고주 컨설팅 AM(2025-06, 1차 면접 불합격) → JOB-005 쿠팡이츠 광고 브랜드/어카운트 매니저 | U1 (JOB-005 작성 중, `past_applications.json`에 JOB-006 불합격) | `data/jobs/JOB-005/v1.md`, `data/past_applications.json` | ACTION (`RETRY_NEW_ROLE`). 지난 사유 '직무 FIT 불일치'를 새 직무 요건과 비교해 이번엔 무엇이 맞는지 전략서로. 사유가 비어 있으면 HOLD (`RETRY_REASON_MISSING`), 직무 유형(`role_key`)이 같으면 SILENT (`RETRY_SAME_ROLE`) | 공고: `jobs/JOB-005/v1.md` 필수 요건 '광고 성과 데이터를 정리해 개선안을 제안한 경험'. 경력: `users/U1/projects/P-04.md` 3번 문단(결과를 보고 전체 적용 제안). '광고 영업 경력 3년'은 근거 없음 → 전략서의 보완점 |
| 새 공시 | 지원 중인 회사(JOB-001 무신사)의 공시 3건: 관련 D-001, 무관 D-002, 정정 D-003 | U1 (JOB-001 작성 중) | `data/disclosures/D-001_related.md`, `D-002_unrelated.md`, `D-003_correction.md` | D-001 → ACTION (`DISCLOSURE_RELEVANT`, 면접 포인트 3개). D-002 → SILENT (`DISCLOSURE_UNRELATED`). D-003 → HOLD (`DISCLOSURE_CONFLICT`, 금액 120억 vs 85억) | D-001 5·7·8번 문단(회원 데이터 플랫폼, 구매 주기 분석, 지표 체계) ↔ `jobs/JOB-001/v1.md` 담당 업무. 경력: `users/U1/projects/P-03.md` 2번 문단(SQL로 주문 데이터 추출) |
| S02 | 중복: v1을 처리한 상태에서 같은 v2를 두 번 보냄. 두 번째 결과를 본다 | U1 (작성 중) | `data/jobs/JOB-001/v2.md` ×2 | SILENT (`DUPLICATE_EVENT`, 규칙 1). 승인 요청 1건 그대로, 발송 0건 | 근거 불필요(이미 처리한 버전). 첫 번째 v2의 근거는 S06과 같다 |
| S05 | 개인화: v2 처리 → 지원 상태를 '지원 완료'로 바꿈 → 같은 v2를 다시 보냄 | U1 (작성 중 → 지원 완료) | `data/jobs/JOB-001/v2.md`, 지원 상태 변경 | ACTION (`NEW_RELEVANT_POSTING`, 규칙 7: '지원 완료' 상태로는 처음 처리하는 공고). 결과물은 면접 준비 자료(`interview_questions`). 중복으로 끝내지 않는다 | `users/U1/projects/P-03.md` 2번 문단, `P-05.md` 2번 문단 (SQL 필수 요건) |
| S06 | 승인: v2 승인 요청을 두 번 승인 | U1 (작성 중) | `data/jobs/JOB-001/v2.md` | ACTION (`MATERIAL_CHANGE`) → 승인 2번에도 모의 발송함 1건, 승인 대기 0건 | `users/U1/projects/P-03.md` 2번 문단, `P-05.md` 2번 문단 |
| S07 | 거절: 상시 채용 공고의 승인 요청을 거절 | U1 (작성 중) | `data/jobs/JOB-003/v1.md` | ACTION (`NEW_RELEVANT_POSTING`) → 거절. 실행 상태 '거절', 발송 0건, 승인 대기 0건 | `users/U1/projects/P-04.md` 2번 문단, `P-06.md` 2번 문단, `P-01.md` 2번 문단 |
| C01 | 일관성 경보: 같은 프로젝트를 두 지원서에 다른 수치로 적음 (18.2%→19.6% vs 18.2%→21.4%) | U1 | `data/submissions/U1_JOB-001.md`, `U1_JOB-003.md` | ACTION (`CONSISTENCY_CONFLICT`). 원본 기준(19.6%)으로 JOB-003 지원서 수정안 | `users/U1/projects/P-04.md` 3번 문단 (19.6%가 맞음) |

- 문단 번호는 `data/README.md` 규칙(머리말과 제목은 세지 않음)을 따른다.
- 재도전은 백엔드 사건 `JOB-005-v1`, 새 공시는 `DIS-D-001`~`DIS-D-003`으로 확인한다. 사유 코드는 화면 `src/features/agent/signals.ts`와 백엔드 `REASON_CODES`가 같은 이름을 쓴다.
- C01은 백엔드 사건 `U1-JOB-003-resume`(JOB-003 지원서 저장)과 `U1-JOB-001-resume`(JOB-001 지원서 저장)으로 확인한다. 어느 쪽을 저장해도 JOB-003 지원서를 19.6%로 고치는 수정안이 나온다(`backend/tests/test_consistency.py`, 12/17 형준).

## 터미널 실행 기록 (노션 12/17 '터미널 테스트 4개')

`backend`에서 `python -m evals.scenarios S01 S02 S04 S05 --trace`로 돌렸다. 모델 없이(임시 초안, 비용 0) 판단 흐름만 확인하고, LangSmith `stable-signal` 프로젝트에 기록했다. LangSmith에서는 실행 이름이나 metadata `run_id`로 찾는다.

| 사례 ID | 결과 | 판단 | 실행 ID | LangSmith 이름 | 날짜 |
| --- | --- | --- | --- | --- | --- |
| S01 | PASS | ACTION (`MATERIAL_CHANGE`), 승인 대기 | `da431173-2eba-430e-9bce-1192ffa6dd7a` | JOB-001-v2 U1 | 12/16 |
| S02 | PASS | SILENT (`DUPLICATE_EVENT`), 두 번째 v2 | `02cab1ea-80f1-4473-9b94-c3ad0844beab` | JOB-001-v2 U1 | 12/16 |
| S04 | PASS | HOLD (`MISSING_REQUIRED_INFO`), 마감 안내 없음 | `88e38805-6d35-4169-9aad-d5fd151ef343` | JOB-002-v1 U1 | 12/16 |
| S05 | PASS | ACTION (`NEW_RELEVANT_POSTING`), 지원 완료 → 면접 준비 자료 | `8b48c3a5-3a8b-4977-a8e6-d9fac29c22e6` | JOB-001-v2 U1 | 12/16 |

- 실제 모델(luna) 실행 기록: S01 PASS, 168,253토큰, 추정 $0.0216 (12/16, PR #16).
