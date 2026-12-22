import { expect, it } from "vitest";
import { approve, latestVersion, makeEvent, processEvent, reject, snooze } from "@/features/agent/engine";
import { buildSeedState } from "@/features/agent/seed";
import { FIXTURE_CLOCK } from "@/lib/schedule";

function seededRequest(jobId: string) {
  const state = buildSeedState("dara");
  return { state, request: state.approvals.find(approval => approval.jobId === jobId)! };
}

it.each(["lg-tvod", "samsung-gbs"])("%s의 나중에 확인·승인·중복 실행을 구분한다", jobId => {
  const { state, request } = seededRequest(jobId);
  const deferred = snooze(state, request.id, FIXTURE_CLOCK);
  expect(deferred.approvals.find(a => a.id === request.id)?.status).toBe("나중에");
  expect(deferred.outbox).toHaveLength(0);
  const first = approve(deferred, request.id, FIXTURE_CLOCK);
  const second = approve(first.state, request.id, FIXTURE_CLOCK);
  expect(first.outboxCreated).toBe(true);
  expect(second.code).toBe("ALREADY_DECIDED");
  expect(second.outboxCreated).toBe(false);
  expect(second.state.outbox.filter(item => item.approvalId === request.id)).toHaveLength(1);
});

it.each(["lg-tvod", "samsung-gbs"])("%s의 거절·만료·정정 이후 발송을 차단한다", jobId => {
  const { state, request } = seededRequest(jobId);
  const rejected = reject(state, request.id, FIXTURE_CLOCK);
  const declined = approve(rejected.state, request.id, FIXTURE_CLOCK);
  expect(declined.code).toBe("REJECTED_FINAL");
  expect(declined.state.outbox).toHaveLength(0);
  const atExpiry = approve(state, request.id, request.expiresAt);
  expect(atExpiry.code).toBe("EXPIRED");
  expect(atExpiry.state.outbox).toHaveLength(0);
  expect(snooze(state, request.id, request.expiresAt).approvals.find(a => a.id === request.id)?.status).toBe("만료");
  expect(reject(state, request.id, request.expiresAt).ok).toBe(false);

  const later = snooze(state, request.id, FIXTURE_CLOCK);
  const previous = latestVersion(later, jobId);
  const corrected = { ...previous, id: `${jobId}-v3`, version: 3, documents: undefined };
  const next = processEvent(later, makeEvent("dara", "JOB_UPDATED", jobId, 3, { version: corrected }), FIXTURE_CLOCK);
  expect(next.decision).toBe("HOLD");
  expect(next.invalidated).toContain(request.id);
  expect(next.state.approvals.find(a => a.id === request.id)?.status).toBe("무효화");
  const stale = approve(next.state, request.id, FIXTURE_CLOCK);
  expect(stale.code).toBe("INVALIDATED_BY_NEW_VERSION");
  expect(stale.state.outbox).toHaveLength(0);
});
