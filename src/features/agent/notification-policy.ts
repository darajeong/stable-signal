import type { Decision } from "@/types";

export interface NotificationPolicy {
  settings?: { notifications?: { action?: boolean; hold?: boolean; schedule?: boolean } };
}

export function shouldNotify(state: NotificationPolicy, decision: Decision, scheduled = false) {
  if (decision === "SILENT") return false;
  const settings = state.settings?.notifications;
  return (scheduled ? settings?.schedule : decision === "ACTION" ? settings?.action : settings?.hold) !== false;
}
