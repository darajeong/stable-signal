import { describe, expect, it } from "vitest";
import { monthCells, shiftMonth, to24 } from "@/components/reminders/when-picker";

describe("날짜·시간 고르기", () => {
  it("달력은 일요일부터, 그 달의 날만", () => {
    const cells = monthCells("2026-12"); // 12월 1일은 화요일
    expect(cells.slice(0, 3)).toEqual([null, null, "2026-12-01"]);
    expect(cells.at(-1)).toBe("2026-12-31");
    expect(monthCells("2028-02").at(-1)).toBe("2028-02-29");
  });
  it("해를 넘겨 옮긴다", () => { expect(shiftMonth("2026-12", 1)).toBe("2027-01"); expect(shiftMonth("2027-01", -1)).toBe("2026-12"); });
  it("오전·오후 12시를 맞게 바꾼다", () => expect([to24(12, false), to24(12, true), to24(1, true), to24(17, false)]).toEqual([0, 12, 13, 5]));
});
