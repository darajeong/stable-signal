import { expect, it } from "vitest";
import { buildSeedState, emptyEngineState } from "@/features/agent/seed";
import { latestVersion, makeEvent, processEvent } from "@/features/agent/engine";
import { defaultWatchRules } from "@/features/agent/watch-rules";
import { FIXTURE_CLOCK, seoulDay, shiftDemoDate } from "@/lib/schedule";
import { DISCLOSURES } from "@/mocks/disclosures";
import { useData } from "@/stores/data";

it("사용자별 브라우저 설정으로 마감 1·3·7일과 제외 조건을 적용한다", () => {
  const state = buildSeedState("dara");
  const jobId = "samsung-gbs";
  const version = latestVersion(state, jobId);
  const simulate = (deadlineDays: 0 | 1 | 3 | 7, daysLeft: number, excludedCompanies: string[] = []) =>
    processEvent({ ...state, watchRules: { ...defaultWatchRules, deadlineDays, excludedCompanies } },
      makeEvent("dara", "DEADLINE_CHECK", jobId, version.version, {
        deadlineAsOf: shiftDemoDate(seoulDay(version.deadline), -daysLeft),
      }), FIXTURE_CLOCK);

  expect(simulate(0, 0).decision).toBe("SILENT");
  expect(simulate(1, 2).decision).toBe("SILENT");
  expect(simulate(3, 3).state.notifications[0].kind).toBe("일정");
  expect(simulate(3, 4).decision).toBe("SILENT");
  expect(simulate(7, 5).decision).toBe("ACTION");
  expect(simulate(7, 5, ["samsung"]).reasonCode).toBe("WATCH_EXCLUDED");
  const first = simulate(7, 5);
  const replay = processEvent(first.state, makeEvent("dara", "DEADLINE_CHECK", jobId, version.version, {
    deadlineAsOf: shiftDemoDate(seoulDay(version.deadline), -4),
  }), FIXTURE_CLOCK);
  expect(replay.reasonCode).toBe("DUPLICATE_EVENT");
  expect(replay.state.notifications).toHaveLength(first.state.notifications.length);
  expect(first.state.approvals).toEqual(state.approvals);
});

it("제외 기업과 공시·지원 상태 알림 끄기를 판단에 반영한다", () => {
  const state = emptyEngineState("dara");
  const excluded = processEvent({ ...state, watchRules: { ...defaultWatchRules, excludedCompanies: ["lg"] } },
    makeEvent("dara", "JOB_UPDATED", "lg-tvod", 2));
  expect(excluded.reasonCode).toBe("WATCH_EXCLUDED");
  const disclosure = DISCLOSURES.find(item => item.companyId === "lg")!;
  const muted = processEvent({ ...state, watchRules: { ...defaultWatchRules, disclosures: false } },
    makeEvent("dara", "DISCLOSURE_FILED", "", 0, { disclosureId: disclosure.id }));
  expect(muted.reasonCode).toBe("DISCLOSURE_WATCH_OFF");
  const stage = processEvent({ ...state, watchRules: { ...defaultWatchRules, applicationUpdates: false } },
    makeEvent("dara", "APPLICATION_STATUS_CHANGED", "kakao-dmkt", 2, { toStage: "서류 합격" }));
  expect(stage.reasonCode).toBe("STAGE_WATCH_OFF");
  expect(stage.state.applications.find(app => app.jobId === "kakao-dmkt")?.stage).toBe("서류 합격");
  expect(stage.state.notifications).toHaveLength(0);
});

it("관심 대상과 제외 조건을 현재 프로필에만 저장한다", () => {
  const store = useData.getState;
  store().login("dara", true);
  store().resetUser();
  store().update(current => ({
    monitoredJobs: ["lg-tvod"],
    profile: { ...current.profile, interestCompanies: ["lg"] },
    watchRules: { ...defaultWatchRules, deadlineDays: 7, excludedCompanies: ["samsung"] },
  }));
  store().switchUser("jihoon");
  expect(store().byUser.jihoon.monitoredJobs).toEqual([]);
  expect(store().byUser.jihoon.watchRules).toBeUndefined();
  store().switchUser("dara");
  expect(store().byUser.dara.profile.interestCompanies).toEqual(["lg"]);
  expect(store().byUser.dara.watchRules).toMatchObject({ deadlineDays: 7, excludedCompanies: ["samsung"] });
});
