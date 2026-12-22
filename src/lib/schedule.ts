const DAY_MS = 86_400_000;
const SEOUL_OFFSET_MS = 9 * 3_600_000;

export const FIXTURE_DAY = "2026-12-14";
export const FIXTURE_CLOCK = `${FIXTURE_DAY}T08:00:00+09:00`;

export function seoulDay(value: string | Date = new Date()): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? new Date(timestamp + SEOUL_OFFSET_MS).toISOString().slice(0, 10) : "";
}

export function seoulDaysBetween(from: string | Date, to: string | Date) {
  return (Date.parse(seoulDay(to)) - Date.parse(seoulDay(from))) / DAY_MS;
}

export function shiftDemoDate(value: string, days: number): string {
  const dateOnly = value.length === 10;
  const shifted = new Date(Date.parse(value) + days * DAY_MS).toISOString();
  return dateOnly ? shifted.slice(0, 10) : shifted;
}
