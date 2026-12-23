import { afterEach, expect, it, vi } from "vitest";
import { BOARDS, type Board, type RealJob } from "@/features/real-jobs/boards";
import { readBoard, readBoards, roleOf, summaryOf, yearsOf } from "@/features/real-jobs/read";
import { pageNumbers, searchRealJobs, type RealFilters } from "@/features/real-jobs/search";
import { parseJobUrl } from "@/features/job-import/parse";

afterEach(() => vi.unstubAllGlobals());
const soon = () => Date.now() + 10_000;
const answer = (byUrl: (url: string) => unknown) => vi.stubGlobal("fetch", vi.fn(async (url: string) => { const body = byUrl(url); return body === undefined ? new Response("", { status: 404 }) : Response.json(body); }));
const board = (kind: Board["kind"], more: Partial<Board> = {}): Board => ({ name: "가나", slug: "gana", industry: "AI", color: "#111", kind, ...more });

it("공고에 적힌 최소 경력만 읽는다", () => {
  expect(yearsOf("운영 담당자 (5~8년)", "")).toBe(5);
  expect(yearsOf("마케터", "회사 소개\n설립 12년 이상 된 회사예요\n자격 요건\n- 마케팅 경력 3년 이상\n우대 사항\n- 7년 이상")).toBe(3);
  expect(yearsOf("PM", "Who we are\n10 years of history\nQualifications\n- 5+ years of product experience")).toBe(5);
  expect(yearsOf("PM", "우리는 10년 이상 함께한 팀이에요")).toBeUndefined();
  expect(yearsOf("PM", "자격 요건\n- 협업을 잘하는 분")).toBeUndefined();
});

it("하는 일 부분을 짧게 뽑고, 없으면 비운다", () => {
  expect(summaryOf("회사 소개\n좋은 회사입니다\n주요 업무\n- 제휴사를 찾아 협상해요\n- 매출을 관리해요\n자격 요건\n- 경력 3년")).toBe("제휴사를 찾아 협상해요 · 매출을 관리해요");
  expect(summaryOf("회사 소개\n좋은 회사입니다")).toBeUndefined();
});

it("제목으로 직무를 알아본다", () => {
  expect(roleOf("[쿠팡] 제휴 마케팅 담당자")).toBe("partner-mkt");
  expect(roleOf("Senior Product Manager")).toBe("pm");
  expect(roleOf("Backend Engineer, Development Platform")).toBeUndefined();
  expect(roleOf("Software QA Engineer - Data Analysis")).toBeUndefined();
});

it("Greenhouse: 한국 공고만 남기고 인재풀은 뺀다. 본문이 없는 목록이면 그 공고만 다시 읽는다", async () => {
  const rows = [
    { id: 1, title: "마케터", absolute_url: "https://gana.com/1", location: { name: "Seoul, South Korea" }, first_published: "2026-12-20T00:00:00Z" },
    { id: 2, title: "Marketer", absolute_url: "https://gana.com/2", location: { name: "Tokyo, Japan" }, first_published: "2026-12-20T00:00:00Z" },
    { id: 3, title: "인재풀 등록", absolute_url: "https://gana.com/3", location: { name: "Pangyo" }, first_published: "2026-12-20T00:00:00Z" },
  ];
  answer((url) => url.endsWith("/jobs") ? { jobs: rows } : { ...rows[0], content: "&lt;h3&gt;자격 요건&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;경력 4년 이상&lt;/li&gt;&lt;/ul&gt;" });
  const jobs = await readBoard(board("greenhouse"), soon());
  expect(jobs).toHaveLength(1);
  expect(jobs[0]).toMatchObject({ company: "가나", title: "마케터", place: "서울", years: 4, role: "digital-mkt", source: "Greenhouse", url: "https://gana.com/1" });
  expect(parseJobUrl(jobs[0].importUrl)).toEqual({ kind: "greenhouse", board: "gana", id: "1" });
});

it("Ashby·Lever: 근무 형태와 고용 형태를 읽고, 분석이 알아보는 주소를 준다", async () => {
  const id = "0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b";
  answer((url) => url.includes("ashbyhq")
    ? { jobs: [{ id, title: "Marketing Intern", location: "Tokyo", secondaryLocations: [{ location: "Seoul" }], workplaceType: "Hybrid", employmentType: "Intern", publishedAt: "2026-12-01T00:00:00Z", jobUrl: `https://jobs.ashbyhq.com/gana/${id}`, descriptionHtml: "<p>소개</p>" }] }
    : [{ id, text: "기획자", hostedUrl: `https://jobs.lever.co/gana/${id}`, createdAt: 1797313219413, workplaceType: "onsite", categories: { commitment: "Regular(Full-time)", location: "GANA" }, lists: [] }]);
  const [a] = await readBoard(board("ashby"), soon());
  const [l] = await readBoard(board("lever", { only: "GANA", place: "경기" }), soon());
  expect(a).toMatchObject({ remote: "하이브리드", type: "인턴", entry: true, place: "서울" });
  expect(l).toMatchObject({ remote: "출근", type: "정규직", place: "경기", role: "service-planner" });
  expect(parseJobUrl(a.importUrl)?.kind).toBe("ashby");
  expect(parseJobUrl(l.importUrl)?.kind).toBe("lever");
});

it("한 회사를 못 읽어도 나머지는 보여 주고, 못 읽은 곳을 알려 준다", async () => {
  answer((url) => url.includes("/good/") ? { jobs: [
    { id: 1, title: "먼저", absolute_url: "https://a", location: { name: "Seoul" }, first_published: "2026-12-01T00:00:00Z" },
    { id: 2, title: "나중", absolute_url: "https://b", location: { name: "Seoul" }, first_published: "2026-12-20T00:00:00Z" }] } : undefined);
  const result = await readBoards([board("greenhouse", { slug: "good", whole: true }), board("greenhouse", { slug: "bad", name: "다라", whole: true })]);
  expect(result.jobs.map((job) => job.title)).toEqual(["나중", "먼저"]);
  expect(result).toMatchObject({ companies: 1, failed: ["다라"] });
});

const job = (id: string, more: Partial<RealJob>): RealJob => ({ id, company: "쿠팡", slug: "coupang", industry: "이커머스", color: "#111", title: id, url: "", importUrl: "", place: "서울", on: "2026-12-20T00:00:00Z", source: "Greenhouse", ...more });
const all: RealFilters = { segment: "전체", sort: "최신순", industry: [], place: [], remote: [] };

it("찾기·필터·추천순", () => {
  const jobs = [job("Development Lead", { years: 7 }), job("Product Manager", { role: "pm", years: 3 }), job("인턴", { company: "당근", slug: "daangn", place: "경기", entry: true })];
  const ids = (f: Partial<RealFilters>, top?: Parameters<typeof searchRealJobs>[2]) => searchRealJobs(jobs, { ...all, ...f }, top).map((x) => x.id);
  expect(ids({ q: "pm" })).toEqual(["Product Manager"]);
  expect(ids({ q: "COUPANG lead" })).toEqual(["Development Lead"]);
  expect(ids({ q: "당근" })).toEqual(["인턴"]);
  expect(ids({ segment: "신입" })).toEqual(["인턴"]);
  expect(ids({ segment: "경력" })).toEqual(["Development Lead", "Product Manager"]);
  expect(ids({ yearsMax: 3 })).toEqual(["Product Manager", "인턴"]);
  expect(ids({ place: ["경기"] })).toEqual(["인턴"]);
  expect(ids({ sort: "추천순" }, ["pm"])).toEqual(["Product Manager", "Development Lead", "인턴"]);
  expect(ids({ roles: ["pm"] })).toEqual(["Product Manager"]);
});

it("추천순은 제목에 맞는 것부터, 한 회사가 몰리지 않게 번갈아 보여 준다", () => {
  const jobs = [job("가1", { summary: "마케팅과 협업" }), job("마케팅 1", {}), job("마케팅 2", {}), job("마케팅 3", { company: "당근", slug: "daangn" })];
  expect(searchRealJobs(jobs, { ...all, sort: "추천순", q: "마케팅" }).map((x) => x.id)).toEqual(["마케팅 1", "마케팅 3", "마케팅 2", "가1"]);
});

it("쪽 번호는 처음·끝과 지금 둘레만", () => {
  expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
  expect(pageNumbers(50, 93)).toEqual([1, 0, 49, 50, 51, 0, 93]);
});

it("회사 목록에 같은 곳이 두 번 없다", () => {
  expect(new Set(BOARDS.map((b) => `${b.kind}/${b.slug}`)).size).toBe(BOARDS.length);
});
