import type { CalendarEvent } from "@/types";
import { shiftDemoDate } from "@/lib/schedule";

export function sortCalendar(events: readonly CalendarEvent[]) {
  return [...events].sort((a, b) => a.date.localeCompare(b.date) || (a.time || "99:99").localeCompare(b.time || "99:99") || a.title.localeCompare(b.title, "ko"));
}

export function upcomingCalendar(events: readonly CalendarEvent[], today: string) {
  const last = shiftDemoDate(today, 7);
  return sortCalendar(events.filter(event => event.date >= today && event.date <= last));
}

function slot(event: CalendarEvent) {
  if (!event.time) return;
  const start = Date.parse(`${event.date}T${event.time}:00+09:00`);
  if (!Number.isFinite(start)) return;
  return { start, end: start + (event.durationMinutes || 0) * 60_000 };
}

export function calendarConflicts(event: CalendarEvent, events: readonly CalendarEvent[]) {
  const first = slot(event);
  if (!first) return [];
  return sortCalendar(events.filter(other => {
    if (other.id === event.id || other.userId !== event.userId) return false;
    const second = slot(other);
    if (!second) return false;
    return first.start === second.start || (first.start < second.end && second.start < first.end);
  }));
}
