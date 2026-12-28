import type { ApprovalRequest, Notification, OutboxMessage } from "@/types";
import { approvalStatusAt, type EngineState } from "./engine";
import { approvalReviewHref } from "./review";

export function approvalForDisplay(approval: ApprovalRequest, knownVersions: EngineState["knownVersions"], now: number) {
  const undecided = approval.status === "대기" || approval.status === "나중에";
  const status = undecided && (knownVersions[approval.jobId] ?? approval.jobVersion) > approval.jobVersion
    ? "무효화"
    : approvalStatusAt(approval, now);
  return status === approval.status ? approval : { ...approval, status };
}

export function simulationOutbox(rows: readonly OutboxMessage[]) {
  return rows.filter(row => !row.idempotencyKey.startsWith("backend:"));
}

/** 승인하고 남긴 기록은 그 요청의 검토 패널 안에 있다 */
export const outboxHref = (approvalId: string) => `${approvalReviewHref(approvalId)}#sent-record`;

export function notificationHref(
  notification: Notification,
  { approvals }: Pick<EngineState, "approvals">,
) {
  const href = notification.href;
  if (!href?.startsWith("/inbox?") || notification.kind !== "ACTION") return href;
  const params = new URLSearchParams(href.slice("/inbox?".length));
  if (params.get("tab") !== "approvals") return href;
  const focus = params.get("focus");
  if (focus) return approvals.some(item => item.id === focus) ? approvalReviewHref(focus) : href;

  // 구버전 알림에는 요청 ID가 없다. 같은 사용자·기업·시각이 유일할 때만 연결한다.
  const company = notification.title.split(" · ")[0];
  const matches = approvals.filter(item => item.userId === notification.userId &&
    item.createdAt === notification.at && item.title.split(" · ")[0] === company);
  return matches.length === 1 ? approvalReviewHref(matches[0].id) : href;
}
