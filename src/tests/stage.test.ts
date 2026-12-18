import { describe, expect, it } from "vitest";
import { docPassEvents, summarizePackage } from "@/features/backend/stage";
import type { BackendState } from "@/features/backend/client";

// backend/app/steps/stage.py 템플릿이 만드는 모양 그대로(예시 데이터)
const BODY = `# 면접 준비 패키지: 데이터 분석가 채용

- 면접: 2026-12-23 14:00 · 1차 실무 면접 (화상, 45분)

## 기업·직무 요약
- 회사: 예시 회사
- 필수 요건: "SQL 실무 경험"

## 예상 질문 10개
1. 공고의 "SQL 실무 경험" 요건과 관련해 직접 해 본 일을 말해 주세요.
   - 답변 근거: 예시 문장 [U1/P-03#2]
2. 이 회사와 직무에 지원한 이유는 무엇인가요?
   - 답변 근거: 공고와 내 경력 요약을 바탕으로 답변 준비

## 역질문 3개
1. 입사 후 바로 맡게 될 일이 궁금합니다.
2. 3개월 안에 기대하시는 성과는 무엇인가요?
3. 분석 결과를 의사결정에 반영하는 방식이 궁금합니다.`;

describe("사건 5 면접 패키지 읽기", () => {
  it("제목, 면접 일정, 회사, 예상 질문, 역질문을 꺼낸다", () => {
    const s = summarizePackage(BODY);
    expect(s.title).toBe("데이터 분석가 채용");
    expect(s.interview).toBe("2026-12-23 14:00 · 1차 실무 면접 (화상, 45분)");
    expect(s.company).toBe("예시 회사");
    expect(s.questions).toEqual(['공고의 "SQL 실무 경험" 요건과 관련해 직접 해 본 일을 말해 주세요.', "이 회사와 직무에 지원한 이유는 무엇인가요?"]);
    expect(s.reverse).toHaveLength(3);
  });

  it("형식이 달라도 깨지지 않고 빈 값으로 돌려준다", () => {
    expect(summarizePackage("아무 형식 없는 글")).toEqual({ title: null, interview: null, company: null, questions: [], reverse: [] });
  });

  it("서류 합격 사건만 고른다", () => {
    const state = {
      applications: [], runs: [], outbox: [], runs_used: 0, run_limit: 30, has_model: false,
      events: [
        { event_id: "JOB-001-v1", job_id: "JOB-001", version: 1, source: "replay", received_at: "" },
        { event_id: "U1-JOB-001-docpass", event_type: "STAGE_CHANGED", to: "서류 합격", job_id: "JOB-001", version: 2, source: "replay", received_at: "" },
        { event_id: "U1-JOB-001-eve", event_type: "INTERVIEW_EVE", job_id: "JOB-001", version: 2, source: "replay", received_at: "" },
      ],
    } satisfies BackendState;
    expect(docPassEvents(state).map((e) => e.event_id)).toEqual(["U1-JOB-001-docpass"]);
    expect(docPassEvents(null)).toEqual([]);
  });
});
