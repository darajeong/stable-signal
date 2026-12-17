import { describe, expect, it } from "vitest";
import { consistencyItems, savedEvents, savedRun } from "@/features/backend/consistency";
import { latestWithDraft } from "@/features/backend/use-backend";
import type { BackendRun, BackendState } from "@/features/backend/client";

function run(id: string, event_id: string, event_type: string, files?: Record<string, string>): BackendRun {
  return {
    id, user_id: "U1", job_id: "JOB-003", version: 1, event_id, application_status: "작성 중", status: "승인 대기", created_at: "",
    result: {
      event_type,
      decision: { action: "ACTION", rule: 7, reason: "", reason_code: "X" },
      draft: { kind: "resume_revision", made_by: "template", recipient: "u1@example.com", subject: "", body: "", files },
    },
  };
}

function state(runs: BackendRun[]): BackendState {
  return {
    applications: [], outbox: [], runs_used: 0, run_limit: 30, has_model: false, runs,
    events: [
      { event_id: "JOB-001-v1", job_id: "JOB-001", version: 1, source: "replay", received_at: "" },
      { event_id: "U1-JOB-003-resume", event_type: "RESUME_SAVED", job_id: "JOB-003", version: 1, source: "replay", received_at: "" },
      { event_id: "U1-JOB-001-resume", event_type: "RESUME_SAVED", job_id: "JOB-001", version: 1, source: "replay", received_at: "" },
    ],
  };
}

// backend/app/steps/consistency.py가 /work/consistency.json에 남기는 모양(예시 값)
const ITEMS = [{
  project: "예시 프로젝트", docs: ["JOB-003", "JOB-001"], values: { "JOB-003": ["30%"], "JOB-001": ["25%"] },
  source: [{ ref: "U1/P-01#2", title: "예시 프로젝트", text: "전환율 25% 개선" }],
  fix_doc: "JOB-003", before: "전환율 30% 개선", after: "전환율 25% 개선", right: ["25%"], wrong: ["30%"],
}];

describe("사건 6 실제 백엔드 도우미", () => {
  it("저장 사건만 고른다", () => {
    expect(savedEvents(state([])).map((e) => e.event_id)).toEqual(["U1-JOB-003-resume", "U1-JOB-001-resume"]);
    expect(savedEvents(null)).toEqual([]);
  });

  it("같은 사건의 가장 최근 실행을 고른다 (runs는 최신이 앞)", () => {
    const s = state([run("r3", "U1-JOB-001-resume", "RESUME_SAVED"), run("r2", "U1-JOB-003-resume", "RESUME_SAVED"), run("r1", "U1-JOB-003-resume", "RESUME_SAVED")]);
    expect(savedRun(s, "U1-JOB-003-resume")?.id).toBe("r2");
    expect(savedRun(s, "없는 사건")).toBeUndefined();
  });

  it("수정안 파일에서 다르게 적힌 프로젝트를 꺼내고, 없거나 깨져 있으면 빈 목록", () => {
    expect(consistencyItems(run("r", "e", "RESUME_SAVED", { "/work/consistency.json": JSON.stringify(ITEMS) }))[0].after).toBe("전환율 25% 개선");
    expect(consistencyItems(run("r", "e", "RESUME_SAVED", { "/work/consistency.json": "{깨진" }))).toEqual([]);
    expect(consistencyItems(run("r", "e", "RESUME_SAVED"))).toEqual([]);
    expect(consistencyItems(undefined)).toEqual([]);
  });

  it("공고 결과 카드는 사건 3·5·6·8 결과물을 건너뛰고 최근 공고 결과물을 고른다", () => {
    const s = state([run("eve", "JOB-001-eve", "INTERVIEW_EVE"), run("save", "U1-JOB-003-resume", "RESUME_SAVED"), run("post", "JOB-001-v1", "NEW_POSTING")]);
    expect(latestWithDraft(s)?.id).toBe("post");
    const old = run("old", "JOB-001-v1", "NEW_POSTING");
    delete old.result.event_type; // 예전 실행 기록에는 사건 종류가 없을 수 있다
    expect(latestWithDraft(state([run("save", "U1-JOB-003-resume", "RESUME_SAVED"), old]))?.id).toBe("old");
  });
});
