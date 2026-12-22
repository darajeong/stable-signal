import { expect, it } from "vitest";
import { emptyEngineState } from "@/features/agent/seed";
import { samsungInitialState } from "@/features/agent/scenarios";
import { makeEvent, processEvent } from "@/features/agent/engine";
import { useData } from "@/stores/data";
import { shouldNotify } from "@/features/agent/notification-policy";

it.each([
  ["lg-tvod", "JOB_UPDATED", 2],
  ["samsung-gbs", "JOB_CREATED", 1],
] as const)("%s 알림을 꺼도 시연 결과와 승인 요청이 남는다", (jobId, kind, version) => {
  const initial = jobId === "lg-tvod" ? emptyEngineState("dara") : samsungInitialState();
  useData.getState().resetUser("dara");
  const settings = useData.getState().byUser.dara.settings;
  const state = { ...initial, settings: { ...settings, notifications: { ...settings.notifications, action: false } } };
  const result = processEvent(state, makeEvent("dara", kind, jobId, version));
  expect(result.decision).toBe("ACTION");
  expect(result.approval?.jobId).toBe(jobId);
  expect(result.run.notified).toBe(false);
  expect(result.state.activities[0]?.notified).toBe(false);
  expect(result.state.notifications).toEqual(initial.notifications);
});

it("일정과 HOLD 알림을 각각 제어하며 SILENT는 발송하지 않는다", () => {
  const state = { settings: { notifications: { hold: false, schedule: false } } };
  expect(shouldNotify(state, "ACTION", true)).toBe(false);
  expect(shouldNotify(state, "ACTION")).toBe(true);
  expect(shouldNotify(state, "HOLD")).toBe(false);
  expect(shouldNotify({}, "SILENT")).toBe(false);
});
