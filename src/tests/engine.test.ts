import { describe, expect, it } from "vitest";
import { SCENARIOS, runScenario } from "@/features/agent/scenarios";
import { buildSeedState } from "@/features/agent/seed";
import { matchJob, parseJD, analyzeJob } from "@/features/analysis";
import { JOBS, jobToText, currentVersion } from "@/mocks/jobs";
import { PROFILES, PROJECTS } from "@/mocks/users";
import { FINANCIALS, splitQuarter } from "@/mocks/companies";
import { DISCLOSURES } from "@/mocks/disclosures";
import { QUESTIONS } from "@/mocks/interview";
import { buildBaseResumeHtml, htmlToBlocks, generateChanges, applyChanges } from "@/features/resume";

describe("필수 검증 시나리오 S01–S07", () => {
  for (const def of SCENARIOS) {
    it(`${def.id} ${def.title}`, () => {
      const r = runScenario(def);
      expect(r.pass, r.actual).toBe(true);
    });
  }
});

describe("시드 상태 (엔진 재생)", () => {
  it("정다라: ACTION 3건 이상, HOLD 1건 이상, 활동 기록 30건 이상", () => {
    const s = buildSeedState("dara");
    expect(s.activities.length).toBeGreaterThanOrEqual(30);
    expect(s.runs.filter((r) => r.decision === "ACTION").length).toBeGreaterThanOrEqual(3);
    expect(s.runs.filter((r) => r.decision === "HOLD").length).toBeGreaterThanOrEqual(1);
    expect(s.approvals.filter((a) => a.status === "대기").length).toBe(3);
  });
  it("안형준 SILENT, 김서윤 HOLD", () => {
    expect(buildSeedState("hyungjun").runs.find((r) => r.jobId === "lg-tvod")?.decision).toBe("SILENT");
    expect(buildSeedState("seoyun").runs.find((r) => r.jobId === "lg-tvod")?.decision).toBe("HOLD");
  });
  it("SILENT는 알림을 만들지 않는다", () => {
    const s = buildSeedState("dara");
    const silentRuns = s.runs.filter((r) => r.decision === "SILENT");
    expect(silentRuns.every((r) => !r.notified)).toBe(true);
    expect(s.notifications.length).toBe(s.runs.filter((r) => r.decision !== "SILENT").length);
  });
});

describe("Mock 데이터 정합성", () => {
  it("최소 수량", () => {
    expect(JOBS.length).toBe(36);
    expect(Object.keys(FINANCIALS).length).toBe(12);
    expect(DISCLOSURES.length).toBeGreaterThanOrEqual(30);
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(50);
    expect(PROJECTS.filter((p) => p.userId === "dara").length).toBeGreaterThanOrEqual(12);
    expect(JOBS.filter((j) => j.versions.length > 1).length).toBeGreaterThanOrEqual(8);
  });
  it("재무: 손익·재무상태·사업부 합계 일관성", () => {
    for (const fs of Object.values(FINANCIALS)) {
      for (const y of fs.years) {
        expect(y.revenue - y.cogs).toBe(y.grossProfit);
        expect(y.grossProfit - y.sga).toBe(y.operatingIncome);
        expect(y.operatingIncome + y.nonOperating).toBe(y.pretaxIncome);
        expect(y.pretaxIncome - y.tax).toBe(y.netIncome);
        expect(y.totalLiabilities + y.equity).toBe(y.totalAssets);
        expect(y.segments.reduce((a, b) => a + b.revenue, 0)).toBe(y.revenue);
        expect(splitQuarter(y.revenue).reduce((a, b) => a + b, 0)).toBe(y.revenue);
      }
    }
  });
});

describe("분석 로직", () => {
  it("입력 JD가 달라지면 분석 결과가 달라진다", () => {
    const a = parseJD(jobToText(JOBS.find((j) => j.id === "lg-tvod")!));
    const b = parseJD(jobToText(JOBS.find((j) => j.id === "toss-pm")!));
    expect(a.roleKey).toBe("partner-mkt");
    expect(b.roleKey).not.toBe(a.roleKey);
    expect(a.required.length).toBeGreaterThan(0);
  });
  it("적합도: TOP5와 제외 목록이 겹치지 않는다", () => {
    const job = JOBS.find((j) => j.id === "lg-tvod")!;
    const m = matchJob({ jobId: job.id, userId: "dara", roleKey: job.roleKey, version: currentVersion(job), projects: PROJECTS.filter((p) => p.userId === "dara"), profile: PROFILES.dara });
    const top = new Set(m.topProjects.map((t) => t.project.id));
    expect(m.topProjects.length).toBeLessThanOrEqual(5);
    expect(m.excludeProjects.every((e) => !top.has(e.project.id))).toBe(true);
    expect(m.topProjects[0]).toBeDefined();
    expect(analyzeJob(job).day.length).toBeGreaterThanOrEqual(7);
  });
  it("경력기술서 수정안: 변경 적용 시 첫 프로젝트가 데이터 분석 프로젝트가 된다", () => {
    const job = JOBS.find((j) => j.id === "lg-tvod")!;
    const projects = PROJECTS.filter((p) => p.userId === "dara");
    const blocks = htmlToBlocks(buildBaseResumeHtml(PROFILES.dara, "정다라", projects));
    const m = matchJob({ jobId: job.id, userId: "dara", roleKey: job.roleKey, version: currentVersion(job), projects, profile: PROFILES.dara });
    const changes = generateChanges({ blocks, job, match: m, projects }).map((c) => ({ ...c, status: "적용" as const }));
    const out = applyChanges(blocks, changes);
    const firstProject = out.filter((b) => b.tag === "h3")[1];
    expect(firstProject.text).toContain("고객 구매 데이터 분석");
    expect(out.filter((b) => b.tag === "h3" && b.text.includes("고객 구매 데이터 분석")).length).toBe(1);
  });
});
