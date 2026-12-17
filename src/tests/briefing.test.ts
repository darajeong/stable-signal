import { describe, expect, it } from "vitest";
import { eveRun, interviewEvents, prettyWhen, summarizeBriefing } from "@/features/backend/briefing";
import type { BackendRun, BackendState } from "@/features/backend/client";

// backend/app/steps/eve.py briefing_template이 만드는 모양 그대로(예시 데이터)
const BODY = `# 면접 전날 브리핑: 데이터 분석가

- 면접: 2026-12-22 11:00 · 대면 면접
- 장소: 본사 3층 회의실

## 기업 요약
- 회사: 예시 회사
- 필수 요건: "SQL로 데이터를 추출한 경험"

## 예상 질문 5개와 내 경력 근거
1. 공고의 "SQL로 데이터를 추출한 경험" 요건과 관련해 직접 해 본 일을 말해 주세요.
   - 내 경력 근거: 근거 없음
2. 가장 성과가 컸던 프로젝트('장바구니 화면 개선 검증')에서 본인 역할은 무엇이었나요?
   - 내 경력 근거: 장바구니 화면 개선 검증 [U1/P-04#3]
3. 자기소개를 해 주세요.
   - 내 경력 근거: 공고와 내 경력 요약을 바탕으로 답변 준비

## 오늘의 면접 운세 (면접 날 12/22 기준, 재미로 보기)
- 일진: 경오(庚午)일, 쇠의 기운
- 한마디: 결론부터 또렷하게 말해 보세요.
- 합격 여부를 점치는 내용이 아니에요.`;

function run(id: string, event_id: string, action: "ACTION" | "SILENT" | "HOLD", kind?: string): BackendRun {
  return {
    id, user_id: "U1", job_id: "JOB-001", version: 1, event_id, application_status: "서류 합격", status: "완료", created_at: "",
    result: { decision: { action, rule: 1, reason: "", reason_code: "" }, ...(kind ? { draft: { kind, made_by: "template", recipient: "", subject: "", body: "" } } : {}) },
  };
}

function state(runs: BackendRun[], status = "서류 합격"): BackendState {
  return {
    applications: [{ user_id: "U1", job_id: "JOB-001", status }, { user_id: "U1", job_id: "JOB-003", status: "작성 중" }],
    events: [
      { event_id: "JOB-001-v1", job_id: "JOB-001", version: 1, source: "", received_at: "" },
      { event_id: "U1-JOB-001-eve", event_type: "INTERVIEW_EVE", job_id: "JOB-001", version: 1, source: "", received_at: "" },
      { event_id: "U1-JOB-003-eve", event_type: "INTERVIEW_EVE", job_id: "JOB-003", version: 1, source: "", received_at: "" },
    ],
    runs, outbox: [], runs_used: 0, run_limit: 30, has_model: false,
  };
}

describe("면접 전날 브리핑 요약", () => {
  it("브리핑 본문에서 일시·장소·회사·질문·운세를 꺼낸다", () => {
    const s = summarizeBriefing(BODY);
    expect(s.title).toBe("데이터 분석가");
    expect(s.when).toBe("12월 22일 (화) 11:00");
    expect(s.format).toBe("대면 면접");
    expect(s.place).toBe("본사 3층 회의실");
    expect(s.company).toBe("예시 회사");
    expect(s.questions).toHaveLength(3);
    expect(s.questions[1]).toContain("장바구니 화면 개선 검증");
    expect(s.advice).toBe("결론부터 또렷하게 말해 보세요.");
  });

  it("모양이 다른 본문은 찾은 것만 채운다", () => {
    const s = summarizeBriefing("면접 잘 보세요");
    expect(s).toMatchObject({ when: null, place: null, company: null, questions: [], advice: null });
    expect(prettyWhen("내일 오전")).toBe("내일 오전");
  });

  it("면접이 잡힌 지원 건은 서류 합격 상태인 것만", () => {
    expect(interviewEvents(state([])).map((e) => e.event_id)).toEqual(["U1-JOB-001-eve"]);
    expect(interviewEvents(state([], "작성 중"))).toEqual([]);
    expect(interviewEvents(null)).toEqual([]);
  });

  it("다시 보내 SILENT가 와도 앞서 만든 브리핑을 보여 준다", () => {
    const briefing = run("r2", "U1-JOB-001-eve", "ACTION", "interview_briefing");
    const ready = run("r3", "U1-JOB-001-eve", "SILENT");
    const other = run("r1", "JOB-001-v1", "ACTION", "resume_revision");
    expect(eveRun(state([ready, briefing, other]))?.id).toBe("r2");
    expect(eveRun(state([ready, other]))?.id).toBe("r3");
    expect(eveRun(state([other]))).toBeUndefined();
  });
});
