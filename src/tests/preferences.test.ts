import { describe, expect, it } from "vitest";
import { judgePosting, locationMatches, previewPrefs, workStyleMatches } from "@/features/preferences";
import { makeEvent, processEvent } from "@/features/agent/engine";
import { buildSeedState } from "@/features/agent/seed";
import { PROFILES } from "@/mocks/users";
import { JOBS } from "@/mocks/jobs";

const J = (id: string) => JOBS.find((j) => j.id === id)!;
const dara = PROFILES.dara;

describe("희망 조건 → 공고 판단", () => {
  it("희망 직무가 다르면 조용히 제외하고, 이유에 직무 이름을 남긴다", () => {
    const r = judgePosting(dara, J("toss-data-analyst"));
    expect(r).toEqual(expect.objectContaining({ decision: "조용히 제외", code: "NOT_RELEVANT" }));
    expect(r.detail).toContain("데이터 분석");
  });

  it("지역·근무 형태·규모가 다르면 조용히 제외 (관심 기업·지원 중인 공고는 예외)", () => {
    const job = J("skhynix-new-biz"); // 경기 이천시
    expect(judgePosting(dara, job).code).toBe("PREF_LOCATION");
    expect(judgePosting({ ...dara, interestCompanies: [...dara.interestCompanies, job.companyId] }, job).decision).toBe("알림");
    const applied = judgePosting(dara, job, { appliedJobIds: [job.id] });
    expect(applied.decision).toBe("알림");
    expect(applied.detail).toContain("지원 관리");
    expect(judgePosting({ ...dara, locations: ["서울", "경기"] }, job).code).not.toBe("PREF_LOCATION");
  });

  it("지역·근무 형태 맞추기 규칙", () => {
    const seoul = { ...J("toss-pm"), location: "서울 강남구", remote: "출근" as const };
    expect(locationMatches(["서울"], seoul)).toBe(true);
    expect(locationMatches(["경기 성남시"], seoul)).toBe(false);
    expect(locationMatches([], seoul)).toBe(true);
    expect(locationMatches(["원격"], { ...seoul, remote: "원격" })).toBe(true);
    expect(workStyleMatches(["하이브리드"], "원격")).toBe(true);
    expect(workStyleMatches(["하이브리드"], "출근")).toBe(false);
    expect(workStyleMatches(["원격"], "하이브리드")).toBe(false);
    expect(workStyleMatches(["출근"], "원격")).toBe(true);
  });

  it("공고 연봉 상한이 희망 연봉보다 낮으면 '확인 필요'", () => {
    const job = { ...J("lg-tvod"), salaryMax: 6000 };
    const r = judgePosting({ ...dara, desiredSalary: 7200 }, job);
    expect(r).toEqual(expect.objectContaining({ decision: "확인 필요", code: "PREF_SALARY" }));
    expect(judgePosting({ ...dara, desiredSalary: 0 }, job).decision).toBe("알림");
    expect(judgePosting({ ...dara, desiredSalary: 7200 }, { ...job, salaryMax: undefined }).decision).toBe("알림");
  });

  it("미리보기는 판단 결과를 세고 이유별로 묶는다", () => {
    const p = previewPrefs(dara, JOBS);
    expect(p.total).toBe(JOBS.length);
    expect(p.counts["알림"] + p.counts["조용히 제외"] + p.counts["확인 필요"]).toBe(JOBS.length);
    expect(p.byCode.find((g) => g.code === "NOT_RELEVANT")?.jobs.length).toBeGreaterThan(0);
    expect(p.alerts.every((a) => !!a.detail)).toBe(true);
    // 희망 직무를 비우면 전부 제외
    expect(previewPrefs({ ...dara, desiredRoles: [] }, JOBS).counts["알림"]).toBe(0);
  });
});

describe("엔진이 희망 조건으로 판단하고 이유를 기록한다", () => {
  it("희망 지역과 다른 새 공고 → SILENT · PREF_LOCATION, 기록에 근무지가 남는다", () => {
    const s = buildSeedState("dara");
    s.applications = s.applications.filter((a) => a.jobId !== "skhynix-new-biz");
    const r = processEvent(s, makeEvent("dara", "JOB_CREATED", "skhynix-new-biz", J("skhynix-new-biz").currentVersion));
    expect(r.decision).toBe("SILENT");
    expect(r.reasonCode).toBe("PREF_LOCATION");
    expect(r.run.reason).toContain("경기 이천시");
    expect(r.run.steps.at(-1)?.label).toBe("희망 조건과 공고 비교");
    expect(r.state.notifications.length).toBe(s.notifications.length); // 알림 없음
  });

  it("희망 연봉보다 낮은 공고 → HOLD · PREF_SALARY, 확인 알림을 만든다", () => {
    const s = buildSeedState("dara");
    s.profile = { ...s.profile, desiredSalary: 20000 };
    s.applications = s.applications.filter((a) => a.jobId !== "cjenm-partner-mkt");
    const job = J("cjenm-partner-mkt");
    if (job.salaryMax === undefined) return; // 연봉을 안 적은 공고면 판단하지 않는다
    const r = processEvent(s, makeEvent("dara", "JOB_CREATED", job.id, job.currentVersion));
    expect(r.decision).toBe("HOLD");
    expect(r.reasonCode).toBe("PREF_SALARY");
    expect(r.run.reason).toContain("희망 연봉");
    expect(r.state.notifications.length).toBe(s.notifications.length + 1);
  });

  it("🔔 변경 알림을 켠 공고는 희망 직무·지역과 달라도 조용히 빼지 않는다", () => {
    const job = J("toss-data-analyst");
    expect(judgePosting(dara, job).decision).toBe("조용히 제외");
    const r = judgePosting(dara, job, { watchedJobIds: [job.id] });
    expect(r.decision).toBe("알림");
    expect(r.detail).toBe("변경 알림을 켠 공고");
  });
});

describe("에이전트 엔진 + 변경 알림", () => {
  it("변경 알림을 켠 공고는 희망 조건 밖이어도 공고 변경을 조용히 넘기지 않는다", () => {
    const base = buildSeedState("dara");
    const job = J("toss-data-analyst");
    const off = processEvent({ ...base, monitoredJobs: [] }, makeEvent("dara", "JOB_UPDATED", job.id, 2));
    expect(off.reasonCode).toBe("NOT_RELEVANT");
    const on = processEvent({ ...base, monitoredJobs: [job.id] }, makeEvent("dara", "JOB_UPDATED", job.id, 2));
    expect(on.reasonCode).not.toBe("NOT_RELEVANT");
  });
});
