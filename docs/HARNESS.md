# Deep Agents 하네스: 에이전트를 어떻게 묶어 두었나

**한 줄 요약:** 보낼지 말지는 규칙이 정하고, Deep Agent는 글만 씁니다. 그 글도 아래 7겹의 장치를 통과해야 사람에게 승인 요청이 갑니다.

```
사건 ─▶ ① 규칙 판단 ─(ACTION만)─▶ ② 역할·권한이 나뉜 Deep Agent 팀 ─▶ ④ 서버 검사·고치기 ─▶ ⑤ 사람 승인 ─▶ ⑥ 발송 직전 재확인 ─▶ 모의 발송함
             │                         ③ 비용 상한·승격                     │ 없는 출처가 남으면 HOLD
             └─ SILENT·HOLD는 글을 쓰지 않고 끝                               (승인 요청 안 만듦)
                     ⑦ 전 과정 기록: LangSmith Trace + 실행 진행 기록(SSE)
```

| | 장치 | 무엇을 막나 | 어떻게 | 증거 |
| --- | --- | --- | --- | --- |
| ① | **판단은 규칙** | 모델이 보낼지 말지를 정하면 같은 입력에도 결과가 바뀐다 | LangGraph 노드(compare·extract·search·hold·accept, 사건별 retry·stage·eve·market·consistency)가 ACTION/SILENT/HOLD와 사유 코드를 정한다. 모델은 ACTION일 때 결과물 쓰기에 쓰고, 재확인을 켠 서버에서는 경력 문단이 근거가 되는지 답하는 데도 쓴다 | 행동 사례 30건 30/30. 그중 20건은 세 번씩 돌려도 20/20, 판단 토큰 0 ([표](../data/eval/judgment_efficiency.md)) |
| ② | **역할과 쓰기 권한** | 에이전트 하나가 아무 파일이나 고치거나, 맡지 않은 일을 한다 | 팀장(coordinator) 아래 팀원 3명. posting-analyst는 공고 읽기 도구 3개와 `/work/requirements.md`만, career-matcher는 내 경력 검색과 `/work/matching.json`만, writer는 도구 없이 `/result.md`만 쓴다. 그 밖의 경로는 쓰기 거부(`FilesystemPermission`) | `tests/test_agent.py`: 권한 밖 파일은 남지 않음, 팀원은 읽기 도구만, 공고 도구는 지금 버전만 |
| ③ | **비용 상한과 승격** | 끝없이 돌며 토큰을 쓰거나, 싼 모델의 실수가 그대로 나간다 | 팀원에게는 가벼운 모델(`MODEL_LIGHT`)을 따로 줄 수 있다. 그렇게 쓴 글이 출처 검사에 떨어지면 상위 모델로 **딱 한 번** 다시 쓴다. 지금 배포 서버는 모든 역할이 gpt-6-luna다. 실행 하나가 200,000토큰을 넘으면 멈춘다. 역할별 비용 장부를 남긴다 | `tests/test_model_roles.py`: 승격, 토큰 상한에서 멈춤. R01: 모델 24번, 129,247토큰 |
| ④ | **서버 검사와 고치기** | 경력을 지어내거나, 출처와 다른 내용을 쓰거나, 다른 사람의 경력을 쓴다 | 글이 나오면 서버가 문장마다 붙은 `[U1/P-03#2]` 같은 출처 문단과 대조한다(규칙 + 모델). 틀린 문장을 집어 writer 모델에게 고치게 하고, 문제가 더 적어진 글만 받는다(최대 두 번). 끝으로 출처가 본인 경력에 실제로 있는지 규칙으로 다시 보고, 없는 출처가 남으면 **HOLD**(승인 요청을 만들지 않음). 로그인 계정은 자기 계정 출처만 통과 | `tests/test_draft_check.py`, `test_unknown_source_holds`, `test_hold_when_sources_still_fail_after_escalation`, `tests/test_account_careers.py` |
| ⑤ | **사람 승인** | 사람 확인 없이 메일이 나간다 | LangGraph `interrupt`로 승인 앞에서 멈추고 상태를 DB(Postgres checkpointer)에 저장한다. 서버가 다시 켜져도 같은 자리에서 이어진다. 두 번 눌러도 발송은 1건 | `tests/test_safety.py`: 재시작 후 승인 유지, 동시 클릭 1건. 시나리오 S01–S07 7/7 |
| ⑥ | **발송 직전 재확인** | 승인하는 사이에 상황이 바뀌었는데 옛 내용이 나간다 | 공고 새 버전, 지원 상태 변경, 72시간 만료, 새 버전 확인 중이면 무효. 승인할 때 본 내용의 지문(sha256)과 보낼 내용이 다르면 보내지 않고 실패로 남긴다 | `test_recheck_blocks_expired_approval`, `test_cannot_approve_while_newer_version_is_running`, `test_changed_after_approval_is_not_sent` |
| ⑦ | **전 과정 기록** | 무엇을 왜 했는지 나중에 알 수 없다 | 실행 ID = LangSmith Trace ID. 팀장의 계획과 위임은 `/plan.json`에 남는다. 실행 중 일어난 일(단계, 근거, 계획, 팀원 시작, 판단, 승인)은 순번과 함께 쌓아 `GET /runs/{id}/stream`(SSE)으로 화면에 흘린다 | 대표 실행 기록 R01–R07 ([기록](../data/eval/execution_records.md)), `tests/test_run_events.py` |

그 밖에: 게스트마다 세션을 나눠 서로의 실행·승인·발송함이 보이지 않고, 세션당 30회까지만 실행한다(`test_api_flow_and_session_isolation`, `test_run_limit`).

## 왜 이렇게까지 하나: Deep Agent와 모델 한 번 호출 비교

S01(공고 변경)을 같은 입력으로 돌렸을 때 결과는 아래와 같습니다([전체 표](../data/eval/compare_single.md)). ④의 문장 검사와 고치기를 넣기 전에 잰 값입니다. 하네스를 고친 뒤 같은 사건은 93,643토큰, 54초였습니다([R06](../data/eval/records/R06.json)).

| | Deep Agent | 한 번 호출 |
| --- | --- | --- |
| 모델 호출 | 24번 | 1번 |
| 토큰 | 129,247 | 3,791 |
| 시간 | 86초 | 12초 |
| 출처 검사 | 통과 | 통과 |

같은 판단에 Deep Agent는 토큰을 약 34배 씁니다. 그 비용으로 얻는 것은 ②역할별 권한, 중간 파일로 남는 과정, ⑦보이는 계획과 위임, ③실패할 때 상위 모델 재실행입니다. 그래서 확실한 일(판단, 사건 8 면접 전날 브리핑 같은 정해진 양식)은 규칙과 템플릿이 하고, 판단이 필요한 글쓰기만 Deep Agent에게 맡겼습니다.

## 하네스를 고치면 글이 얼마나 나아지나 (12/19)

모델은 gpt-6-luna 그대로 두고 하네스만 고쳤습니다. 사례 7개를 세 번씩 돌려, 필수 조건 일곱 가지 중 하나라도 어기면 불합격으로 셌습니다([측정 기록](../data/eval/agent_quality.md)).

| | 고치기 전 | 고친 뒤 |
| --- | --- | --- |
| 필수 조건을 모두 지킨 결과물 (luna 채점) | 2/21 | **19/21** |
| 다른 회사 모델(Claude)의 채점까지 통과 | 2/21 | **18/21** |
| 끝까지 완성 | 12/21 | **21/21** |
| 실행당 평균 토큰 | 14.1만 | 10.6만 |

## 아직 못 한 것

- 서버 검사도 놓치는 문장이 있습니다. 21건 중 2건은 고친 뒤에도 필수 조건을 어겼고, Claude 채점에서는 한 항목에 다른 프로젝트 내용을 섞은 글이 1건 더 나왔습니다.
- 글의 품질은 저희가 만든 사례 7개와 모델 채점으로만 쟀습니다. 실제 이직 준비자의 평가는 아직 받지 않았습니다.
- 대표 실행 기록 중 실제 모델로 돌린 것은 R01, R06, R07 세 건이고 모두 공고 변경(사건 1)입니다. 사건 3·6·7·8은 비용 0인 규칙·템플릿으로 씁니다.
- 서버 한 대를 가정합니다(재시작 정리, 진행 기록 순번 잠금).

## 직접 확인

```
cd backend
pytest                                   # 407 passed, 3 skipped (12/19)
python -m evals.scenarios                # S01–S07
python -m evals.judgment --repetitions 3 # 행동 일치율
```
