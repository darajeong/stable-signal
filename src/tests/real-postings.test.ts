import { describe, expect, it } from "vitest";
import type { BackendRun, BackendState, RealPosting } from "@/features/backend/client";
import { realPostingOf, realRunOf, runTitle } from "@/features/backend/real-postings";

const posting: RealPosting = { job_id: "R-1", version: 2, event_id: "R-1-v2", source: "real", company: "쿠팡", title: "분석가", url: "https://www.coupang.jobs/kr/jobs/7/?gh_jid=7", received_at: "", status: "작성 중" };
const run = (id: string, job_id: string, reason_code: string) => ({ id, job_id, event_id: `${job_id}-v1`, result: { decision: { reason_code } } }) as unknown as BackendRun;
const state = { real_postings: [posting], runs: [run("c", "R-1", "DUPLICATE_EVENT"), run("b", "JOB-010", "x"), run("a", "R-1", "MATERIAL_CHANGE")] } as unknown as BackendState;

describe("실제 공고 맡기기", () => {
  it("주소 모양이 달라도 보드와 번호가 같으면 같은 공고다", () => {
    expect(realPostingOf(state, "https://boards.greenhouse.io/coupang/jobs/7?gh_src=x")).toBe(posting);
    expect(realPostingOf(state, "https://boards.greenhouse.io/coupang/jobs/8")).toBeUndefined();
    expect(realPostingOf(state, "https://www.saramin.co.kr/1")).toBeUndefined();
  });
  it("같은 버전을 다시 보내 조용히 넘어간 기록 대신 판단한 기록을 보여 준다", () => {
    expect(realRunOf(state, posting)?.id).toBe("a");
    expect(realRunOf(state, undefined)).toBeUndefined();
  });
  it("실행 이름은 회사와 공고 제목이고, 옛 서버(목록 없음)에서는 번호다", () => {
    expect(runTitle(state, state.runs[0])).toBe("쿠팡 · 분석가");
    expect(runTitle(state, state.runs[1])).toBe("LG전자 새 공고가 올라왔어요");
    expect(runTitle({ runs: [] } as unknown as BackendState, state.runs[0])).toBe("R-1-v1");
  });
});
