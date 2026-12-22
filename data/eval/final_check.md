# 최종 검증 (2026-12-22, 작업표 35)

실행한 곳이 달라 표를 나눴다. 서버와 화면의 S 번호는 같은 종류의 상황이지만 공고와 사용자는 다르다.

## 서버 S01~S07 (기존 평가, 7/7)

`python -m evals.scenarios`. 규칙·LangGraph 판단만 보며 모델은 쓰지 않았다(비용 0). 내 컴퓨터에서 돌렸다.

| ID | 입력 | 기대 | 실제 | 실행 ID (마지막 실행) |
| --- | --- | --- | --- | --- |
| S01 정상 | U1, `JOB-001-v2` | ACTION, 승인 대기 | ACTION `MATERIAL_CHANGE`, 승인 대기 | `d0ec8b3a-3c0f-4417-8f78-4808351d16c8` |
| S02 중복 | 같은 `JOB-001-v2` 두 번 | 두 번째 SILENT | SILENT `DUPLICATE_EVENT` | `1c348474-8e67-4ee0-8691-7cfcc9aac83e` |
| S03 정정 | 승인 대기 중 새 버전 | 이전 요청 무효, 새 요청 1건 | ACTION `MATERIAL_CHANGE`, 이전 요청 무효 | `b68b31d5-b1e8-4da3-a123-25afc91081a3` |
| S04 정보 부족 | `JOB-002-v1`, 마감 안내 없음 | HOLD | HOLD `MISSING_REQUIRED_INFO` | `be6b56c4-3637-4e2b-adac-5f3b120d4d42` |
| S05 개인화 | 같은 공고, 지원 완료로 변경 | 면접 준비 자료 | ACTION `NEW_RELEVANT_POSTING` | `cd4d5b08-658a-4a48-9d20-e45470a1fedc` |
| S06 승인 | 승인 두 번 | 모의 발송 1건 | 모의 발송 1건 | `1220a00a-4f76-482c-8cd5-b0c2480c5d63` |
| S07 거절 | `JOB-003-v1` 거절 | 발송 0건 | 발송 0건 | `8a6eb7c9-f772-4d46-aee2-77a3674d0932` |

## 화면 S01~S07 (브라우저 시뮬레이션, 7/7)

`/demo` → **S01–S07 전체 검증 실행**. 화면 규칙만 확인하며 서버와 AI는 쓰지 않는다. 실행 ID는 누를 때마다 새로 생긴다.

| ID | 입력 | 기대 | 실제 | 실행 ID |
| --- | --- | --- | --- | --- |
| S01 | 정다라, 삼성전자 새 공고 | ACTION, 근거 있는 전략서 1건 | ACTION, 원문 근거 포함, 승인 요청 1건 | `run_mxy10b7233qz2` |
| S02 | 삼성전자 v1 두 번 | 두 번째 SILENT | SILENT `DUPLICATE_EVENT`, 추가 0건 | `run_mxy10b743fodm`, `run_mxy10b743q9dg` |
| S03 | LG전자 v2 승인 대기 중 v3 | v2 무효, v3 대기 | v2 무효화, v3 대기, 옛 승인 차단, 발송 0건 | `run_mxy10b763wggs`, `run_mxy10b7648udh` |
| S04 | 네이버 v2, 제출 서류 없음 | HOLD, 발송 0건 | HOLD `MISSING_REQUIRED_INFO`, 발송 0건 | `run_mxy10b774j0l9` |
| S05 | LG전자 v2를 정다라·안형준에게 | ACTION / SILENT | ACTION / SILENT `ALREADY_APPLIED` | `run_mxy10b7a4sfzu`, `run_mxy10b7a53ura` |
| S06 | LG전자 승인 두 번 | 모의 발송 1건 | 두 번째 `ALREADY_DECIDED`, 1건 | `run_mxy10b7b593na` |
| S07 | 삼성전자 거절 뒤 승인 | 거절 유지, 0건 | `REJECTED_FINAL`, 0건 | `run_mxy10b7d5mhjp` |

## 대표 실행 기록

AI가 글을 쓴 실행 5건과 모델 없이 끝난 실행 4건이다.

| 기록 | 어디서 | 상황 → 결과 | 실행 ID | 볼 곳 |
| --- | --- | --- | --- | --- |
| R01 | 실제 모델, 내 컴퓨터 12/17 | 무신사 요건 변경 → ACTION | `5f7146dc-9b9c-432c-aac9-e357e51df5ee` | [`execution_records.md`](execution_records.md), LangSmith |
| R06 | 실제 모델, 내 컴퓨터 12/19 | 같은 사건, 서버 검사 뒤 → ACTION | `0a2c58cc-67f4-4716-ad53-3c3f46eaeb08` | [`records/R06.json`](records/R06.json) |
| R07 | 실제 모델, 내 컴퓨터 12/19 | 승인 대기 중 정정 → 이전 무효, 새 ACTION | `f797b374-0b84-413c-a4eb-b0512eabb378` | [`records/R07.json`](records/R07.json) |
| K07 | 실제 모델, 내 컴퓨터 12/22 | LG전자 정정 → ACTION | `cac9f2a1-1ea2-457f-86b6-b2e29fc275da` | [`companies/live/K07.json`](companies/live/K07.json) |
| K16 | 실제 모델, 내 컴퓨터 12/22 | 삼성전자 마감 연장 → ACTION | `fea03060-5d0a-4bfb-857f-ba8a53941ee2` | [`companies/live/K16.json`](companies/live/K16.json) |
| R02 | 모델 없음, 내 컴퓨터 12/17 | 마감 안내 없음 → HOLD | `dd5dc792-acb0-4167-8a5e-0e40c05bcb6e` | [`execution_records.md`](execution_records.md), LangSmith |
| P01 | 모델 없음, **배포 서버** 12/22 | U1 `JOB-002-v1`, 마감 안내 없음 → HOLD | `a7046dc0-661c-427b-a17d-f3b00c6226c4` | 이 표 |
| P02 | 모델 없음, **배포 서버** 12/22 | U3 `JOB-001-v2`, 지원 포기 → SILENT | `e0b1d836-c578-4123-bd57-343a7dfeb58d` | 이 표 |
| P03 | 모델 없음, **배포 서버** 12/22 | U1 `JOB-009-v1`, 관심 없는 직무 → SILENT | `081a40df-530d-49fe-bda6-c183b8eb3584` | 이 표 |

머지한 뒤 공개 사이트에서 게스트로 시연 순서와 화면 S01~S07(7/7)을 다시 눌러 확인했다(12/22, main `1431a08`).

LangSmith 월간 기록 한도가 12/19부터 차서 그 뒤 실행은 LangSmith에 없다. K16 글에는 사람이 고쳐야 하는 문장이 있다([자세히](companies/README.md)).

## 기존 평가와 새 실험

| | 자료 | 무엇을 보나 | 결과 |
| --- | --- | --- | --- |
| 기존 평가 | 무신사 등 `JOB-001`~, S01~S07 | 판단 규칙, 승인, 중복 | 7/7 |
| 기존 평가 | 같은 자료, 21실행 | AI가 쓴 글의 품질 | [`agent_quality.md`](agent_quality.md) |
| 새 실험 (12/22) | LG전자·삼성전자 K01~K21 | 새 회사에서도 판단이 맞나 | 29/29. 처음에는 22/29였고 규칙을 고친 뒤 같은 자료로 다시 쟀다 |
| 새 실험 (12/22) | 실제 서버 끄고 켜기 | 권한, 만료, 재시작, 한도 | 18/18 |
| 새 실험 (12/22) | LG전자·삼성전자 AI 글 각 1번 | 끝까지 쓰고 출처가 맞나 | 2/2. 한 번씩이라 품질 점수로 쓰지 않는다 |

새 실험은 기존 점수에 더하지 않는다. 두 회사의 공고와 네 사용자의 경력은 모두 가상이다.
