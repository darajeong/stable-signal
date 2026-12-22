import type { AgentRun } from "@/types";

export const silentReasons = [
  { id: "duplicate", label: "중복·이전 버전", codes: ["DUPLICATE_EVENT", "STALE_VERSION", "SIGNAL_DUPLICATE"] },
  { id: "irrelevant", label: "내 조건과 무관", codes: ["NOT_RELEVANT", "PREF_LOCATION", "PREF_WORKSTYLE", "PREF_COMPANY_SIZE", "DISCLOSURE_UNRELATED", "DISCLOSURE_NOT_APPLIED", "MARKET_NOT_IN_CAREER"] },
  { id: "resolved", label: "이미 해결·문제 없음", codes: ["ALREADY_APPLIED", "DEADLINE_SUBMITTED", "CONSISTENCY_OK", "INTERVIEW_BRIEFING_READY", "INTERVIEW_PACKAGE_READY", "MARKET_ALREADY_FRONT"] },
  { id: "withdrawn", label: "지원 포기", codes: ["APPLICATION_WITHDRAWN"] },
  { id: "settings", label: "알림 설정으로 제외", codes: ["WATCH_EXCLUDED", "DISCLOSURE_WATCH_OFF", "STAGE_WATCH_OFF", "DEADLINE_WATCH_OFF"] },
  { id: "other", label: "그 외", codes: [] },
] as const;

export type SilentReason = (typeof silentReasons)[number]["id"];

export function isSilentRun(run: AgentRun) {
  return run.decision === "SILENT" && !run.notified;
}

export function silentReasonOf(run: AgentRun): SilentReason | undefined {
  if (!isSilentRun(run)) return undefined;
  return silentReasons.find(reason => (reason.codes as readonly string[]).includes(run.reasonCode))?.id ?? "other";
}

export function silentReasonCounts(runs: readonly AgentRun[]) {
  const counts: Record<SilentReason, number> = { duplicate: 0, irrelevant: 0, resolved: 0, withdrawn: 0, settings: 0, other: 0 };
  for (const run of runs) {
    const reason = silentReasonOf(run);
    if (reason) counts[reason]++;
  }
  return counts;
}

export const silentActivityHref = (reason?: SilentReason) =>
  `/inbox?tab=activity&filter=silent${reason ? `&reason=${reason}` : ""}`;
