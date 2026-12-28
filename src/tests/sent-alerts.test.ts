import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { AlertRow } from "@/features/backend/alerts";
import { alertName, freshAlerts, newestAlert, newsOf } from "@/features/backend/sent-alerts";
import type { Notification } from "@/types";

const site = (id: string, at: string) => ({ id, at, title: id, body: "", read: false, kind: "ACTION" }) as unknown as Notification;
const sent = (id: string, created_at: string, kind: AlertRow["kind"] = "pick"): AlertRow => ({ id, kind, text: id, status: "보냄", created_at, detail: {} });

it("종은 사이트 알림과 슬랙으로 보낸 알림을 최신순으로 섞어 보여 준다", () => {
  // 서버는 시간을 +00:00으로, 화면은 Z로 적는다
  const rows = newsOf([site("a", "2026-12-28T01:00:00.000Z"), site("b", "2026-12-26T01:00:00.000Z")], [sent("s", "2026-12-27T18:22:00+00:00"), sent("t", "2026-12-28T02:00:00+00:00")]);
  expect(rows.map((r) => r.site?.id ?? r.sent?.id)).toEqual(["t", "a", "s", "b"]);
  expect(newsOf([], undefined)).toEqual([]);
  expect(newsOf(Array.from({ length: 30 }, (_, i) => site(`n${i}`, "2026-12-28T01:00:00Z")))).toHaveLength(20);
});

it("사이트와 슬랙에 둘 다 온 예약 알림은 종에 한 번만 보인다", () => {
  const here = { ...site("n", "2026-12-28T04:00:00.000Z"), kind: "일정" } as Notification;
  const rows = newsOf([here], [sent("r", "2026-12-28T04:00:00+00:00", "reminder"), sent("other", "2026-12-28T05:00:00+00:00", "reminder")]);
  expect(rows.map((r) => r.site?.id ?? r.sent?.id)).toEqual(["other", "n"]);
});

it("무엇을 알린 것인지 이름이 있다", () => {
  expect(alertName(sent("p", "2026-12-28T01:00:00Z"))).toBe("메일에서 고른 공고");
  expect(alertName(sent("d", "2026-12-28T01:00:00Z", "deadline"))).toBe("마감 임박");
});

it("종은 눌렀을 때만 서버에 묻는다", () => {
  expect(readFileSync("src/components/layout/header.tsx", "utf8")).toContain("useSentAlerts(notifOpen)");
});

it("종의 빨간 숫자는 아직 보지 않은 슬랙 소식을 센다", () => {
  const now = Date.parse("2026-12-28T06:00:00Z"), rows = [sent("new", "2026-12-28T05:00:00+00:00", "change"), sent("old", "2026-12-26T05:00:00+00:00")];
  const ids = (...a: Parameters<typeof freshAlerts>) => freshAlerts(...a).map((x) => x.id);
  expect(ids(rows, undefined, [], now)).toEqual(["new"]); // 처음이면 하루 안의 것만
  expect(ids(rows, "2026-12-25T00:00:00+00:00", [], now)).toEqual(["new", "old"]);
  expect(newestAlert(rows)).toBe("2026-12-28T05:00:00+00:00");
  expect(ids(rows, newestAlert(rows), [], now)).toEqual([]);
  expect(newestAlert(rows, newestAlert(rows))).toBeUndefined();
  // 직접 눌러 보낸 것, 보내지 못한 것, 사이트에도 온 예약 알림은 세지 않는다
  const here = { ...site("n", "2026-12-28T05:00:00.000Z"), kind: "일정" } as Notification;
  expect(ids([sent("p", rows[0].created_at, "passed"), { ...rows[0], status: "실패" }, sent("r", rows[0].created_at, "reminder")], undefined, [here], now)).toEqual([]);
});
