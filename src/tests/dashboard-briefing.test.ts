import { expect, it } from "vitest";
import { briefingItems, unreadNotificationCount } from "@/features/agent/briefing";
import { buildSeedState } from "@/features/agent/seed";
import { FIXTURE_CLOCK } from "@/lib/schedule";

it("검토 대기, 보류, 읽지 않은 알림을 다른 기준으로 집계한다", () => {
  const state = buildSeedState("dara");
  const now = Date.parse(FIXTURE_CLOCK);
  const [pending, expired, later] = state.approvals;
  const hold = state.runs.find(run => run.decision === "HOLD")!;
  const result = briefingItems({
    approvals: [
      pending,
      { ...expired, expiresAt: FIXTURE_CLOCK },
      { ...later, status: "나중에" },
    ],
    runs: [{ ...hold, id: "latest" }, ...state.runs],
  }, now);

  expect(result.awaitingReview.map(approval => approval.id)).toEqual([pending.id]);
  expect(result.needsAttention.map(run => run.id)).toContain("latest");
  expect(result.needsAttention.map(run => run.id)).not.toContain(hold.id);
  expect(result.silentCount).toBeGreaterThan(0);
  const count = unreadNotificationCount(state.notifications);
  expect(count).toBeGreaterThan(0);
  expect(unreadNotificationCount(state.notifications.map(notification => ({ ...notification, read: true })))).toBe(0);
});

it("추가 작업이 없는 사용자는 브리핑에 검토나 확인 건수를 만들지 않는다", () => {
  const state = buildSeedState("jihoon");
  const result = briefingItems(state, Date.parse(FIXTURE_CLOCK));
  expect(result.awaitingReview).toHaveLength(0);
  expect(result.needsAttention).toHaveLength(0);
  expect(result.silentCount).toBe(2);
  expect(unreadNotificationCount(state.notifications)).toBe(0);
});
