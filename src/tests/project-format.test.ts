import { afterEach, describe, expect, it, vi } from "vitest";
import { missingFormat, periodText, sheetLines, sheetOf } from "@/features/project-format";
import { linkKind, readGithub, readLink, readmeText } from "@/features/read-link";
import type { Project } from "@/types";

const NOW = new Date("2026-12-27T00:00:00+09:00");
const project: Project = { id: "p", userId: "u", name: "반복 문의 줄이기", originalName: "", period: { start: "2024-01", end: "2024-06" }, org: "", purpose: "", problem: "", process: "", role: "", outcome: "VOC 분석을 통해 반복 문의 20% 감소", quantitative: [], qualitative: [], tools: ["SQL"], knowledge: ["VOC 분석"], roles: [{ kind: "문제 해결", text: "반복 문의 원인 분류" }], competencies: [], industries: [], evidence: [], aiTags: [], updatedAt: "" };

describe("프로젝트 형식", () => {
  it("기간은 YYYY.MM ~ YYYY.MM (N개월)로 적는다", () => {
    expect(periodText(project.period)).toBe("2024.01 ~ 2024.06 (6개월)");
    expect(periodText({ start: "2026-11", end: "현재" }, NOW)).toBe("2026.11 ~ 현재 (2개월)");
    expect(periodText({ start: "2024-01", end: "" })).toBe("2024.01 ~ (끝난 달 입력 필요)");
    expect(periodText({ start: "", end: "" })).toBe("");
  });

  it("기간, 성과, 역할, 기술 순서로 쓰고 없는 칸은 지어내지 않는다", () => {
    expect(sheetLines(sheetOf(project)).map((l) => l.text)).toEqual(["반복 문의 줄이기", "1. 기간: 2024.01 ~ 2024.06 (6개월)", "2. 성과: VOC 분석을 통해 반복 문의 20% 감소", "3. 역할", "[문제 해결] 반복 문의 원인 분류", "4. 기술", "활용 기술·도구: SQL", "업무 지식·프로세스: VOC 분석"]);
    const empty = { ...project, period: { start: "", end: "" }, outcome: "", roles: [], tools: [], knowledge: [] };
    expect(missingFormat(empty)).toEqual(["기간", "성과", "역할", "기술"]);
    expect(sheetLines(sheetOf(empty)).slice(1).every((l) => l.text.endsWith("(입력 필요)"))).toBe(true);
    expect(sheetOf({ ...empty, role: "기획 리드" }).roles).toEqual([{ text: "기획 리드" }]);
  });
});

describe("링크 읽기", () => {
  afterEach(() => vi.unstubAllGlobals());
  const repo = (name: string, more = {}) => ({ name, full_name: `me/${name}`, description: "설명", language: "TypeScript", topics: [], fork: false, archived: false, created_at: "2026-11-01T00:00:00Z", pushed_at: "2026-12-20T00:00:00Z", default_branch: "main", ...more });
  const web = (answer: (url: string) => Response) => { const fetch = vi.fn(async (url: string) => answer(String(url))); vi.stubGlobal("fetch", fetch); return fetch; };

  it("주소를 보고 어디 링크인지 안다", () => {
    expect(["https://app.notion.com/p/abc", "https://me.notion.site/x", "https://github.com/me", "https://notion.so.evil.com/x", "https://me.github.io"].map(linkKind)).toEqual(["notion", "notion", "github", "portfolio", "portfolio"]);
  });

  it("깃허브 프로필이면 복사해 온 저장소는 빼고 소개글을 모은다", async () => {
    web((url) => url.includes("api.github.com") ? Response.json([repo("a"), repo("b", { fork: true }), repo("c", { description: null })]) : url.includes("/me/a/") ? new Response("# A\n![배지](x)\n해지율을 낮춘 기록") : new Response("", { status: 404 }));
    const got = await readGithub("https://github.com/me");
    expect(got).toMatchObject({ ok: true, title: "깃허브 저장소 1개" });
    expect(got.ok && got.text).toContain("작업 기간(저장소 기록): 2026-11 ~ 2026-12");
    expect(got.ok && got.text).not.toContain("배지](");
  });

  it("없는 저장소와 막힌 사이트는 이유를 알려 준다", async () => {
    web(() => new Response("", { status: 404 }));
    expect(await readGithub("https://github.com/me/secret")).toMatchObject({ ok: false, reason: expect.stringContaining("비공개") });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("CORS"); }));
    expect(await readLink("https://example.com/me")).toMatchObject({ ok: false, reason: expect.stringContaining("PDF") });
    expect(readmeText("<div>글 [링크](https://x)</div><!-- 숨김 -->")).toBe("글 링크");
  });
});
