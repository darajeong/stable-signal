import { describe, expect, it } from "vitest";
import { clockLabel, monthCells, shiftMonth, timeOptions } from "@/components/reminders/when-picker";

describe("날짜·시간 고르기", () => {
  it("달력은 일요일부터, 그 달의 날만", () => {
    const cells = monthCells("2026-12"); // 12월 1일은 화요일
    expect(cells.slice(0, 3)).toEqual([null, null, "2026-12-01"]);
    expect(cells.at(-1)).toBe("2026-12-31");
    expect(monthCells("2028-02").at(-1)).toBe("2028-02-29");
  });
  it("해를 넘겨 옮긴다", () => { expect(shiftMonth("2026-12", 1)).toBe("2027-01"); expect(shiftMonth("2027-01", -1)).toBe("2026-12"); });
  it("시각은 30분 간격 48개", () => {
    const list = timeOptions("17:00");
    expect(list).toHaveLength(48);
    expect(list.slice(33, 37)).toEqual(["16:30", "17:00", "17:30", "18:00"]);
  });
  it("30분 단위가 아닌 시각도 순서대로 끼워 잃어버리지 않는다", () => expect(timeOptions("13:10").slice(26, 29)).toEqual(["13:00", "13:10", "13:30"]));
  it("오전·오후 12시를 맞게 보여 준다", () => expect(["00:00", "12:00", "13:10", "23:30"].map(clockLabel)).toEqual(["오전 12:00", "오후 12:00", "오후 1:10", "오후 11:30"]));
});
