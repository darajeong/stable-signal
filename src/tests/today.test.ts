import { describe, expect, it } from "vitest";
import { arrange, isNew, openToday, todayItems, todayLine, type TodayState } from "@/features/today";
import type { UserData } from "@/stores/data";

const now = new Date("2026-12-24T00:00:00Z"); // 한국 시각 12월 24일 09:00
const event = (id: string, kind: string, date: string, time?: string, applicationId?: string) => ({ id, userId: "u", title: id, date, time, kind, applicationId });
const app = (id: string, deadline: string, stage = "지원 준비") => ({ id, userId: "u", jobId: "lg-tvod", companyId: "lg", stage, deadline });
const data = (over: object = {}) => ({ userId: "u", applications: [], calendar: [], approvals: [], runs: [], notifications: [], knownVersions: {}, ...over }) as unknown as UserData;

describe("오늘 할 일", () => {
  it("오늘 일정, 내일 면접, 가까운 마감을 급한 순서로 모은다", () => {
    const items = todayItems(data({
      calendar: [event("내일면접", "면접", "2026-12-25", "10:30"), event("과제", "과제", "2026-12-24", "23:59"), event("먼면접", "면접", "2026-12-27"), event("지난일정", "처우", "2026-12-23"), event("끝난면접", "면접", "2026-12-25", undefined, "철회")],
      applications: [app("마감", "2026-12-26T23:59:00+09:00"), app("먼마감", "2027-01-20T23:59:00+09:00"), app("철회", "2026-12-25T23:59:00+09:00", "지원 철회")],
    }), now);
    expect(items.map((x) => x.id)).toEqual(["cal:과제:2026-12-24", "cal:내일면접:2026-12-25", "due:마감"]);
    expect(items.map((x) => x.when)).toEqual(["오늘 23:59", "내일 10:30", "D-2"]);
    expect(items.map((x) => x.due)).toEqual([true, false, false]);
  });
  it("오늘 끝난 면접은 기록 남기기로 바뀐다", () => {
    const [item] = todayItems(data({ calendar: [event("면접", "면접", "2026-12-24", "08:00")] }), now);
    expect(item.todo).toContain("기록"); expect(item.due).toBe(false);
  });
  it("지원 건의 마감은 캘린더와 겹쳐도 한 번만 보여 준다", () => {
    expect(todayItems(data({ applications: [app("a", "2026-12-25T23:59:00+09:00")], calendar: [event("마감", "마감", "2026-12-25", undefined, "a")] }), now)).toHaveLength(1);
  });

  const items = todayItems(data({ calendar: [event("가", "과제", "2026-12-24", "23:59"), event("나", "면접", "2026-12-25"), event("다", "처우", "2026-12-26")] }), now);
  const [a, b, c] = items.map((x) => x.id);
  it("날이 바뀌면 새로 정리하고, 어제 없던 일만 '새로'로 본다", () => {
    const old: TodayState = { day: "2026-12-23", at: "", ids: [a, b], done: [a], ask: [] };
    const opened = openToday(old, items, now)!;
    expect(opened).toMatchObject({ day: "2026-12-24", done: [], before: [a, b] });
    expect(items.map((x) => isNew(x, opened))).toEqual([false, false, true]);
    expect(openToday(opened, items, now)).toBeNull();
    expect(items.some((x) => isNew(x, openToday(undefined, items, now)!))).toBe(false);
  });
  it("AI 순서를 따르되 오늘까지인 일은 앞에, 챙긴 일은 뒤에 둔다", () => {
    const saved: TodayState = { day: "2026-12-24", at: "", ids: [a, b, c], done: [], ask: items, plan: { order: [c, b, a], line: "다부터" } };
    expect(arrange(items, saved).map((x) => x.id)).toEqual([a, c, b]);
    expect(arrange(items, { ...saved, done: [a] }).map((x) => x.id)).toEqual([c, b, a]);
  });
  it("AI의 한마디는 그 일이 맨 앞에 남아 있을 때만 쓴다", () => {
    const saved: TodayState = { day: "2026-12-24", at: "", ids: [], done: [], ask: items, plan: { order: [a, b, c], line: "가부터 하세요." } };
    expect(todayLine(arrange(items, saved), saved)).toEqual({ text: "가부터 하세요.", ai: true });
    const later = { ...saved, done: [a] };
    expect(todayLine(arrange(items, later), later)).toMatchObject({ ai: false });
    expect(todayLine([], saved).text).toContain("없어요");
  });
});
