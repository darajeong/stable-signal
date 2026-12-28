import { describe, expect, it } from "vitest";
import { analyzeJob, matchJob } from "@/features/analysis";
import { compareRows, objectiveItems, prepTop5, readiness, subjectiveItems } from "@/features/fit";
import { buildSavedReport } from "@/features/saved-report";
import { buildSeedState } from "@/features/agent/seed";
import { correctLgPosting, currentVersion, JOBS, LG_ANALYSIS_ID } from "@/mocks/jobs";
import { jobPostingSections } from "@/mocks/jd-text";
import { JD_DETAIL } from "@/mocks/jd-detail";
import { recordId } from "@/features/job-history";

const s = buildSeedState("dara");
const J = (id: string) => JOBS.find((j) => j.id === id)!;
const setup = (id: string) => {
  const job = J(id);
  const m = matchJob({ jobId: id, userId: "dara", roleKey: job.roleKey, version: currentVersion(job), projects: s.projects, profile: s.profile });
  return { job, m, a: analyzeJob(job) };
};

describe("공고 원문 (예시 공고 36건)", () => {
  it("모든 예시 공고에 포지션 소개와 회사별 업무가 있고, 원문에 들어간다", () => {
    expect(JOBS).toHaveLength(36);
    for (const j of JOBS) {
      expect(JD_DETAIL[j.id], j.id).toBeDefined();
      const jd = jobPostingSections(j);
      expect(jd.sections.map((x) => x.title)).toEqual(expect.arrayContaining(["회사 소개", "포지션 소개", "담당 업무", "자격 요건", "우대 사항", "근무 조건", "전형 절차"]));
      expect(currentVersion(j).responsibilities[0]).toBe(JD_DETAIL[j.id].tasks[0].text);
    }
  });
});

describe("나와의 적합도", () => {
  it("LG의 구매 로그 경험을 연결하고 정정 공고의 실무 기간은 확인 대상으로 남긴다", () => {
    const { job, m } = setup("lg-tvod");
    const result = m.required.find((row) => row.req.id === LG_ANALYSIS_ID);
    expect(result?.evidence[0]?.projectId).toBe("p-data");
    expect(result?.status).toBe("충족");
    const v3 = matchJob({ jobId: job.id, userId: s.userId, roleKey: job.roleKey,
      version: correctLgPosting(currentVersion(job)), projects: s.projects, profile: s.profile });
    const corrected = compareRows(v3, s.projects, s.profile).find((row) => row.id === LG_ANALYSIS_ID);
    expect(corrected?.status).toBe("확인 필요");
    expect(corrected?.lack).toContain("실제 데이터 분석 실무 기간");
  });

  it("삼성의 시장 조사와 재무 근거를 나누고 전략 기간과 컨설팅 실무를 확인 대상으로 남긴다", () => {
    const { m } = setup("samsung-gbs");
    expect(m.required.find((row) => row.req.text === "시장 조사")?.evidence[0]?.projectId).toBe("p-sea");
    expect(m.required.find((row) => row.req.text === "재무 분석")?.evidence[0]?.projectId).toBe("p-kaist");
    expect(m.required.find((row) => row.req.text.includes("3년 이상"))?.status).toBe("확인 필요");
    expect(m.preferred.find((row) => row.req.text === "컨설팅 경력")?.status).toBe("부분 충족");
    expect(m.topProjects.find((row) => row.project.id === "p-kaist")?.jdQuote).toBe("재무 분석");
  });
  it("지원 가능 판단: 경력이 크게 모자라면 '준비 후 도전'", () => {
    const { job, m } = setup("coupang-customer-insight");
    expect(readiness(m, s.profile, job.careerMin).verdict).toBe("지금 지원 가능");
    expect(readiness(m, { ...s.profile, totalYears: 0, segment: "신입" }, 5).verdict).toBe("1~2년 준비 후 도전");
  });

  it("요구사항별 비교: 모든 필수·우대가 한 줄씩, 미충족엔 부족한 것과 준비할 것이 있다", () => {
    const { m } = setup("samsung-gbs");
    const rows = compareRows(m, s.projects, { ...s.profile, totalYears: 1 });
    expect(rows).toHaveLength(m.required.length + m.preferred.length);
    const years = rows.find((r) => r.text.includes("3년 이상"))!;
    expect(years.lack).toContain("2년 부족");
    for (const r of rows.filter((x) => x.status === "미충족")) { expect(r.lack).not.toBe("—"); expect(r.prep.length).toBeGreaterThan(5); }
  });

  it("객관적 준비사항: 직접 고친 수준이 추정값보다 우선한다", () => {
    const { job, m, a } = setup("toss-data-analyst");
    const base = objectiveItems({ roleKey: job.roleKey, competencies: a.competencies, m, projects: s.projects, profile: s.profile, careerMin: job.careerMin, reqTexts: [] });
    const sql = base.find((o) => o.id === "t:SQL")!;
    expect(sql.current).toBe(sql.auto);
    const fixed = objectiveItems({ roleKey: job.roleKey, competencies: a.competencies, m, projects: s.projects, profile: s.profile, careerMin: job.careerMin, reqTexts: [], levels: { "t:SQL": 1 } });
    expect(fixed.find((o) => o.id === "t:SQL")!.current).toBe(1);
    const withYears = objectiveItems({ roleKey: job.roleKey, competencies: a.competencies, m, projects: s.projects, profile: s.profile, careerMin: 3, reqTexts: [] });
    expect(withYears.find((o) => o.id === "years")?.need).toBe(3);
  });

  it("준비할 것 상위 5개: 최대 5개, 겹치지 않는다", () => {
    const { job, m, a } = setup("skhynix-ai-strategy");
    const rows = compareRows(m, s.projects, s.profile);
    const obj = objectiveItems({ roleKey: job.roleKey, competencies: a.competencies, m, projects: s.projects, profile: s.profile, careerMin: job.careerMin, reqTexts: [] });
    const subj = subjectiveItems({ m, projects: s.projects, practiceCount: 0, hasResume: false, industry: "반도체", jobId: job.id, companyId: job.companyId });
    const top = prepTop5(rows, obj, subj, job.id);
    expect(top.length).toBeLessThanOrEqual(5);
    expect(new Set(top.map((t) => t.title)).size).toBe(top.length);
    expect(subj.find((x) => x.name === "면접 대응")!.ok).toBe(false);
  });
});

describe("관심 공고 종합 리포트", () => {
  it("공통 요구사항을 'n개 중 m개'로 세고, 지원 가능·도전으로 나눈다", () => {
    const ids = ["coupang-customer-insight", "baemin-customer-insight", "naver-customer-insight", "toss-data-analyst", "samsung-gbs"];
    const recs = ids.map((id) => { const j = J(id); return { id: recordId({ jobId: id }), kind: "catalog" as const, jobId: id, companyName: "x", title: currentVersion(j).title, roleKey: j.roleKey, segment: "경력" as const, at: "", saved: true, requiredMet: 0, requiredTotal: 0 }; });
    const rep = buildSavedReport(recs, s.projects, s.profile);
    expect(rep.total).toBe(5);
    expect(rep.now.length + rep.later.length).toBe(5);
    expect(rep.common[0].count).toBeGreaterThanOrEqual(rep.common[rep.common.length - 1].count);
    expect(rep.common.every((c) => c.count <= 5 && c.covered <= c.count)).toBe(true);
    expect(rep.study.length).toBeLessThanOrEqual(5);
  });

  it("직접 분석한 공고도 본문으로 함께 센다", () => {
    const text = "[회사] 가나다컴퍼니\n[포지션] 데이터 분석가\n자격 요건\n- SQL 활용 데이터 분석 경력 3년 이상\n- 대시보드 리포트 작성\n우대 사항\n- Python";
    const recs = [
      { id: "c-1", kind: "custom" as const, companyName: "가나다", title: "데이터 분석가", roleKey: "data-analyst" as const, segment: "경력" as const, text, at: "", saved: true, requiredMet: 0, requiredTotal: 0 },
      { id: recordId({ jobId: "toss-data-analyst" }), kind: "catalog" as const, jobId: "toss-data-analyst", companyName: "토스", title: "Data Analyst", roleKey: "data-analyst" as const, segment: "경력" as const, at: "", saved: true, requiredMet: 0, requiredTotal: 0 },
    ];
    expect(buildSavedReport(recs, s.projects, s.profile).total).toBe(2);
  });
});

describe("종합 적합도 요약", () => {
  it("강점은 충족 요건에서 최대 3개, 보완할 역량은 충족 못 한 요건에서 겹치지 않게", async () => {
    const { fitSummary } = await import("@/features/fit");
    const { job, m, a } = setup("lg-tvod");
    const rows = compareRows(m, s.projects, s.profile);
    const sum = fitSummary(rows, { companyName: "LG전자", responsibilities: a.responsibilities.map((r) => r.text), yearsGap: 0 });
    expect(sum.counts.total).toBe(rows.length);
    expect(sum.counts.ok + sum.counts.check).toBe(rows.length);
    expect(sum.strengths.length).toBeLessThanOrEqual(3);
    expect(new Set(sum.gaps.map((g) => g.name)).size).toBe(sum.gaps.length);
    expect(sum.judgment.length).toBeGreaterThan(10);
    // 경력이 모자라면 '핵심 요건 보완 필요'와 '실무 경력 요건'
    const p1 = { ...s.profile, totalYears: 1 };
    const m1 = matchJob({ jobId: job.id, userId: "dara", roleKey: job.roleKey, version: currentVersion(job), projects: s.projects, profile: p1 });
    const short = fitSummary(compareRows(m1, s.projects, p1), { companyName: "LG전자", responsibilities: [], yearsGap: job.careerMin - 1 });
    expect(short.verdict.text).toBe("핵심 요건 보완 필요");
    expect(short.gaps.some((g) => g.name === "실무 경력 요건")).toBe(true);
    expect(short.checks).toContain("필수 경력 기간");
  });
});
