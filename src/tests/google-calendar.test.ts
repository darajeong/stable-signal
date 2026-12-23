import { describe, expect, it } from "vitest";
import { calendarConflicts } from "@/features/agent/calendar";
import { googleItems, pullChanges, type GoogleEvent } from "@/features/backend/google-calendar";
import type { CalendarEvent } from "@/types";

const g = (over: Partial<GoogleEvent>): GoogleEvent => ({ id: "g1", title: "치과", link: "", day: "2026-12-26", until: "2026-12-26", at: "10:30", minutes: 45, ...over });
const mine = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({ id: "c1", userId: "dara", title: "CJ ENM 2차 면접", date: "2026-12-26", time: "10:00", durationMinutes: 60, kind: "면접", ...over });

describe("홈 캘린더와 구글 캘린더", () => {
  it("여러 날 일정은 보고 있는 기간 안에서 날마다 하나씩 보인다", () => {
    const items = googleItems([g({ day: "2026-12-30", until: "2027-01-03", at: null, minutes: null })], [], "dara", "2026-11-29", "2027-01-02");
    expect(items.map((x) => x.date)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(new Set(items.map((x) => x.id)).size).toBe(4);
  });
  it("우리 화면에서 넣은 일정은 두 번 보이지 않는다", () => {
    expect(googleItems([g({}), g({ id: "g2" })], [mine({ googleId: "g1" })], "dara", "2026-12-01", "2026-12-31").map((x) => x.id)).toEqual(["google:g2:2026-12-26"]);
  });
  it("면접과 겹치는 구글 일정을 알려 준다", () => {
    const items = googleItems([g({})], [], "dara", "2026-12-01", "2026-12-31");
    expect(calendarConflicts(mine(), items).map((x) => x.title)).toEqual(["치과"]);
  });
  it("구글에서 옮긴 일정만 따라 바꾸고, 바뀐 것이 없으면 그대로 둔다", () => {
    const list = [mine({ googleId: "g1", memo: "명함" }), mine({ id: "c2" })];
    expect(pullChanges(list, [g({ title: "CJ ENM 2차 면접", day: "2026-12-27", at: "14:00", minutes: 60 })])).toEqual([{ ...list[0], date: "2026-12-27", time: "14:00" }, list[1]]);
    expect(pullChanges(list, [g({ title: "CJ ENM 2차 면접", at: "10:00", minutes: 60 })])).toBe(list);
    expect(pullChanges(list, [])).toBe(list);
  });
});
