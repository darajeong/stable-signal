import { expect, it } from "vitest";
import { apiUrlFor, htmlToText, parseJobUrl, toImportedJob } from "@/features/job-import/parse";

it("Greenhouse 주소와 회사 채용 페이지의 gh_jid를 알아본다", () => {
  expect(parseJobUrl("https://www.coupang.jobs/kr/jobs/8354786/%EC%BF%A0?gh_jid=8354786")).toEqual({ kind: "greenhouse", board: "coupang", id: "8354786" });
  expect(parseJobUrl("https://boards.greenhouse.io/acme/jobs/123")).toEqual({ kind: "greenhouse", board: "acme", id: "123" });
  expect(parseJobUrl("job-boards.greenhouse.io/acme/jobs/456")).toEqual({ kind: "greenhouse", board: "acme", id: "456" });
  expect(parseJobUrl("https://careers.example.com/open?gh_jid=77&for=exampleco")).toEqual({ kind: "greenhouse", board: "exampleco", id: "77" });
  expect(apiUrlFor({ kind: "greenhouse", board: "coupang", id: "8354786" })).toBe("https://boards-api.greenhouse.io/v1/boards/coupang/jobs/8354786");
});

it("Lever 주소를 알아본다", () => {
  const id = "0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b";
  expect(parseJobUrl(`https://jobs.lever.co/acme/${id}`)).toEqual({ kind: "lever", company: "acme", id });
  expect(apiUrlFor({ kind: "lever", company: "acme", id })).toBe(`https://api.lever.co/v0/postings/acme/${id}?mode=json`);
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
