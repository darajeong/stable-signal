import { beforeEach, expect, it } from "vitest";
import { useData, type UserData } from "@/stores/data";
import { alertWatch } from "@/features/backend/alerts";
import { alertOn, autoAlerts, siteDeadlineDays, switchDay, switchKind } from "@/features/alert-kinds";
import { bookReminder } from "@/features/sig-actions";

let d: UserData;
beforeEach(() => { useData.getState().resetUser("dara"); d = useData.getState().byUser.dara; });

it("마감은 지원 준비 중인 공고만, 재도전은 사유가 있는 회사만 서버에 맡긴다", () => {
  const w = alertWatch(d, "다라", "2026-01-01");
  const preparing = d.applications.filter((a) => a.stage === "지원 준비");
  expect(preparing.length).toBeGreaterThan(0);
  expect(w.deadlines).toHaveLength(preparing.length);
  expect(w.deadlines[0].ref).toBe(preparing[0].id); // 내 슬랙의 단추가 그 지원 건을 연다
  expect(w.past.map((p) => p.company)).toEqual(["쿠팡"]);
  expect(w.interviews.map((i) => i.company)).toContain("카카오");
  expect(alertWatch(d, "다라", "2030-01-01")).toMatchObject({ deadlines: [], interviews: [] });
});

it("끝난 지원 건의 면접은 빼고, 지원 건이 없는 면접은 제목으로 부른다", () => {
  const applications = d.applications.map((a) => ({ ...a, stage: "불합격" as const }));
  const calendar = [...d.calendar, { id: "x", userId: "dara", title: "라인 1차 면접", date: "2026-12-30", kind: "면접" as const }];
  expect(alertWatch({ ...d, applications, calendar }, "다라", "2026-01-01").interviews).toEqual([{ company: "라인 1차", title: "라인 1차 면접", date: "2026-12-30" }]);
});

it("설정에서 끈 알림은 맡기지 않고, 경력 내용과 메모는 넣지 않는다", () => {
  const settings = { ...d.settings, notifications: { ...d.settings.notifications, schedule: false, action: false } };
  expect(alertWatch({ ...d, settings }, "다라", "2026-01-01")).toMatchObject({ jobs: false, change: false, due: false, deadlines: [], interviews: [] });
  expect(Object.keys(alertWatch(d, "다라")).sort()).toEqual(["change", "days", "deadlines", "due", "interviews", "jobs", "name", "new", "past", "retry", "roles", "years"]);
});

it("종류마다 따로 끄고, 마감 며칠 전에 알릴지 고른 대로 맡긴다", () => {
  const pick = (choice: ReturnType<typeof autoAlerts>) => alertWatch({ ...d, settings: { ...d.settings, autoAlerts: choice } }, "다라", "2026-01-01");
  const all = autoAlerts(d.settings);
  expect(all).toEqual({ off: [], days: [3, 1, 0] });
  expect(pick(switchKind(all, "new", false))).toMatchObject({ jobs: true, new: false, retry: true });
  expect(pick(switchKind(switchKind(all, "new", false), "retry", false)).jobs).toBe(false);
  const noDeadline = pick(switchKind(all, "deadline", false));
  expect(noDeadline.deadlines).toEqual([]);
  expect(noDeadline.interviews.length).toBeGreaterThan(0);
  expect(pick(switchDay(all, 7)).days).toEqual([7, 3, 1, 0]);
  expect(switchKind(switchKind(all, "eve", false), "eve", true)).toEqual(all);
});

it("마감 날짜는 하나는 남기고, 사이트 알림에는 가장 이른 날을 쓴다", () => {
  const only = { off: [], days: [0 as const] };
  expect(switchDay(only, 0)).toBe(only);
  expect([siteDeadlineDays([7, 1]), siteDeadlineDays([3, 1, 0]), siteDeadlineDays([0])]).toEqual([7, 3, 1]);
});

it("예전에 끈 설정은 이어받고, 새로 고른 뒤에는 사이트 알림 스위치와 따로 움직인다", () => {
  const old = { ...d.settings, notifications: { ...d.settings.notifications, action: false } };
  expect(alertOn(old, "new")).toBe(false);
  expect(alertOn({ ...old, autoAlerts: { off: [], days: [3] } }, "new")).toBe(true);
});

it("직접 추가한 알림은 받을 곳을 고르지 않아도 이 브라우저 목록에 남는다", async () => {
  const at = new Date(Date.now() + 3_600_000).toISOString();
  const made = await bookReminder("자소서 제출", at, []);
  expect(useData.getState().byUser.dara.reminders).toContainEqual({ id: made!.id, title: "자소서 제출", at, channels: [], serverId: undefined });
});
