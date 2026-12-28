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

it("시그 레이더는 탭이 셋이고, 없앤 탭으로 가는 링크가 없다", () => {
  const inbox = readFileSync("src/app/(app)/inbox/page.tsx", "utf8");
  expect([...inbox.matchAll(/<TabsTrigger value="(\w+)"/g)].map((m) => m[1])).toEqual(["notifications", "approvals", "activity"]);
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !f.includes("tests"));
  for (const file of [...files.map((f) => `src/${f}`), "next.config.ts"]) expect(readFileSync(file, "utf8"), file).not.toMatch(/tab=(outbox|watch)/);
});
