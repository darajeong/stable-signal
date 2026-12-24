import { describe, expect, it } from "vitest";
import { COMPANY_DIRECTORY, hasPostings, interestLabel, nameKey } from "@/mocks/company-directory";
import { searchCatalog } from "@/mocks/catalog";
import { judgePosting } from "@/features/preferences";
import { PROFILES } from "@/mocks/users";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { INDUSTRIES, REGIONS, ROLE_CATALOG } from "@/mocks/job-options";
import { locationMatches, roleMatches } from "@/features/preferences";

describe("처음 안내에서 고르는 목록", () => {
  const twice = (names: string[]) => names.filter((n, i) => names.indexOf(n) !== i);
  it("같은 이름이 두 번 나오지 않는다", () => {
    expect(twice(ROLE_CATALOG.map((r) => r.name))).toEqual([]);
    expect(twice(COMPANY_DIRECTORY.map((c) => c.name))).toEqual([]);
    expect(twice([...REGIONS, ...INDUSTRIES])).toEqual([]);
  });
  it("줄임말로도 직무를 찾고, 공고에 쓰는 직무는 모두 고를 수 있다", () => {
    for (const [q, name] of [["PM", "Product Manager"], ["서버", "백엔드 개발"], ["HR", "인사"], ["CS", "고객 상담"]]) expect(searchCatalog(ROLE_CATALOG, q).map((r) => r.name)).toContain(name);
    for (const job of JOBS) expect(ROLE_CATALOG.some((r) => roleMatches({ desiredRoles: [r.name] }, job)), ROLES[job.roleKey].name).toBe(true);
  });
  it("모든 공고의 근무지를 지역으로 고를 수 있고, 예전에 고른 '원격 가능'도 원격 공고와 맞는다", () => {
    for (const job of JOBS) expect(REGIONS.some((r) => locationMatches([r], job)), job.location).toBe(true);
    const job = JOBS[0];
    expect(locationMatches(["원격 가능"], { ...job, remote: "원격" })).toBe(true);
  });
  it("실제 공고를 읽어 오는 회사는 공고가 있다고 본다", () => {
    expect(hasPostings(nameKey("크래프톤"))).toBe(true);
    expect(searchCatalog(COMPANY_DIRECTORY, "krafton").map((c) => c.name)).toContain("크래프톤");
  });
});

describe("관심 기업 검색·직접 추가", () => {
  it("공고 있는 회사와 이름만 있는 회사를 함께 찾는다", () => {
    const r = searchCatalog(COMPANY_DIRECTORY, "카카오").map((c) => c.name);
    expect(r).toEqual(expect.arrayContaining(["카카오", "카카오뱅크"]));
    expect(searchCatalog(COMPANY_DIRECTORY, "버킷").map((c) => c.name)).toContain("오늘의집");
  });
  it("직접 추가한 회사는 이름으로 저장하고, 공고 연결 전으로 본다", () => {
    expect(interestLabel(nameKey("동네 스타트업"))).toBe("동네 스타트업");
    expect(hasPostings(nameKey("동네 스타트업"))).toBe(false);
    expect(interestLabel("samsung")).toBe("삼성전자");
    expect(hasPostings("samsung")).toBe(true);
  });
  it("이름으로 추가한 회사가 있어도 알림 판단은 그대로 돌아간다", () => {
    const p = { ...PROFILES.dara, interestCompanies: [...PROFILES.dara.interestCompanies, nameKey("오늘의집")] };
    for (const j of JOBS) expect(() => judgePosting(p, j)).not.toThrow();
  });
});
