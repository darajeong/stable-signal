import { describe, expect, it } from "vitest";
import { COMPANY_DIRECTORY, hasPostings, interestLabel, nameKey } from "@/mocks/company-directory";
import { searchCatalog } from "@/mocks/catalog";
import { judgePosting } from "@/features/preferences";
import { PROFILES } from "@/mocks/users";
import { JOBS } from "@/mocks/jobs";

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
