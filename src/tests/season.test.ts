import { describe, expect, it } from "vitest";
import { seasonOf } from "@/lib/season";

const at = (kst: string) => seasonOf(Date.parse(`${kst}+09:00`));

describe("첫 화면 계절", () => {
  it.each([
    ["2026-12-01T00:00:00", "winter"], ["2027-01-15T12:00:00", "winter"], ["2027-02-28T23:59:59", "winter"],
    ["2027-03-01T00:00:00", "spring"], ["2027-05-31T23:59:59", "spring"],
    ["2027-06-01T00:00:00", "summer"], ["2027-08-31T23:59:59", "summer"],
    ["2027-09-01T00:00:00", "autumn"], ["2027-11-30T23:59:59", "autumn"], ["2027-12-01T00:00:00", "winter"],
    ["2028-02-29T23:59:59", "winter"], ["2030-04-10T09:00:00", "spring"],
  ])("한국 시각 %s → %s", (kst, season) => expect(at(kst)).toBe(season));
});
