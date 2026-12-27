import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/job-import/route";
import { isUrlOnly, jobInputError, jobFileError, JOB_FILE_LIMIT, JOB_TEXT_LIMIT } from "@/features/job-import/input";
import { apiUrlFor, htmlToText, parseJobUrl, toImportedJob } from "@/features/job-import/parse";

it("Greenhouse 주소와 회사 채용 페이지의 gh_jid를 알아본다", () => {
  expect(parseJobUrl("https://www.coupang.jobs/kr/jobs/8354786/%EC%BF%A0?gh_jid=8354786")).toEqual({ kind: "greenhouse", board: "coupang", id: "8354786" });
  expect(parseJobUrl("https://boards.greenhouse.io/acme/jobs/123")).toEqual({ kind: "greenhouse", board: "acme", id: "123" });
  expect(parseJobUrl("job-boards.greenhouse.io/acme/jobs/456")).toEqual({ kind: "greenhouse", board: "acme", id: "456" });
  expect(parseJobUrl("https://careers.example.com/open?gh_jid=77&for=exampleco")).toEqual({ kind: "greenhouse", board: "exampleco", id: "77" });
  expect(parseJobUrl("https://about.daangn.com?gh_jid=5458903003")).toEqual({ kind: "greenhouse", board: "daangn", id: "5458903003" });
  expect(parseJobUrl("https://furiosa.ai/careers?gh_jid=4005770201")).toEqual({ kind: "greenhouse", board: "furiosaai", id: "4005770201" });
  expect(apiUrlFor({ kind: "greenhouse", board: "coupang", id: "8354786" })).toBe("https://boards-api.greenhouse.io/v1/boards/coupang/jobs/8354786");
});

it("Lever 주소를 알아본다", () => {
  const id = "0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b";
  expect(parseJobUrl(`https://jobs.lever.co/acme/${id}`)).toEqual({ kind: "lever", company: "acme", id });
  expect(apiUrlFor({ kind: "lever", company: "acme", id })).toBe(`https://api.lever.co/v0/postings/acme/${id}?mode=json`);
});

it("Ashby 주소를 알아보고 회사 목록에서 그 공고만 꺼낸다", async () => {
  const id = "0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b";
  const url = `https://jobs.ashbyhq.com/42dot/${id}`;
  expect(parseJobUrl(`${url}/application?utm=1`)).toEqual({ kind: "ashby", company: "42dot", id });
  expect(parseJobUrl("https://jobs.ashbyhq.com/42dot")).toBeNull();
  const upstream = vi.fn().mockImplementation(async () => Response.json({ jobs: [{ id: "other", title: "다른 공고", descriptionHtml: "<p>아님</p>" }, { id, title: "백엔드 개발자", descriptionHtml: "<h2>업무</h2><ul><li>API 개발</li></ul>", jobUrl: url }] }));
  vi.stubGlobal("fetch", upstream);
  expect(await (await requestPosting(url)).json()).toMatchObject({ source: "Ashby", url, text: "[42dot] 백엔드 개발자\n\n업무\n\n- API 개발" });
  expect((await requestPosting(url.replace("0f1e", "ffff"))).status).toBe(404);
});

it("SmartRecruiters 주소를 알아보고 하는 일과 요건을 이어 붙인다. 내린 공고는 없는 공고다", async () => {
  const url = "https://jobs.smartrecruiters.com/GanaGroup/744000168213513-advisor";
  expect(parseJobUrl(url)).toEqual({ kind: "smart", company: "GanaGroup", id: "744000168213513" });
  expect(parseJobUrl("https://jobs.smartrecruiters.com/GanaGroup")).toBeNull();
  const row = { name: "품질 담당자", company: { name: "가나" }, location: { city: "Yongin" }, postingUrl: url, jobAd: { sections: { qualifications: { title: "자격 요건", text: "<ul><li>경력 3년</li></ul>" }, jobDescription: { title: "하는 일", text: "<p>품질 관리</p>" }, companyDescription: { title: "소개", text: "" } } } };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json(row)).mockResolvedValueOnce(Response.json({ ...row, active: false })));
  expect(await (await requestPosting(url)).json()).toMatchObject({ source: "SmartRecruiters", company: "가나", url, text: "[가나] 품질 담당자\n\n하는 일\n품질 관리\n\n자격 요건\n- 경력 3년" });
  expect((await requestPosting(url)).status).toBe(404);
});

it("지원하지 않는 주소나 이상한 값은 null", () => {
  expect(parseJobUrl("https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=1")).toBeNull();
  expect(parseJobUrl("https://boards.greenhouse.io/a%2Fb/jobs/1")).toBeNull();
  expect(parseJobUrl("https://www.coupang.jobs/?gh_jid=abc")).toBeNull();
  expect(parseJobUrl("공고 본문입니다")).toBeNull();
});

it("이스케이프된 Greenhouse HTML을 읽기 좋은 글로 바꾼다", () => {
  const html = "&lt;p&gt;&lt;strong&gt;자격 요건&lt;/strong&gt;&lt;/p&gt;&lt;ul&gt;&lt;li&gt;SQL 3년 &amp;amp; Python&lt;/li&gt;&lt;li&gt;협업&lt;/li&gt;&lt;/ul&gt;";
  expect(htmlToText(html)).toBe("자격 요건\n\n- SQL 3년 & Python\n- 협업");
});

it("첫 줄을 [회사] 직무로 만들어 분석이 회사 이름을 읽게 한다", () => {
  const job = toImportedJob({ kind: "greenhouse", board: "coupang", id: "1" }, { title: "운영 관리자", company_name: "Coupang", content: "&lt;p&gt;업무&lt;/p&gt;", absolute_url: "https://x" }, "https://y");
  expect(job.text.split("\n")[0]).toBe("[Coupang] 운영 관리자");
  expect(job).toMatchObject({ source: "Greenhouse", url: "https://x", company: "Coupang" });
});

afterEach(() => vi.unstubAllGlobals());

const requestPosting = (url: string) => GET(new NextRequest(`http://localhost/api/job-import?url=${encodeURIComponent(url)}`));
const greenhouse = "https://boards.greenhouse.io/acme/jobs/123";

it("본문과 링크를 구분하고 입력·첨부 경계값을 검사한다", () => {
  expect(isUrlOnly("jobs.lever.co/acme/test")).toBe(true);
  expect(isUrlOnly("[예시] 직무 설명\nhttps://example.com")).toBe(false);
  expect(jobInputError("공고")).toContain("20자 이상");
  expect(jobInputError("가".repeat(JOB_TEXT_LIMIT))).toBeUndefined();
  expect(jobInputError("가".repeat(JOB_TEXT_LIMIT + 1))).toContain("20,000자");
  expect(jobFileError({ name: "공고.PDF", size: JOB_FILE_LIMIT })).toBeUndefined();
  expect(jobFileError({ name: "공고.pdf", size: JOB_FILE_LIMIT + 1 })).toContain("10MB");
  expect(jobFileError({ name: "공고.txt", size: 0 })).toContain("비어");
  expect(jobFileError({ name: "공고.png", size: 30 })).toBeUndefined();
  expect(jobFileError({ name: "공고.hwp", size: 30 })).toContain("PDF·그림");
});

it("지원 주소에서 본문과 출처를 가져오고 미지원 주소는 요청하지 않는다", async () => {
  const upstream = vi.fn().mockResolvedValue(Response.json({ title: "Analyst", company_name: "Acme", content: "<p>Analyze and report business metrics</p>", absolute_url: greenhouse }));
  vi.stubGlobal("fetch", upstream);
  expect((await requestPosting("https://example.com/posting")).status).toBe(400);
  expect((await requestPosting(`${greenhouse}?${"a".repeat(2000)}`)).status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
  const result = await requestPosting(greenhouse);
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({ source: "Greenhouse", url: greenhouse, text: "[Acme] Analyst\n\nAnalyze and report business metrics" });
  expect(upstream).toHaveBeenCalledWith(apiUrlFor({ kind: "greenhouse", board: "acme", id: "123" }), expect.objectContaining({ redirect: "error" }));
});

it("종료, 빈 본문, 길이 초과, 연결 실패의 응답을 구분한다", async () => {
  const upstream = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(Response.json({ title: "Analyst", content: "" }))
    .mockResolvedValueOnce(Response.json({ content: "A".repeat(JOB_TEXT_LIMIT + 1) }))
    .mockRejectedValueOnce(new TypeError("connection failed"));
  vi.stubGlobal("fetch", upstream);
  for (const [status, detail] of [[404, "공고를 찾지"], [404, "본문이 비어"], [422, "20,000자"], [502, "연결하지"]] as const) {
    const result = await requestPosting(greenhouse);
    expect(result.status).toBe(status);
    expect((await result.json()).detail).toContain(detail);
  }
});
