import { describe, expect, it } from "vitest";
import { deadlineEvents, deadlineRun, summarizeChecklist } from "@/features/backend/deadline";
import type { BackendState } from "@/features/backend/client";

const BODY = `# 마감 D-3: 무신사 데이터 분석가 채용

- 접수 마감: 2026-12-28 (D-3)

## 제출 서류
- [x] 경력기술서
- [ ] 포트폴리오 (아직 없음)

## 승인하지 않은 수정안
- [ ] 경력기술서 수정안 (JOB-001 v2) (승인하거나 거절해 주세요)

## 제출 방법
- [ ] 경력기술서를 recruit@commerce.example.com 으로 보내 주세요.`;

describe("사건 7 마감 D-3 체크리스트", () => {
  it("본문에서 마감일·남은 날짜·체크 항목을 꺼낸다", () => {
    const s = summarizeChecklist(BODY);
    expect(s).toMatchObject({ title: "무신사 데이터 분석가 채용", deadline: "2026-12-28", daysLeft: 3 });
    expect(s.items).toHaveLength(4);
    expect(s.items[0]).toEqual({ group: "제출 서류", text: "경력기술서", done: true });
    expect(s.items.filter((i) => !i.done).map((i) => i.group)).toEqual(["제출 서류", "승인하지 않은 수정안", "제출 방법"]);
  });

  it("형식이 달라도 빈 값으로 돌려준다", () => {
    expect(summarizeChecklist("아무 글")).toEqual({ title: null, deadline: null, daysLeft: null, items: [] });
  });

  it("SILENT 다음에도 앞서 만든 체크리스트를 보여 준다", () => {
    const run = (id: string, action: string, kind?: string) => ({ id, event_id: "U1-JOB-001-deadline", status: "완료", result: { decision: { action }, draft: kind ? { kind } : undefined } });
    const state = {
      events: [{ event_id: "U1-JOB-001-deadline", event_type: "DEADLINE_CHECK" }, { event_id: "JOB-001-v1" }],
      runs: [run("r2", "SILENT"), run("r1", "ACTION", "deadline_checklist")],
    } as unknown as BackendState;
    expect(deadlineEvents(state).map((e) => e.event_id)).toEqual(["U1-JOB-001-deadline"]);
    expect(deadlineRun(state)?.id).toBe("r1");
    expect(deadlineRun(null)).toBeUndefined();
    expect(deadlineRun(state, "nothing")).toBeUndefined(); // 다른 지원 건을 고르면 그 실행만 본다
  });
});
