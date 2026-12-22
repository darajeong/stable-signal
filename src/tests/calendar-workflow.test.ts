import { expect, it } from "vitest";
import type { CalendarEvent } from "@/types";
import { calendarConflicts, upcomingCalendar } from "@/features/agent/calendar";
import { emptyEngineState } from "@/features/agent/seed";
import { makeEvent, processEvent } from "@/features/agent/engine";
import { FIXTURE_CLOCK } from "@/lib/schedule";

it("시간 충돌은 구간이 겹치는 내 일정만 표시하고 정확히 이어지는 일정은 허용한다", () => {
  const base: CalendarEvent = { id: "first", title: "면접", userId: "dara", kind: "면접", date: "2026-12-31", time: "23:30", durationMinutes: 60 };
  const next = { ...base, id: "next", date: "2027-01-01", time: "00:15" };
  expect(calendarConflicts(base, [
    base, next, { ...next, id: "adjacent", time: "00:30" },
    { ...next, id: "other", userId: "jihoon" }, { ...next, id: "no-time", time: undefined },
  ]).map(item => item.id)).toEqual(["next"]);
});

it("다가오는 일정은 오늘과 7일 뒤를 포함하며 날짜와 시각 순으로 정렬한다", () => {
  const event: CalendarEvent = { id: "last", title: "면접", userId: "dara", kind: "면접", date: "2027-01-04" };
  expect(upcomingCalendar([
    event, { ...event, id: "future", date: "2027-01-05" },
    { ...event, id: "today-late", date: "2026-12-28", time: "15:30" },
    { ...event, id: "today", date: "2026-12-28", time: "09:00" },
    { ...event, id: "past", date: "2026-12-27" },
  ], "2026-12-28").map(item => item.id)).toEqual(["today", "today-late", "last"]);
});

it("같은 단계로 다시 이동하되 이전 이벤트 재전송은 무시한다", () => {
  let state = emptyEngineState("dara");
  const prepare = makeEvent("dara", "APPLICATION_STATUS_CHANGED", "samsung-gbs", 2, { toStage: "지원 준비" });
  const submit = makeEvent("dara", "APPLICATION_STATUS_CHANGED", "samsung-gbs", 2, { toStage: "지원 완료" });
  state = processEvent(state, prepare, FIXTURE_CLOCK).state;
  state = processEvent(state, submit, FIXTURE_CLOCK).state;
  const replay = processEvent(state, prepare, FIXTURE_CLOCK);
  expect(replay.reasonCode).toBe("DUPLICATE_EVENT");
  const moveAgain = makeEvent("dara", "APPLICATION_STATUS_CHANGED", "samsung-gbs", 2, { toStage: "지원 준비" });
  const updated = processEvent(replay.state, moveAgain, FIXTURE_CLOCK);
  const app = updated.state.applications.find(item => item.jobId === "samsung-gbs");
  expect(app?.stage).toBe("지원 준비");
  expect(app?.history.slice(-3).map(item => item.to)).toEqual(["지원 준비", "지원 완료", "지원 준비"]);
});
