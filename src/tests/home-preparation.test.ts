import { expect, it } from "vitest";
import { buildSeedState } from "@/features/agent/seed";
import { scheduledInterviews, tomorrowInterviews, upcomingDeadlines } from "@/features/agent/preparation";
import { defaultWatchRules } from "@/features/agent/watch-rules";
import { seoulDay } from "@/lib/schedule";

it("마감 준비는 한국 날짜 기준으로 유효한 준비 건만 선택한다", () => {
  const state = buildSeedState("dara");
  const base = state.applications.find(app => app.jobId === "lg-tvod")!;
  const applications = [
    { ...base, deadline: "2026-12-21T15:59:00Z" },
    { ...base, id: "over", deadline: "2026-12-20T14:59:00Z" },
    { ...base, id: "submitted", deadline: "2026-12-21T15:59:00Z", stage: "지원 완료" as const },
    { ...base, id: "far", deadline: "2026-12-29T15:59:00Z" },
    { ...base, id: "other", userId: "jihoon", deadline: "2026-12-21T15:59:00Z" },
  ];
  const today = seoulDay("2026-12-21T15:03:00Z");
  expect(upcomingDeadlines(applications, "dara", today).map(row => [row.application.id, row.days])).toEqual([[base.id, 0]]);
  expect(upcomingDeadlines(applications, "dara", today, { ...defaultWatchRules, excludedCompanies: ["lg"] })).toEqual([]);
  expect(upcomingDeadlines(applications, "dara", today, { ...defaultWatchRules, deadlineDays: 0 })).toEqual([]);
});

it("내일 면접은 한국의 다음 날 일정만 사용하고 종료된 지원 건을 제외한다", () => {
  const app = buildSeedState("dara").applications[0];
  const entry = { id: "tomorrow", userId: "dara", title: "1차 면접", date: "2027-01-01", kind: "면접" as const };
  const calendar = [
    entry,
    { ...entry, id: "today", date: "2026-12-31" },
    { ...entry, id: "far", date: "2027-01-02" },
    { ...entry, id: "closed", applicationId: app.id },
    { ...entry, id: "other", userId: "jihoon" },
  ];
  expect(tomorrowInterviews(calendar, [{ ...app, stage: "지원 철회" }], "dara", "2026-12-31")).toEqual([entry]);
  expect(tomorrowInterviews(calendar, [], "hyungjun", "2026-12-31")).toEqual([]);
});

it("전날 브리핑 일정은 사용자와 대상 공고가 일치해야 표시된다", () => {
  const { applications, userId } = buildSeedState("dara");
  const lg = applications.find((item) => item.jobId === "lg-tvod")!;
  const samsung = applications.find((item) => item.jobId === "samsung-gbs")!;
  const entry = { id: "lg", userId, title: "1차 면접", date: "2026-12-22", kind: "면접" as const, applicationId: lg.id };
  const entries = [entry, { ...entry, id: "samsung", applicationId: samsung.id },
    { ...entry, id: "unlinked", applicationId: undefined }, { ...entry, id: "other", userId: "jihoon" }];
  expect(scheduledInterviews(entries, applications, userId, lg.jobId, "2026-12-21")).toEqual([entry]);
});
