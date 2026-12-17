# 판단·효율 측정 (행동 사례, 기본 vs 개선)

- 실행: 2026-12-17 16:43, 모델 없음(결과물은 임시 초안, 비용 0), 사례 20개 × 3번, `python -m evals.judgment --repetitions 3`
- LangSmith 실험: 기본 `judgment-base-e015bc88`, 개선 `judgment-improved-b9f351fe` (데이터셋 `stable-signal-action-cases`)
- 기본: 12/16 첫 판단 그래프(PR #18 이전). 다시 찾을 때 흔한 낱말만 빼고, 검색에 걸린 문단은 모두 근거로 본다.
- 개선: 지금 main. 다시 찾을수록 다른 표현을 더하고, 다른 팀이 한 일·앞으로 할 일은 근거에서 뺀다(PR #18).
- 판단 규칙과 데이터는 두 방식이 같다. 바뀌는 것은 근거 검색 단계뿐이다.

| 항목 | 기본 | 개선 | 분모 | 실행 횟수 |
| --- | --- | --- | --- | --- |
| 행동 일치율 (행동·규칙 번호가 정답과 같음) | 18/20 = 0.90 | 20/20 = 1.00 | 사례 20개 | 사례마다 3번 |
| 응답 시간 중앙값 (LangSmith Latency) | 0.03초 | 0.03초 | 실행 60건 | 사례마다 3번 |
| 토큰 사용량 (사례당) | 0 | 0 | 실행 60건 | 사례마다 3번 |

## 사례별 결과

| 사례 | 정답 | 기본 | 개선 |
| --- | --- | --- | --- |
| A01 | ACTION 7 | ACTION 7 MATERIAL_CHANGE ✅ | ACTION 7 MATERIAL_CHANGE ✅ |
| A02 | ACTION 7 | ACTION 7 MATERIAL_CHANGE ✅ | ACTION 7 MATERIAL_CHANGE ✅ |
| A03 | ACTION 7 | ACTION 7 NEW_RELEVANT_POSTING ✅ | ACTION 7 NEW_RELEVANT_POSTING ✅ |
| A04 | ACTION 7 | ACTION 7 NEW_RELEVANT_POSTING ✅ | ACTION 7 NEW_RELEVANT_POSTING ✅ |
| A05 | SILENT 1 | SILENT 1 DUPLICATE_EVENT ✅ | SILENT 1 DUPLICATE_EVENT ✅ |
| A06 | SILENT 2 | SILENT 2 STALE_VERSION ✅ | SILENT 2 STALE_VERSION ✅ |
| A07 | SILENT 3 | SILENT 3 NO_ACTION_NEEDED ✅ | SILENT 3 NO_ACTION_NEEDED ✅ |
| A08 | SILENT 4 | SILENT 4 NO_ACTION_NEEDED ✅ | SILENT 4 NO_ACTION_NEEDED ✅ |
| A09 | HOLD 5 | HOLD 5 MISSING_REQUIRED_INFO ✅ | HOLD 5 MISSING_REQUIRED_INFO ✅ |
| A10 | HOLD 5 | HOLD 5 MISSING_REQUIRED_INFO ✅ | HOLD 5 MISSING_REQUIRED_INFO ✅ |
| A11 | HOLD 6 | ACTION 7 MATERIAL_CHANGE ❌ | HOLD 6 INSUFFICIENT_EVIDENCE ✅ |
| A12 | HOLD 6 | ACTION 7 NEW_RELEVANT_POSTING ❌ | HOLD 6 INSUFFICIENT_EVIDENCE ✅ |
| A13 | ACTION 7 | ACTION 7 MARKET_BURIED ✅ | ACTION 7 MARKET_BURIED ✅ |
| A14 | HOLD 6 | HOLD 6 MARKET_PROOF_MISSING ✅ | HOLD 6 MARKET_PROOF_MISSING ✅ |
| A15 | SILENT 4 | SILENT 4 MARKET_NOT_IN_CAREER ✅ | SILENT 4 MARKET_NOT_IN_CAREER ✅ |
| A16 | ACTION 7 | ACTION 7 STAGE_DOC_PASSED ✅ | ACTION 7 STAGE_DOC_PASSED ✅ |
| A17 | HOLD 5 | HOLD 5 INTERVIEW_INFO_MISSING ✅ | HOLD 5 INTERVIEW_INFO_MISSING ✅ |
| A18 | ACTION 7 | ACTION 7 CONSISTENCY_CONFLICT ✅ | ACTION 7 CONSISTENCY_CONFLICT ✅ |
| A19 | ACTION 7 | ACTION 7 INTERVIEW_EVE_BRIEFING ✅ | ACTION 7 INTERVIEW_EVE_BRIEFING ✅ |
| A20 | HOLD 5 | HOLD 5 INTERVIEW_TIME_PLACE_MISSING ✅ | HOLD 5 INTERVIEW_TIME_PLACE_MISSING ✅ |

## 읽는 법

- 기본에서 틀린 사례: A11, A12. 개선에서 틀린 사례: 없음.
- 반복 실행끼리 판단이 달라진 사례: 없음 (판단은 규칙이라 매번 같다).
- 응답 시간은 이 컴퓨터에서 잰 값이라 서버(Render)와 다르다. 두 방식의 차이만 본다.
- 모델 없이 돌리면 결과물이 임시 초안이라 토큰이 0이다. 모델로 돌리면 ACTION 사례만 토큰이 든다(SILENT·HOLD는 0).
- 개선되지 않은 항목도 그대로 적는다(노션 규칙).
