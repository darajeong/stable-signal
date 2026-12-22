/**
 * 시그 데모 '실제 실행' 카드에서 고르는 예제의 이름. 서버의 사건 번호(JOB-001-v1 등, data/events.json)를 처음 보는 사람도 아는 말로 바꾼다.
 * 앞에는 시연하기 좋은 예제만 이야기 순서대로 두고, 접어 둔 목록에는 다른 판단을 보여 주는 것만 둔다. 서버에는 나머지도 그대로 있다.
 */
export interface DemoExample { id: string; title: string; result: string; slow?: boolean }

/** 순서가 중요하다. 서류 합격으로 바꾸면 마감·공고 변경은 더 챙기지 않으므로 그 앞에 둔다. result는 정다라(U1)의 결과 */
export const MAIN_EXAMPLES: DemoExample[] = [
  { id: "JOB-010-v1", title: "LG전자 새 공고가 올라왔어요", result: "내 경험에 맞춘 경력기술서 수정안", slow: true },
  { id: "JOB-010-v2", title: "LG전자 공고 조건이 바뀌었어요", result: "SQL이 필수가 돼서 수정안을 다시 준비", slow: true },
  { id: "U1-JOB-010-deadline", title: "LG전자 마감이 3일 남았어요", result: "제출 전에 남은 할 일 목록" },
  { id: "U1-JOB-010-docpass", title: "LG전자 서류에 합격했어요", result: "예상 질문이 담긴 면접 준비 자료", slow: true },
  { id: "U1-JOB-010-eve", title: "내일이 LG전자 면접이에요", result: "한 장 요약. '서류에 합격했어요' 다음에 눌러요" },
  { id: "JOB-005-v1", title: "떨어졌던 쿠팡에 새 공고가 떴어요", result: "지난 이유를 반영한 재도전 전략", slow: true },
  { id: "JOB-002-v1", title: "마감일이 안 적힌 공고예요", result: "추측하지 않고 멈춰서 확인 요청" },
];

const OTHER: Record<string, string> = {
  "JOB-010-v3": "LG전자 공고의 문장만 조금 바뀌었어요",
  "JOB-010-v4": "LG전자 접수가 끝났어요",
  "JOB-001-v1": "무신사 새 공고가 올라왔어요",
  "JOB-001-v2": "무신사 공고 조건이 바뀌었어요",
  "U1-JOB-001-deadline": "무신사 마감이 3일 남았어요",
  "U1-JOB-001-docpass": "무신사 서류에 합격했어요",
  "U1-JOB-001-eve": "내일이 무신사 면접이에요",
  "JOB-001-v3": "무신사 같은 공고가 다시 올라왔어요",
  "JOB-001-v4": "무신사 공고의 문장만 조금 바뀌었어요",
  "JOB-001-v5": "무신사 접수가 끝났어요",
  "JOB-003-v1": "데이원컴퍼니 새 공고 (그로스 분석가)",
  "JOB-004-v1": "쏘카 새 공고 (마케팅 데이터 담당자)",
  "JOB-006-v1": "쿠팡의 예전 공고 (광고주 컨설팅)",
  "JOB-007-v1": "토스 새 공고 (프로덕트 데이터 분석가)",
  "JOB-008-v1": "배달의민족 새 공고 (서비스 실험 분석가)",
  "JOB-009-v1": "쏘카 백엔드 개발자 공고 (희망 직무와 다름)",
  "MARKET-001": "최근 공고 5건에서 내 숨은 강점 찾기",
  "U1-JOB-001-resume": "무신사 지원서를 저장했어요",
  "U1-JOB-003-resume": "데이원컴퍼니 지원서를 저장했어요 (숫자가 서로 다름)",
  "U1-JOB-003-docpass": "데이원컴퍼니 서류에 합격했어요 (면접 일정 없음)",
  "U1-JOB-003-eve": "내일이 데이원컴퍼니 면접이에요 (시간·장소 없음)",
  "U1-JOB-003-deadline": "데이원컴퍼니 마감 확인 (상시 채용)",
  "U2-JOB-001-deadline": "무신사 마감이 3일 남았어요",
  "U3-JOB-001-deadline": "무신사 마감이 3일 남았어요",
  "U4-JOB-004-deadline": "쏘카 마감이 3일 남았어요",
  "DIS-D-001": "무신사 새 공시 (데이터 플랫폼 투자)",
  "DIS-D-002": "무신사 새 공시 (물류센터 부지, 직무와 무관)",
  "DIS-D-003": "무신사 정정 공시",
};

/**
 * 접어 둔 목록. 앞의 7개와 다른 판단을 보여 주는 예제와, 무신사 예제를 둔다.
 * 무신사 이름은 바꾸지 않는다: 공모전에 낸 README '심사위원 3분 재현'과 실행 기록이 이 이름과 공고를 쓴다.
 */
export const MORE_GROUPS: { label: string; ids: string[] }[] = [
  { label: "다른 판단", ids: ["JOB-010-v3", "JOB-010-v4", "JOB-009-v1", "MARKET-001", "U1-JOB-003-resume", "U1-JOB-003-docpass"] },
  { label: "무신사", ids: ["JOB-001-v1", "JOB-001-v2", "JOB-001-v4", "JOB-001-v5", "U1-JOB-001-deadline", "U1-JOB-001-docpass", "U1-JOB-001-eve", "DIS-D-001", "DIS-D-003"] },
];

/** 판단 이름. ACTION·SILENT·HOLD는 처음 보는 사람이 모르므로 화면에는 쉬운 말로 쓴다 */
export const DECISION_LABEL: Record<string, string> = { ACTION: "할 일을 준비했어요", SILENT: "챙길 일이 없어 조용히 넘겼어요", HOLD: "확인이 필요해서 멈췄어요" };

/** 좁은 곳(배지·필터)에 쓰는 짧은 판단 이름 */
export const DECISION_SHORT = { ACTION: "할 일 준비", SILENT: "조용히 넘김", HOLD: "확인 필요" } as const;

/** 사건 번호의 쉬운 이름. 모르는 번호는 번호 그대로 보여 준다 */
export function exampleTitle(eventId: string): string {
  return MAIN_EXAMPLES.find((e) => e.id === eventId)?.title ?? OTHER[eventId] ?? eventId;
}
