import type { CalendarEvent } from "@/types";
import { shiftDemoDate } from "@/lib/schedule";

type Slot = Pick<CalendarEvent, "id" | "userId" | "title" | "date" | "time" | "durationMinutes">;

export function sortCalendar<T extends Slot>(events: readonly T[]) {
  return [...events].sort((a, b) => a.date.localeCompare(b.date) || (a.time || "99:99").localeCompare(b.time || "99:99") || a.title.localeCompare(b.title, "ko"));
}

export function upcomingCalendar<T extends Slot>(events: readonly T[], today: string) {
  const last = shiftDemoDate(today, 7);
  return sortCalendar(events.filter(event => event.date >= today && event.date <= last));
}

function slot(event: Slot) {
  if (!event.time) return;
  const start = Date.parse(`${event.date}T${event.time}:00+09:00`);
  if (!Number.isFinite(start)) return;
  return { start, end: start + (event.durationMinutes || 0) * 60_000 };
}

export function calendarConflicts<T extends Slot>(event: Slot, events: readonly T[]): T[] {
  const first = slot(event);
  if (!first) return [];
  return sortCalendar(events.filter(other => {
    if (other.id === event.id || other.userId !== event.userId) return false;
    const second = slot(other);
    if (!second) return false;
    return first.start === second.start || (first.start < second.end && second.start < first.end);
  }));
}
