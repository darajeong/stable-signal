import type { Application, CalendarEvent } from "@/types";
import { seoulDaysBetween, shiftDemoDate } from "@/lib/schedule";
import { defaultWatchRules, isWatchExcluded, type WatchRules } from "./watch-rules";

export function upcomingDeadlines(applications: readonly Application[], userId: string, today: string, rules = defaultWatchRules) {
  if (!rules.deadlineDays) return [];
  return applications.flatMap(application => {
    if (application.userId !== userId || (application.stage !== "관심 기업" && application.stage !== "지원 준비") ||
        isWatchExcluded(rules, application.companyId)) return [];
    const days = seoulDaysBetween(today, application.deadline);
    return days >= 0 && days <= rules.deadlineDays ? [{ application, days }] : [];
  }).sort((a, b) => Date.parse(a.application.deadline) - Date.parse(b.application.deadline));
}

export function scheduledInterviews(
  calendar: readonly CalendarEvent[], applications: readonly Application[], userId: string, jobId: string, today: string,
) {
  const ids = new Set(applications.filter((item) => item.userId === userId && item.jobId === jobId &&
    !["불합격", "지원 철회", "입사 확정"].includes(item.stage)).map((item) => item.id));
  return calendar.filter((entry) => entry.userId === userId && entry.kind === "면접" && entry.date >= today &&
    !!entry.applicationId && ids.has(entry.applicationId))
    .sort((a, b) => `${a.date} ${a.time ?? "99:99"}`.localeCompare(`${b.date} ${b.time ?? "99:99"}`));
}

export function tomorrowInterviews(
  calendar: readonly CalendarEvent[], applications: readonly Application[], userId: string, today: string, rules?: WatchRules,
) {
  const tomorrow = shiftDemoDate(today, 1);
  return calendar.filter(entry => {
    if (entry.userId !== userId || entry.kind !== "면접" || entry.date !== tomorrow) return false;
    if (!entry.applicationId) return true;
    const application = applications.find(item => item.id === entry.applicationId && item.userId === userId);
    return !!application && !["불합격", "지원 철회", "입사 확정"].includes(application.stage) && !isWatchExcluded(rules, application.companyId);
  }).sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99"));
}
