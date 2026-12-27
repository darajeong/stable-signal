import { afterEach, expect, it, vi } from "vitest";
import { BOARDS, type Board, type RealJob } from "@/features/real-jobs/boards";
import { readBoard, readBoards, roleOf, summaryOf, yearsOf } from "@/features/real-jobs/read";
import { newToday, pageNumbers, searchRealJobs, type RealFilters } from "@/features/real-jobs/search";
import { jobGroupOf } from "@/features/real-jobs/groups";
import { askJobsAgainIn } from "@/features/real-jobs/client";
import { placeOf } from "@/features/real-jobs/places";
import { jobTitleOf, realRecord, savedRecord } from "@/features/real-jobs/record";
import { flipCompare } from "@/components/jobs/compare";
import { parseJobUrl } from "@/features/job-import/parse";
import { parseJD } from "@/features/analysis";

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
  const [l] = await readBoard(board("lever", { only: ["GANA"], place: "경기" }), soon());
  expect(a).toMatchObject({ remote: "하이브리드", type: "인턴", entry: true, place: "서울" });
  expect(l).toMatchObject({ remote: "출근", type: "정규직", place: "경기", role: "service-planner" });
  expect(parseJobUrl(a.importUrl)?.kind).toBe("ashby");
  expect(parseJobUrl(l.importUrl)?.kind).toBe("lever");
});

it("SmartRecruiters: 한국 공고만 달라고 하고, 같은 자리를 두 번 올린 것은 하나만 남긴다", async () => {
  const row = (id: string, name: string, more = {}) => ({ id, name, releasedDate: "2026-12-27T04:46:55.916Z", company: { identifier: "GanaGroup" }, location: { city: "Hanam-si", region: "Gyeonggi-do", hybrid: true }, typeOfEmployment: { label: "Part-time" }, ...more });
  const asked: string[] = [];
  answer((url) => { asked.push(url); return url.includes("?country=kr") ? { content: [row("1", "매장 직원"), row("2", "매장 직원"), row("3", "인재풀 등록")] } : { jobAd: { sections: { jobDescription: { title: "주요 업무", text: "<ul><li>매장에서 손님을 도와요</li></ul>" } } } }; });
  const jobs = await readBoard(board("smart"), soon());
  expect(jobs).toHaveLength(1);
  expect(jobs[0]).toMatchObject({ place: "경기", type: "파트타임", remote: "하이브리드", source: "SmartRecruiters", url: "https://jobs.smartrecruiters.com/GanaGroup/1", summary: "매장에서 손님을 도와요" });
  expect(parseJobUrl("https://jobs.smartrecruiters.com/GanaGroup/744000001")).toEqual({ kind: "smart", company: "GanaGroup", id: "744000001" });
  expect(asked).toHaveLength(2);
});

it("Lever: 근무지가 여럿이면 한국이 첫 번째인 공고만", async () => {
  const row = (id: string, location: string) => ({ id, text: "기획자", hostedUrl: `https://jobs.lever.co/gana/${id}`, createdAt: 1797313219413, categories: { location } });
  const asked: string[] = [];
  answer((url) => { asked.push(url); return [row("a", "Seoul"), row("b", "Beijing"), row("c", "Gangnam District, Seoul")]; });
  expect((await readBoard(board("lever", { only: ["Seoul", "Gangnam District, Seoul"] }), soon())).map((j) => j.place)).toEqual(["서울", "서울"]);
  expect(asked[0]).toContain("&location=Seoul&location=Gangnam%20District%2C%20Seoul");
});

it("근무지를 시·도로 모은다. 근무지에 없으면 제목에서 찾고, 헷갈리면 비워 둔다", () => {
  const cases: [string, string, string][] = [
    ["Seoul, South Korea", "", "서울"], ["Yongin, ", "", "경기"], ["Seo-gu, Daejeon", "", "대전"], ["Eumseong-gun, Chungcheongbuk-do", "", "충북"], ["Gwangju-si, Gyeonggi-do", "", "경기"], ["Busan, ", "서울 본사 영업", "부산"],
    ["South Korea", "물류센터 관리자 (인천4센터)", "인천"], ["South Korea", "설비 관리자 (이천 2센터)", "경기"], ["South Korea", "설비 관리자 (목천1센터)", "충남"], ["South Korea", "재무기획 (전라광주2)", "광주"], ["South Korea", "공정 관리자 (광주 1센터)", "한국"], ["South Korea", "Account Executive", "한국"],
  ];
  for (const [location, title, place] of cases) expect([location, title, placeOf(location, title)]).toEqual([location, title, place]);
});

it("오래된 목록을 받으면 새 목록이 올 때까지 몇 번만 다시 묻는다", () => {
  const now = Date.parse("2026-12-28T12:00:00Z"), data = (minutes: number) => ({ jobs: [], companies: 0, failed: [], at: new Date(now - minutes * 60_000).toISOString() });
  expect([askJobsAgainIn(undefined, 0, now), askJobsAgainIn(data(30), 1, now), askJobsAgainIn(data(90), 1, now), askJobsAgainIn(data(90), 4, now)]).toEqual([false, false, 40_000, false]);
  expect(newToday([job("a", { on: "2026-12-28T00:00:00Z" }), job("b", { on: "2026-12-26T00:00:00Z" })], now)).toBe(1);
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

it("회사마다 다른 말투의 제목을 알아보고, 인사말과 전형 안내를 요건으로 읽지 않는다", () => {
  const daangn = parseJD("[당근마켓] 마케터\n\n당근 팀 합류 여정에 오르신 것을 진심으로 환영해요.\n\n이런 일을 해요\n\n- 캠페인을 기획해요\n\n이런 분과 함께하고 싶어요\n\n- 7년 이상 마케팅을 해 보신 분\n- SQL 필수\n\n이런 분이면 더 좋아요!\n\n- 앱 마케팅 경험이 있는 분\n\n참고해 주세요\n\n- 3개월의 수습기간이 있어요");
  expect(daangn).toMatchObject({ companyName: "당근", title: "마케터", responsibilities: ["캠페인을 기획해요"] });
  expect(daangn.required.map((x) => x.text)).toEqual(["7년 이상 마케팅을 해 보신 분", "SQL 필수"]);
  expect(daangn.preferred.map((x) => x.text)).toEqual(["앱 마케팅 경험이 있는 분"]);
  const krafton = parseJD("[KRAFTON] 디자이너\n\n우리 팀과 함께할 미션을 소개합니다.\n- 게임 화면을 만들어요\n이런 경험을 가진 분과 함께 성장하고 싶습니다! (필수요건)\n- 게임 UI 경험\n이런 경험들이 있다면 저희가 찾는 그 분입니다! (우대요건)\n- 엔진 사용 경험\n크래프톤의 도전에 함께 하기 위해 아래의 전형 과정이 필요합니다.\n- 서류전형 > 면접");
  expect([krafton.responsibilities, krafton.required.map((x) => x.text), krafton.preferred.map((x) => x.text)]).toEqual([["게임 화면을 만들어요"], ["게임 UI 경험"], ["엔진 사용 경험"]]);
});

it("우대 사항 뒤의 복지 안내는 섞지 않고, 글머리표 없이 적은 공고는 그대로 읽는다", () => {
  const perks = parseJD("[가나] PM\nQualifications\n- 5+ years\nNice to have\n- SQL 사용 경험\n마음껏 몰입할 수 있는 환경\n- 점심을 드려요");
  expect(perks.preferred.map((x) => x.text)).toEqual(["SQL 사용 경험"]);
  const split = parseJD("[가나] PM\n자격 요건\n-\n경력 3년 이상인 분\n-\n협업을 잘하는 분");
  expect(split.required.map((x) => x.text)).toEqual(["경력 3년 이상인 분", "협업을 잘하는 분"]);
  const plain = parseJD("[가나] PM\n자격 요건\n경력 3년 이상인 분\n협업을 잘하는 분");
  expect(plain.required.map((x) => x.text)).toEqual(["경력 3년 이상인 분", "협업을 잘하는 분"]);
});

const posting = (id: string, more: Partial<RealJob> = {}): RealJob => ({ id, company: "가나", slug: "gana", industry: "AI", color: "#111", title: "서비스 기획자", url: `https://example.com/${id}`, importUrl: `https://example.com/${id}`, place: "서울", on: "2026-12-28T00:00:00Z", source: "Greenhouse", ...more });

it("제목을 보고 직무 묶음을 나눈다. 앞에 붙은 회사·부서 이름에는 속지 않는다", () => {
  const groups = { "[가나 디자인] 백엔드 개발자": "소프트웨어 개발", "Senior Product Manager": "서비스 기획·PM", "[마케팅본부] 퍼포먼스 마케터 (계약직)": "마케팅·홍보", "Staff Data Scientist": "데이터 분석", "Machine Learning Engineer": "AI·머신러닝", "Product Designer": "디자인", "Enterprise Account Executive": "영업", "성수점 Sales Advisor": "매장·현장 서비스", "물류센터 재고 담당자": "물류·구매", "공정거래 변호사": "법무·준법", "공정 관리자": "생산·품질·안전", "회계 담당자": "회계·재무", "HR Business Partner": "인사·총무", "고객 상담 지원": "고객 상담·지원", "Firmware Engineer": "반도체·하드웨어", "통번역사": "콘텐츠·미디어", "Security Engineer": "인프라·보안", "Medical Science Liaison": "의료·제약", "마사지 관리사": "그 밖" };
  for (const [title, group] of Object.entries(groups)) expect([title, jobGroupOf(title)]).toEqual([title, group]);
});

it("직무 묶음·고용 형태·올라온 때로 거른다. 적혀 있지 않은 공고는 빠진다", () => {
  const list = [posting("a", { type: "정규직" }), posting("b", { title: "마케터", type: "인턴", on: "2026-12-20T00:00:00Z" }), posting("c", { on: "2026-11-01T00:00:00Z" })];
  const base: RealFilters = { segment: "전체", sort: "최신순", industry: [], place: [], remote: [] }, now = Date.parse("2026-12-28T12:00:00Z");
  const ids = (more: Partial<RealFilters>) => searchRealJobs(list, { ...base, ...more }, [], now).map((j) => j.id);
  expect([ids({}), ids({ groups: ["서비스 기획·PM"] }), ids({ groups: ["서비스 기획·PM", "마케팅·홍보"] })]).toEqual([["a", "b", "c"], ["a", "c"], ["a", "b", "c"]]);
  expect([ids({ type: ["정규직", "인턴"] }), ids({ days: 1 }), ids({ days: 30 })]).toEqual([["a", "b"], ["a"], ["a", "b"]]);
});

it("저장한 공고는 본문까지 남기고, 분석한 때는 비워 둔다", () => {
  const job = posting("a", { title: "[가나] 서비스 기획자", years: 3 }), me = { userId: "u", projects: [], profile: { segment: "경력", skills: [], certificates: [], languages: [], awards: [] } } as unknown as Parameters<typeof realRecord>[0];
  const record = realRecord(me, job, { source: "Greenhouse", company: "가나", text: "서비스 기획자\n주요 업무\n- 서비스를 기획해요\n자격 요건\n- 기획 경력 3년 이상" });
  expect(record).toMatchObject({ companyName: "가나", title: "서비스 기획자", segment: "경력", at: "", source: { url: job.url } });
  expect(record.text).toContain("자격 요건");
  expect(jobTitleOf(posting("x", { title: "[가나]" }))).toBe("[가나]");
  expect([savedRecord([{ ...record, saved: true }], job)?.id, savedRecord([{ ...record, saved: false }], job), savedRecord(undefined, job)]).toEqual([record.id, undefined, undefined]);
});

it("비교함은 세 개까지만 담고, 다시 누르면 뺀다", () => {
  const flip = (list: string[], id: string) => flipCompare(list, id, (x) => x === id);
  expect([flip(["a"], "b"), flip(["a", "b"], "a"), flip(["a", "b", "c"], "d")]).toEqual([["a", "b"], ["b"], ["a", "b", "c"]]);
});
