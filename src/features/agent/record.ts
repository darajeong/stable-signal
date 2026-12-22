import type { ActivityLog, AgentRun, AgentStep, ApprovalRequest, Decision, JobEvent, Notification } from "@/types";

/* ─────────────────────────────────────────────
   실행 기록 공통 도구
   - engine.ts(공고 사건)와 signals.ts(재도전·공시·일관성·숨은 강점)가 함께 쓴다
   - 순수 함수: 상태를 받아 새 배열을 돌려준다
   ───────────────────────────────────────────── */

export const DECISION_COPY: Record<Decision, string> = {
  ACTION: "검토할 작업이 있어요.",
  SILENT: "추가로 필요한 작업이 없어요.",
  HOLD: "확인이 필요한 정보가 있어요.",
};

let counter = 0;
export const rid = (p: string) => `${p}_${Date.now().toString(36)}${(++counter).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** 실행 단계 하나 만들기 */
export function step(
  agent: AgentStep["agent"], label: string, doneLabel: string, ms: number, sources: string[], tools: AgentStep["tools"], artifact?: AgentStep["artifact"],
): AgentStep {
  return { id: rid("st"), agent, label, doneLabel, status: "완료", durationMs: ms, sources, tools, artifact };
}

/** 문자열 해시 (중복 사건 판별용, 보안 용도 아님) */
export function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

import { shouldNotify, type NotificationPolicy } from "./notification-policy";

export interface RecordState extends NotificationPolicy {
  userId: string;
  runs: AgentRun[];
  activities: ActivityLog[];
  notifications: Notification[];
}

export interface RecordArgs {
  event: JobEvent;
  decision: Decision;
  reasonCode: string;
  reason: string;
  title: string;
  jobId?: string;
  applicationId?: string;
  steps: AgentStep[];
  approval?: ApprovalRequest;
  notifyTitle: string;
  /** HOLD일 때 알림을 눌러 이동할 곳 (ACTION은 승인 요청으로 이동) */
  holdHref?: string;
  evidenceRetries?: number;
  nowIso: string;
}

/** 실행 기록 + 활동 기록 + (SILENT가 아니면) 알림을 남긴다 */
export function recordOutcome<S extends RecordState>(state: S, a: RecordArgs): { state: S; run: AgentRun } {
  const notified = shouldNotify(state, a.decision);
  const run: AgentRun = {
    id: rid("run"), userId: state.userId, eventId: a.event.id, jobId: a.jobId, applicationId: a.applicationId,
    title: a.title, decision: a.decision, reasonCode: a.reasonCode, reason: a.reason,
    status: a.decision === "ACTION" ? "완료" : a.decision === "HOLD" ? "보류" : "종료(무알림)",
    createdAt: a.nowIso, finishedAt: a.nowIso, evidenceRetries: a.evidenceRetries ?? 0,
    notified, simulated: true, approvalId: a.approval?.id, steps: a.steps,
    outputs: a.approval ? [{ name: a.approval.output, kind: a.approval.kind, href: `/inbox?tab=approvals&focus=${a.approval.id}` }] : [],
  };
  if (a.approval) a.approval.runId = run.id;
  const activity: ActivityLog = { id: rid("act"), userId: state.userId, at: a.nowIso, decision: a.decision, title: a.title, detail: a.reason, code: a.reasonCode, runId: run.id, jobId: a.jobId, notified };
  const notifications = !notified || a.decision === "SILENT" ? state.notifications : [{
    id: rid("ntf"), userId: state.userId, at: a.nowIso, title: `${a.notifyTitle} · ${DECISION_COPY[a.decision]}`, body: a.reason,
    href: a.decision === "ACTION" && a.approval ? `/inbox?tab=approvals&focus=${a.approval.id}` : a.holdHref ?? `/inbox?tab=activity&run=${run.id}`, read: false, kind: a.decision,
  } as Notification, ...state.notifications];
  return { state: { ...state, runs: [run, ...state.runs], activities: [activity, ...state.activities], notifications }, run };
}
