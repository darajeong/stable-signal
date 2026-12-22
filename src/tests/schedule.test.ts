import { afterEach, describe, expect, it, vi } from "vitest";
import { useData } from "@/stores/data";
import { FIXTURE_CLOCK, seoulDay } from "@/lib/schedule";
import { dday } from "@/lib/utils";
import { JOBS } from "@/mocks/jobs";
import { approvalStatusAt } from "@/features/agent/engine";
import { SCENARIOS, runScenario } from "@/features/agent/scenarios";

afterEach(() => vi.useRealTimers());

describe("일반 일정과 검증 시각", () => {
  it("UTC와 한국의 날짜가 다를 때 한국 자정으로 마감일을 계산한다", () => {
    const now = new Date("2027-03-03T15:01:00Z");
    expect(seoulDay(now)).toBe("2027-03-04");
    expect(dday("2027-03-04", now)).toBe("D-Day");
    expect(dday("2027-03-04T15:00:00Z", now)).toBe("D-1");
  });

  it("초기화한 날짜에 따라 일반 일정만 이동하고 승인 시각은 실제 경과 시간을 따른다", () => {
    vi.useFakeTimers();
    useData.getState().login("dara", true);
    const reset = (now: string) => {
      vi.setSystemTime(new Date(now));
      useData.getState().resetUser();
      return useData.getState().byUser.dara;
    };
    const first = reset("2027-03-03T15:01:00Z");
    const next = reset("2027-03-04T15:01:00Z");
    expect(first.scheduleDay).toBe("2027-03-04");
    expect(first.calendar.find(c => c.id === "c1")?.date).toBe("2027-03-09");
    expect(next.calendar.find(c => c.id === "c1")?.date).toBe("2027-03-10");
    expect(next.jobVersions["kakao-dmkt"][0].deadline).not.toBe(first.jobVersions["kakao-dmkt"][0].deadline);
    for (const id of ["lg-tvod", "samsung-gbs", "naver-ai-svc"]) {
      expect(next.jobVersions[id]).toEqual(JOBS.find(j => j.id === id)?.versions);
    }
    const request = next.approvals.find(a => a.jobId === "lg-tvod")!;
    expect(Date.parse(request.expiresAt) - Date.parse(request.createdAt)).toBe(7 * 86_400_000);
    expect(approvalStatusAt(request)).toBe("대기");
    expect(approvalStatusAt(request, Date.parse(request.expiresAt))).toBe("만료");
    const scenario = runScenario(SCENARIOS[0]);
    expect(scenario.state.runs[0].createdAt).toBe(FIXTURE_CLOCK);
  });
});
