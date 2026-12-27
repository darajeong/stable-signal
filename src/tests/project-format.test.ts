import { afterEach, describe, expect, it, vi } from "vitest";
import { missingFormat, periodText, sheetLines, sheetOf, sortProjects } from "@/features/project-format";
import { commitText, joinRepos, linkKind, linkName, myCommits, notebookText, pickFiles, readGithub, readLink, readmeText, type Commit } from "@/features/read-link";
import type { Project } from "@/types";

const NOW = new Date("2026-12-27T00:00:00+09:00");
const project: Project = { id: "p", userId: "u", name: "반복 문의 줄이기", originalName: "", period: { start: "2024-01", end: "2024-06" }, org: "", purpose: "", problem: "", process: "", role: "", outcome: "VOC 분석을 통해 반복 문의 20% 감소", quantitative: [], qualitative: [], tools: ["SQL"], knowledge: ["VOC 분석"], roles: [{ kind: "문제 해결", text: "반복 문의 원인 분류" }], competencies: [], industries: [], evidence: [], aiTags: [], updatedAt: "" };

describe("내 경험의 순서", () => {
  const make = (name: string, start: string, end: string, updatedAt: string, wins = 0) => ({ ...project, id: name, name, period: { start, end }, updatedAt, quantitative: Array.from({ length: wins }, (_, n) => `${n}%`) });
  const list = [
    make("하늘 지도", "", "", "2026-12-20"), make("Beta 앱", "2023-01", "2024-03", "2026-12-28"), make("가계부 10", "2025-02", "현재", "2026-12-01"),
    make("가계부 2", "2024-01", "2024-03", "2026-12-02", 3), make("나무 기록", "2025-06", "", "2026-12-03"), make("다시 읽기", "", "", "2026-12-27"),
  ];
  const names = (sort: Parameters<typeof sortProjects>[1]) => sortProjects(list, sort).map((p) => p.name);
  it("이름순은 가나다, 그다음 ABC이고 숫자는 크기대로다", () => expect(names("이름순")).toEqual(["가계부 2", "가계부 10", "나무 기록", "다시 읽기", "하늘 지도", "Beta 앱"]));
  it("기간순은 하는 중인 것부터이고, 기간을 모르는 것은 맨 뒤다", () => expect(names("기간순")).toEqual(["가계부 10", "나무 기록", "가계부 2", "Beta 앱", "다시 읽기", "하늘 지도"]));
  it("최신순은 최근에 넣거나 고친 순이다", () => expect(names("최신순").slice(0, 2)).toEqual(["Beta 앱", "다시 읽기"]));
  it("원래 목록은 바꾸지 않는다", () => { names("성과 많은 순"); expect(list[0].name).toBe("하늘 지도"); });
});

describe("프로젝트 형식", () => {
  it("기간은 YYYY.MM ~ YYYY.MM (N개월)로 적는다", () => {
    expect(periodText(project.period)).toBe("2024.01 ~ 2024.06 (6개월)");
    expect(periodText({ start: "2026-11", end: "현재" }, NOW)).toBe("2026.11 ~ 현재 (2개월)");
    expect(periodText({ start: "2024-01", end: "" })).toBe("2024.01 ~ (끝난 달 입력 필요)");
    expect(periodText({ start: "", end: "" })).toBe("");
  });

  it("기간, 핵심성과, 담당 역할, 기술 순서로 쓰고 없는 칸은 지어내지 않는다", () => {
    expect(sheetLines(sheetOf(project)).map((l) => l.text)).toEqual(["반복 문의 줄이기", "1. 기간: 2024.01 ~ 2024.06 (6개월)", "2. 핵심성과", "VOC 분석을 통해 반복 문의 20% 감소", "3. 담당 역할", "반복 문의 원인 분류", "4. 기술", "활용 기술·도구: SQL", "업무 지식·프로세스: VOC 분석"]);
    const empty = { ...project, period: { start: "", end: "" }, outcome: "", roles: [], tools: [], knowledge: [] };
    expect(missingFormat(empty)).toEqual(["기간", "핵심성과", "담당 역할", "기술"]);
    expect(sheetLines(sheetOf(empty)).slice(1).every((l) => l.text.endsWith("(입력 필요)"))).toBe(true);
    expect(sheetOf({ ...empty, role: "기획 리드" }).roles).toEqual([{ text: "기획 리드" }]);
  });

  it("핵심성과가 여러 개면 한 줄에 하나씩 쓴다", () => {
    const lines = sheetLines(sheetOf({ ...project, outcome: "- 반복 문의 20% 감소\n\n• 교육 기간 2주 단축" }));
    expect(lines.slice(2, 5)).toEqual([{ tag: "p", text: "2. 핵심성과" }, { tag: "li", text: "반복 문의 20% 감소" }, { tag: "li", text: "교육 기간 2주 단축" }]);
  });
});

describe("링크 읽기", () => {
  afterEach(() => vi.unstubAllGlobals());
  const repo = (name: string, more = {}) => ({ name, full_name: `me/${name}`, description: "설명", language: "TypeScript", topics: [], fork: false, size: 10, created_at: "2026-11-01T00:00:00Z", pushed_at: "2026-12-20T00:00:00Z", default_branch: "main", owner: { login: "me", type: "User" }, ...more });
  const commit = (message: string, login: string | null = "me", name = "나", date = "2026-11-20T00:00:00Z"): Commit => ({ author: login ? { login } : null, commit: { message, author: { name, date } } });
  const web = (answer: (url: string) => Response) => { const fetch = vi.fn(async (url: string) => answer(String(url))); vi.stubGlobal("fetch", fetch); return fetch; };

  it("주소를 보고 어디 링크인지 안다", () => {
    expect(["https://app.notion.com/p/abc", "https://me.notion.site/x", "https://github.com/me", "https://notion.so.evil.com/x", "https://me.github.io"].map(linkKind)).toEqual(["notion", "notion", "github", null, null]);
    expect([linkName("https://app.notion.com/p/3da9e39c"), linkName("https://www.github.com/me/")]).toEqual(["노션 페이지", "github.com/me"]);
  });

  it("깃허브는 소개글, 코드, 본인이 올린 작업 기록을 저장소마다 읽는다", async () => {
    const files = [["README.md", 500], ["src/app/main.ts", 4000], ["package.json", 300], [".env", 100], ["package-lock.json", 90000]].map(([path, size]) => ({ path, type: "blob", size }));
    const answer = (url: string) => url.includes("/git/trees/") ? Response.json({ tree: files })
      : url.includes("/commits?") ? Response.json([commit("해지율 예측 화면 만들기\n\nCo-Authored-By: Bot <b@x.io>"), commit("동료가 만든 결제", "you", "동료"), commit("Merge branch 'a'")])
      : url.includes("api.github.com") ? Response.json([repo("a"), repo("b", { fork: true }), repo("empty", { size: 0 })])
      : url.endsWith("README.md") ? new Response("# A\n![배지](x)\n해지율을 낮춘 기록") : url.endsWith("main.ts") ? new Response("export const churn = 1") : new Response("", { status: 404 });
    const fetch = web(answer);
    const got = await readGithub("https://github.com/me");
    if (!got.ok || "same" in got) throw new Error("읽지 못함");
    expect([got.title, got.parts?.length, got.stamp]).toEqual(["깃허브 저장소 1개", 1, "me/a@2026-12-20T00:00:00Z"]);
    const [text] = got.parts!;
    for (const part of ["작업 기간: 2026-11 ~ 2026-11", "본인이 올린 작업은 2개", "- 해지율 예측 화면 만들기", "해지율을 낮춘 기록", "export const churn"]) expect(text).toContain(part);
    expect(text).not.toMatch(/배지\]\(|동료가 만든|Co-Authored|Merge branch|\.env|package-lock/);
    // 바뀐 저장소가 없으면 목록만 한 번 본다
    fetch.mockClear();
    expect(await readGithub("https://github.com/me", got.stamp)).toEqual({ ok: true, same: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("내가 올린 기록만 내 것으로 본다", () => {
    const list = [commit("가"), commit("나", null, "나"), commit("다", null, "동료"), commit("봇", "dependabot[bot]", "봇")];
    expect(myCommits(list, "Me")).toMatchObject({ shared: true, mine: [{ commit: { message: "가" } }, { commit: { message: "나" } }] });
    expect(myCommits([commit("혼자", null, "나")], "me")).toMatchObject({ shared: false, mine: [{}] });
    const many = Array.from({ length: 100 }, (_, i) => commit(`${i}번째로 만든 기능 ${"가".repeat(80)}`)), text = commitText(many, 2000);
    expect(text.length).toBeLessThanOrEqual(2000);
    expect(text).toContain("- 0번째"); expect(text).toMatch(/- 9\d번째/); // 한쪽 끝만 읽지 않는다
  });

  it("알맹이가 있는 파일을 고르고, 열쇠가 들었을지 모르는 파일은 읽지 않는다", () => {
    const paths = ["backend/app/main.py", "src/features/churn.ts", "docs/기획서.md", "requirements.txt", ".env", "src/key.pem", "node_modules/x/index.js", "tests/test_a.py", "AGENTS.md", "LICENSE"];
    const got = pickFiles(paths.map((path) => ({ path, size: 3000 })));
    expect(got).toEqual({ docs: ["docs/기획서.md"], needs: ["requirements.txt"], code: ["backend/app/main.py", "src/features/churn.ts"] });
    expect(notebookText(JSON.stringify({ cells: [{ cell_type: "code", source: ["import pandas\n", "df"], outputs: [{ data: "그림" }] }, { cell_type: "markdown", source: "# 결론" }] }))).toBe("import pandas\ndf\n# 결론");
    expect(notebookText("깨진 글")).toBe("");
  });

  it("바뀐 저장소만 다시 읽어도 나머지 글은 남긴다", () => {
    const before = joinRepos(["# a\n옛글", "# b\n그대로"]);
    expect(joinRepos(["# a\n새 글"], before)).toBe(joinRepos(["# a\n새 글", "# b\n그대로"]));
  });

  it("깃허브가 막으면 저절로 다시 읽는다고 알린다", async () => {
    web(() => new Response("", { status: 403 }));
    expect(await readGithub("https://github.com/me")).toMatchObject({ ok: false, reason: expect.stringContaining("저절로"), waitUntil: expect.any(String) });
    // 언제 풀리는지는 깃허브가 알려 준다
    const reset = Math.floor(Date.now() / 1000) + 600;
    web(() => new Response("", { status: 403, headers: { "x-ratelimit-reset": String(reset) } }));
    expect(await readGithub("https://github.com/me")).toMatchObject({ ok: false, waitUntil: new Date(reset * 1000 + 60_000).toISOString() });
  });

  it("도중에 막혀도 가져온 저장소는 읽고, 다음에는 못 가져온 것만 가져온다", async () => {
    let open = 0;
    const answer = (url: string) => url.includes("/users/") ? Response.json([repo("one"), repo("two")])
      : url.includes("api.github.com") && url.includes("/two") && !open ? new Response("", { status: 403 })
      : url.includes("/git/trees/") ? Response.json({ tree: [{ path: "README.md", type: "blob", size: 900 }] })
      : url.includes("/commits?") ? Response.json([commit("만들기")]) : new Response("# 글\n충분히 긴 소개글");
    const fetch = web(answer), first = await readGithub("https://github.com/me");
    if (!first.ok || "same" in first) throw new Error("읽지 못함");
    expect([first.parts?.length, first.marks, first.stamp, first.left, !!first.waitUntil]).toEqual([1, ["me/one@2026-12-20T00:00:00Z"], "me/one@2026-12-20T00:00:00Z", 1, true]);
    open = 1; fetch.mockClear();
    const next = await readGithub("https://github.com/me", first.stamp);
    if (!next.ok || "same" in next) throw new Error("읽지 못함");
    expect([next.marks, next.left]).toEqual([["me/two@2026-12-20T00:00:00Z"], undefined]);
    expect(fetch.mock.calls.some(([url]) => String(url).includes("/one/"))).toBe(false);
    // AI가 막혀서 다시 읽을 때는 방금 가져온 글을 또 가져오지 않는다
    fetch.mockClear();
    expect(await readGithub("https://github.com/me", first.stamp)).toEqual(next);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("없는 저장소와 막힌 사이트는 이유를 알려 준다", async () => {
    web(() => new Response("", { status: 404 }));
    expect(await readGithub("https://github.com/me/secret")).toMatchObject({ ok: false, reason: expect.stringContaining("비공개") });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("CORS"); }));
    expect(await readLink("https://example.com/me")).toMatchObject({ ok: false, reason: expect.stringContaining("PDF") });
    expect(readmeText("<div>글 [링크](https://x)</div><!-- 숨김 -->")).toBe("글 링크");
  });
});
