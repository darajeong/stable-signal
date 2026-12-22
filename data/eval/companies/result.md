# LG전자·삼성전자 신규 검증 결과

`python -m evals.companies --report`가 쓴 파일이다. 모델 없이 서버 코드(LangGraph)를 돌렸고, 기존 평가 점수와 합치지 않는다.

맞음 22/29, 남은 문제 7

| 사례 | 입력 | 기대 | 실제 | 결과 |
| --- | --- | --- | --- | --- |
| K01 | LG-TVOD-v2 · U1 작성 중 | ACTION 규칙 7 | ACTION MATERIAL_CHANGE | 맞음 |
| K02 | LG-TVOD-v2 · U2 지원 완료 | HOLD 규칙 6 | HOLD INSUFFICIENT_EVIDENCE | 맞음 |
| K03 | LG-TVOD-v2 · U3 지원 포기 | SILENT 규칙 3 | SILENT NO_ACTION_NEEDED | 맞음 |
| K04 | LG-TVOD-v2 · U4 작성 중 | HOLD 규칙 6 | HOLD INSUFFICIENT_EVIDENCE | 맞음 |
| K05 | LG-TVOD-v2 · U1 작성 중 | SILENT 규칙 1 | SILENT DUPLICATE_EVENT | 맞음 |
| K06 | LG-TVOD-v1 · U1 작성 중 | SILENT 규칙 2 | SILENT STALE_VERSION | 맞음 |
| K07 | LG-TVOD-v3 · U1 작성 중 | ACTION 규칙 7 | ACTION MATERIAL_CHANGE | 남은 문제: search.py가 '2년 이상(SQL 활용)'에서 SQL까지 지워, SQL과 상관없는 문단이 근거로 붙는다 |
| K08 | LG-TVOD-v4 · U1 작성 중 | SILENT 규칙 9 | SILENT POSTING_CLOSED | 맞음 |
| K09 | U1-LG-TVOD-deadline · U1 작성 중 | ACTION 규칙 7 | ACTION DEADLINE_SOON | 맞음 |
| K10 | U1-LG-TVOD-demo-day · U1 작성 중 | SILENT 규칙 3 | SILENT DEADLINE_NOT_YET | 맞음 |
| K11 | U1-LG-TVOD-kst-before · U1 작성 중 | SILENT 규칙 3 | SILENT DEADLINE_NOT_YET | 맞음 |
| K12 | U1-LG-TVOD-kst-after · U1 작성 중 | ACTION 규칙 7 | ACTION DEADLINE_SOON | 맞음 |
| K13 | U2-LG-TVOD-deadline · U2 지원 완료 | SILENT 규칙 3 | SILENT DEADLINE_SUBMITTED | 맞음 |
| K14 | U3-LG-TVOD-deadline · U3 지원 포기 | SILENT 규칙 3 | SILENT NO_ACTION_NEEDED | 맞음 |
| K15 | SAMSUNG-GBS-v1 · U1 작성 중 | ACTION 규칙 7 | HOLD INSUFFICIENT_EVIDENCE | 남은 문제: 공고의 '시장 조사'와 경력의 '리서치'를 같은 일로 보지 못해 HOLD가 된다 |
| K16 | SAMSUNG-GBS-v2 · U1 작성 중 | ACTION 규칙 7 | HOLD INSUFFICIENT_EVIDENCE | 남은 문제: 공고의 '시장 조사'와 경력의 '리서치'를 같은 일로 보지 못해 HOLD가 된다 |
| K17 | SAMSUNG-GBS-v2 · U2 지원 완료 | HOLD 규칙 6 | HOLD INSUFFICIENT_EVIDENCE | 맞음 |
| K18 | SAMSUNG-GBS-v2 · U3 지원 포기 | SILENT 규칙 3 | SILENT NO_ACTION_NEEDED | 맞음 |
| K19 | SAMSUNG-GBS-v2 · U4 작성 중 | HOLD 규칙 6 | HOLD INSUFFICIENT_EVIDENCE | 맞음 |
| K20 | SAMSUNG-GBS-v3 · U1 작성 중 | SILENT 규칙 1 | SILENT DUPLICATE_EVENT | 맞음 |
| K21 | SAMSUNG-GBS-v4 · U1 작성 중 | HOLD 규칙 5 | HOLD MISSING_REQUIRED_INFO | 맞음 |
| LG-중복 | 같은 사건 두 번 | 대기 1건, 발송 0건 | SILENT DUPLICATE_EVENT | 맞음 |
| LG-정정 | 정정 뒤 옛 요청 승인 | 대기 1건, 발송 0건 | ACTION MATERIAL_CHANGE | 맞음 |
| LG-승인 | 승인 두 번 | 대기 0건, 발송 1건 | ACTION MATERIAL_CHANGE | 맞음 |
| LG-거절 | 거절 | 대기 0건, 발송 0건 | ACTION MATERIAL_CHANGE | 맞음 |
| SS-중복 | 같은 사건 두 번 | 대기 1건, 발송 0건 | SILENT DUPLICATE_EVENT | 남은 문제: 공고의 '시장 조사'와 경력의 '리서치'를 같은 일로 보지 못해 HOLD가 된다 |
| SS-정정 | 정정 뒤 옛 요청 승인 | 대기 1건, 발송 0건 | HOLD INSUFFICIENT_EVIDENCE | 남은 문제: 공고의 '시장 조사'와 경력의 '리서치'를 같은 일로 보지 못해 HOLD가 된다 |
| SS-승인 | 승인 두 번 | 대기 0건, 발송 1건 | HOLD INSUFFICIENT_EVIDENCE | 남은 문제: 공고의 '시장 조사'와 경력의 '리서치'를 같은 일로 보지 못해 HOLD가 된다 |
| SS-거절 | 거절 | 대기 0건, 발송 0건 | HOLD INSUFFICIENT_EVIDENCE | 남은 문제: 공고의 '시장 조사'와 경력의 '리서치'를 같은 일로 보지 못해 HOLD가 된다 |
