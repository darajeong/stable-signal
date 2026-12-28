import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { NotionLine } from "@/components/settings/notion-line";

const base = { signedIn: true, on: false, known: true, failed: false, ready: true, name: "", refresh: vi.fn(), connected: vi.fn(), disconnect: vi.fn() };
let link = base;
vi.mock("@/components/career/notion-link", () => ({ useNotionLink: () => link, NotionDialog: () => null }));

const draw = (now: Partial<typeof base>) => { link = { ...base, ...now }; return renderToStaticMarkup(createElement(NotionLine)); };
const buttons = (html: string) => [...html.matchAll(/<button\b[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
beforeEach(() => { link = base; });

it("둘러보는 사람에게는 누를 단추 대신 로그인하면 된다고 알린다", () => {
  const html = draw({ signedIn: false, known: false });
  expect(html).toContain("로그인하면 내 노션을 연결할 수 있어요.");
  expect(buttons(html)).toEqual([]);
});

it("연결하지 않았으면 연결, 연결했으면 다시 연결과 연결 끊기가 나온다", () => {
  expect(buttons(draw({}))).toEqual(["연결"]);
  const html = draw({ on: true, name: "내 워크스페이스" });
  expect(html).toContain("내 워크스페이스");
  expect(html).toContain("연결됨");
  expect(buttons(html)).toEqual(["다시 연결", "연결 끊기"]);
});

it("서버의 답을 모르면 연결 안 됨으로 단정하지 않는다", () => {
  expect(draw({ known: false })).toContain("확인 중…");
  const html = draw({ known: false, failed: true });
  expect(html).toContain("확인 못함");
  expect(buttons(html)).toEqual(["다시 확인"]);
});

it("환경설정에는 모의 연결이 없다", () => {
  const page = readFileSync("src/app/(app)/settings/page.tsx", "utf8");
  expect(page).toContain("<NotionLine />");
  expect(page).not.toMatch(/연결 \(모의\)|연결됨 \(모의\)/);
});
