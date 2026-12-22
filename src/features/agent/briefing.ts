import type { ApprovalRequest, Notification } from "@/types";
import type { EngineState } from "./engine";
import { isSilentRun } from "./silent-activity";
import { approvalForDisplay, notificationHref } from "./inbox";
import { approvalReviewHref } from "./review";

export function unreadNotificationCount(notifications: readonly Notification[]) {
  return notifications.filter(notification => !notification.read).length;
}

/** 종에 띄울 수: 안 읽은 알림 + 알림은 읽었지만 아직 승인하지 않은 결과물. 같은 일은 한 번만 센다 */
export function bellCount(notifications: readonly Notification[], approvals: ApprovalRequest[], awaiting: readonly ApprovalRequest[]) {
  const unread = notifications.filter(notification => !notification.read);
  const shown = new Set(unread.map(notification => notificationHref(notification, { approvals })));
  return unread.length + awaiting.filter(approval => !shown.has(approvalReviewHref(approval.id))).length;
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
