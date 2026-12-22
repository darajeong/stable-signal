import { expect, it } from "vitest";
import { buildSeedState, emptyEngineState } from "@/features/agent/seed";
import { makeEvent, processEvent } from "@/features/agent/engine";
import { silentReasonCounts, silentReasonOf } from "@/features/agent/silent-activity";
import { briefingItems, unreadNotificationCount } from "@/features/agent/briefing";
import { FIXTURE_CLOCK } from "@/lib/schedule";

it("중복·무관·해결·지원 포기는 실행만 하나씩 남기고 알림과 배지를 유지한다", () => {
  const dara = buildSeedState("dara");
  const jihoon = emptyEngineState("jihoon");
  const snapshot = { id: "doc-a", title: "원문", html: "<p>테스트 자료</p>" };
  const cases = [
    { state: dara, category: "duplicate", event: makeEvent("dara", "JOB_UPDATED", "lg-tvod", 2) },
    { state: emptyEngineState("dara"), category: "irrelevant", event: makeEvent("dara", "JOB_UPDATED", "toss-digital-mkt", 1) },
    { state: dara, category: "resolved", event: makeEvent("dara", "RESUME_SAVED", "", 0, {
      resumeId: snapshot.id, resumes: [snapshot, { ...snapshot, id: "doc-b", title: "비교본" }],
    }) },
    { state: jihoon, category: "withdrawn", event: makeEvent("jihoon", "JOB_UPDATED", "lg-tvod", 2) },
  ] as const;
  const runs = cases.map(({ state, event, category }) => {
    const result = processEvent(state, event, FIXTURE_CLOCK);
    expect(result.decision).toBe("SILENT");
    expect(result.run.notified).toBe(false);
    expect(silentReasonOf(result.run)).toBe(category);
    expect(result.state.activities).toHaveLength(state.activities.length + 1);
    expect(result.state.activities[0]).toMatchObject({ runId: result.run.id, notified: false });
    expect(result.state.notifications).toEqual(state.notifications);
    expect(result.state.outbox).toEqual(state.outbox);
    expect(unreadNotificationCount(result.state.notifications)).toBe(unreadNotificationCount(state.notifications));
    expect(briefingItems(result.state).silentCount).toBe(briefingItems(state).silentCount + 1);
    return result.run;
  });
  expect(silentReasonCounts(runs)).toMatchObject({ duplicate: 1, irrelevant: 1, resolved: 1, withdrawn: 1 });
  expect(silentReasonOf({ ...runs[0], decision: "ACTION" })).toBeUndefined();
});
