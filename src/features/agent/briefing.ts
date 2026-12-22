import type { Notification } from "@/types";
import type { EngineState } from "./engine";
import { isSilentRun } from "./silent-activity";
import { approvalForDisplay } from "./inbox";

export function unreadNotificationCount(notifications: readonly Notification[]) {
  return notifications.filter(notification => !notification.read).length;
}

export function briefingItems({ approvals, runs, knownVersions = {} }: Pick<EngineState, "approvals" | "runs"> & Partial<Pick<EngineState, "knownVersions">>, now = Date.now()) {
  const approvalRuns = new Set(approvals.map(approval => approval.runId));
  const seen = new Set<string>();
  const needsAttention = runs.filter(run => {
    if (run.decision !== "HOLD" || approvalRuns.has(run.id)) return false;
    const key = JSON.stringify([run.jobId, run.title.split(" · ")[0]]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    awaitingReview: approvals.filter(approval => approvalForDisplay(approval, knownVersions, now).status === "대기"),
    needsAttention,
    silentCount: runs.filter(isSilentRun).length,
  };
}
