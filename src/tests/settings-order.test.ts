import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ALERT_KINDS } from "@/features/alert-kinds";

const page = readFileSync("src/app/(app)/settings/page.tsx", "utf8");

it("환경설정의 왼쪽 메뉴와 아래 카드가 같은 순서로 놓인다", () => {
  const menu = [...page.slice(page.indexOf("const SECTIONS"), page.indexOf("] as const;")).matchAll(/\["(\w+)", "/g)].map((m) => m[1]);
  const cards = [...page.matchAll(/refs\.current\.(\w+) = el;/g)].map((m) => m[1]);
  expect(menu).toEqual(["account", "integrations", "notify", "interest", "ai", "theme", "billing", "history", "privacy"]);
  expect(cards).toEqual(menu);
});

it("저절로 오는 알림은 공고를 찾고 지원하고 면접을 보는 순서다", () => {
  expect(ALERT_KINDS.map((k) => k.label)).toEqual(["새 공고", "공고 변경", "지원 준비 완료", "마감 임박", "서류 합격", "면접 전날", "재도전"]);
});

it("받은 알림은 알림을 먼저 보여 주고 승인 대기는 있을 때만 붙인다. 전체 처리 기록은 환경설정에서 연다", () => {
  const inbox = readFileSync("src/app/(app)/inbox/page.tsx", "utf8"), received = inbox.slice(inbox.indexOf("function Received"), inbox.indexOf("function Records"));
  expect(inbox).not.toContain("TabsTrigger");
  expect(received).toContain("{approvals && <Sec");
  expect(received).not.toContain("ActivityPanel");
  expect(readFileSync("src/app/(app)/settings/page.tsx", "utf8")).toContain('href="/inbox?tab=activity"');
  const order = ['<PageHeader title="받은 알림"', "<JumpBar", 'id="sec-received"', "<AutoAlerts", "<NotificationsPanel", "<Sec", "<ApprovalsPanel"].map((x) => received.indexOf(x));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order[0]).toBeGreaterThan(0);
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !f.includes("tests"));
  for (const file of [...files.map((f) => `src/${f}`), "next.config.ts"]) expect(readFileSync(file, "utf8"), file).not.toMatch(/tab=(outbox|watch)/);
});
