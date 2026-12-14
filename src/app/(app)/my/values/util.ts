export { cn } from "@/lib/utils";
export function differenceInDaysSafe() {
  const start = new Date("2026-01-01T00:00:00+09:00").getTime();
  return Math.max(0, Math.floor((Date.now() - start) / 86400000));
}
