import { expect, it } from "vitest";
import { buildSeedState } from "@/features/agent/seed";
import { latestVersion } from "@/features/agent/engine";
import { recommendJobs, requirementGap } from "@/features/job-recommendations";
import { defaultWatchRules } from "@/features/agent/watch-rules";
import { FIXTURE_CLOCK } from "@/lib/schedule";
import { useData } from "@/stores/data";

it("추천은 현재 공고 버전을 쓰고 마감·제외·지원 완료 공고를 거른다", () => {
  const state = buildSeedState("dara");
  const now = Date.parse(FIXTURE_CLOCK);
  const initial = recommendJobs(state, now, 100);
  expect(initial.length).toBeGreaterThan(3);
  const [hidden, closed, applied] = initial;
  const closedVersion = { ...closed.version, deadline: FIXTURE_CLOCK };
  const updated = recommendJobs({
    ...state,
    watchRules: { ...defaultWatchRules, excludedCompanies: ["naver"] },
    excludedRecommendationJobs: [hidden.job.id],
    jobVersions: { ...state.jobVersions, [closed.job.id]: [closedVersion] },
    applications: [...state.applications, { ...state.applications[0], stage: "지원 완료", jobId: applied.job.id }],
  }, now, 100);
  expect(updated.some(row => row.job.companyId === "naver")).toBe(false);
  expect(updated.map(row => row.job.id)).not.toContain(hidden.job.id);
  expect(updated.map(row => row.job.id)).not.toContain(closed.job.id);
  expect(updated.map(row => row.job.id)).not.toContain(applied.job.id);
  expect(initial.every(row => row.version === latestVersion(state, row.job.id))).toBe(true);
  expect(initial.some(row => row.match.required.some(requirement => requirement.evidence.length))).toBe(true);
  expect(initial.some(row => row.match.required.some(requirement => requirementGap(requirement, state.projects)))).toBe(true);
});

it("추천 제외와 즐겨찾기는 별도로 저장하고 다른 사용자의 추천에 영향을 주지 않는다", () => {
  const store = useData.getState;
  store().login("dara", true);
  store().resetUser();
  store().update(current => ({ favoriteJobs: [...current.favoriteJobs, "test-job"], excludedRecommendationJobs: ["test-job"] }));
  store().switchUser("jihoon");
  expect(store().byUser.jihoon.excludedRecommendationJobs ?? []).toEqual([]);
  expect(store().byUser.jihoon.favoriteJobs).not.toContain("test-job");
  store().switchUser("dara");
  store().update(() => ({ excludedRecommendationJobs: [] }));
  expect(store().byUser.dara.favoriteJobs).toContain("test-job");
});
