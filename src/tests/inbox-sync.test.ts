import { expect, it } from "vitest";
import { buildSeedState } from "@/features/agent/seed";
import { approve, latestVersion, makeEvent, processEvent, reject } from "@/features/agent/engine";
import { approvalForDisplay, notificationHref, outboxHref, simulationOutbox } from "@/features/agent/inbox";
import { briefingItems, unreadNotificationCount } from "@/features/agent/briefing";
import { FIXTURE_CLOCK } from "@/lib/schedule";

it.each(["lg-tvod", "samsung-gbs"])("%s 알림, 검토 상태, 홈 집계, 모의 기록을 같은 요청에 연결한다", jobId => {
  const state = buildSeedState("dara");
  const now = Date.parse(FIXTURE_CLOCK);
  const request = state.approvals.find(item => item.jobId === jobId)!;
  const alert = state.notifications.find(item => item.href?.includes(request.id))!;
  expect(notificationHref(alert, state)).toContain(`focus=${request.id}&review=1`);
  expect(notificationHref({ ...alert, href: "/inbox?tab=approvals" }, state)).toBe(notificationHref(alert, state));
  const notifications = state.notifications.map(item => item.id === alert.id ? { ...item, read: true } : item);
  expect(unreadNotificationCount(notifications)).toBe(unreadNotificationCount(state.notifications) - Number(!alert.read));

  const approved = approve(state, request.id, FIXTURE_CLOCK).state;
  const rows = simulationOutbox(approved.outbox);
  expect(rows).toHaveLength(1);
  expect(rows[0].approvalId).toBe(request.id);
  expect(outboxHref(request.id)).toBe(`${notificationHref(alert, state)}#sent-record`);
  expect(simulationOutbox([...rows, { ...rows[0], idempotencyKey: "backend:run" }])).toEqual(rows);
  expect(briefingItems(approved, now).awaitingReview).toHaveLength(briefingItems(state, now).awaitingReview.length - 1);
  expect(reject(state, request.id, FIXTURE_CLOCK).state.outbox).toHaveLength(0);

  const old = latestVersion(state, jobId);
  const next = processEvent(state, makeEvent("dara", "JOB_UPDATED", jobId, 3, {
    version: { ...old, id: `${jobId}-v3`, version: 3, documents: undefined },
  }), FIXTURE_CLOCK).state;
  expect(next.approvals.find(item => item.id === request.id)?.status).toBe("무효화");
  expect(approvalForDisplay(request, state.knownVersions, Date.parse(request.expiresAt)).status).toBe("만료");
});
