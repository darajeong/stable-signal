import { beforeEach, expect, it } from "vitest";
import { useData, type UserData } from "@/stores/data";
import { alertWatch } from "@/features/backend/alerts";

let d: UserData;
beforeEach(() => { useData.getState().resetUser("dara"); d = useData.getState().byUser.dara; });

it("마감은 지원 준비 중인 공고만, 재도전은 사유가 있는 회사만 서버에 맡긴다", () => {
  const w = alertWatch(d, "다라", "2026-01-01");
  const preparing = d.applications.filter((a) => a.stage === "지원 준비");
  expect(preparing.length).toBeGreaterThan(0);
  expect(w.deadlines).toHaveLength(preparing.length);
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
  expect(alertWatch({ ...d, settings }, "다라", "2026-01-01")).toMatchObject({ jobs: false, deadlines: [], interviews: [] });
  expect(Object.keys(alertWatch(d, "다라")).sort()).toEqual(["deadlines", "interviews", "jobs", "name", "past", "roles", "years"]);
});
