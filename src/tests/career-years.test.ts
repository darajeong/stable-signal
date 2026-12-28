import { describe, expect, it } from "vitest";
import { matchJob } from "@/features/analysis";
import { ADD_YEARS, knownYears, NO_YEARS } from "@/features/career-years";
import { compareRows, fitSummary, prepTop5, readiness } from "@/features/fit";
import { matchBody } from "@/features/rag/match";
import { buildSeedState } from "@/features/agent/seed";
import type { CareerProfile, JobVersion } from "@/types";

const s = buildSeedState("dara");
const version: Pick<JobVersion, "required" | "preferred"> = { required: [{ id: "y", text: "서비스 기획 경력 3년 이상", competencies: s.projects[0].competencies.slice(0, 1) }], preferred: [] };
const me = (totalYears: number, segment: CareerProfile["segment"] = ""): CareerProfile => ({ ...s.profile, totalYears, segment });
const compare = (profile: CareerProfile) => {
  const m = matchJob({ jobId: "x", userId: "dara", roleKey: "service-planner", version, projects: s.projects, profile });
  return { m, row: compareRows(m, s.projects, profile)[0], ready: readiness(m, profile, 3) };
};

describe("공고가 찾는 경력과 내 총 경력 비교", () => {
  it("적은 연수는 그대로, 신입은 0년, 비워 두었으면 모르는 것으로 본다", () => {
    expect(knownYears(me(2.5, "경력"))).toBe(2.5);
    expect(knownYears(me(0, "신입"))).toBe(0);
    expect(knownYears(me(0, "경력"))).toBeNull();
    expect(knownYears(me(0))).toBeNull();
  });

  it("경력 3년 이상 공고: 신입은 3년 모자라고, 6년은 충족한다", () => {
    expect(compare(me(0, "신입")).row.status).toBe("미충족");
    expect(compare(me(0, "신입")).row.lack).toContain("3년 부족");
    expect(compare(me(6, "경력")).row.status).toBe("충족");
  });

  it("총 경력을 비워 둔 사람에게 0년이나 모자란다고 말하지 않고, 적어 달라고 한다", () => {
    const { m, row, ready } = compare(me(0, "경력"));
    expect(row.status).toBe("확인 필요");
    expect(row).toMatchObject({ lack: NO_YEARS, prep: ADD_YEARS });
    expect(JSON.stringify([m, row, ready])).not.toMatch(/0년|년 부족/);
    expect(ready.verdict).not.toContain("준비 후");
    expect(prepTop5([row], [], []).map((x) => JSON.stringify(x)).join()).toContain("/career/profile");
    expect(matchBody(version, s.projects, me(0, "경력"))).not.toHaveProperty("years", 0);
    expect(JSON.stringify(fitSummary([row], { companyName: "가상회사", responsibilities: [], yearsGap: null }))).toContain("핵심 요건 확인 필요");
  });
});
