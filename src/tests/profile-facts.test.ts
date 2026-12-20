import { describe, expect, it } from "vitest";
import { autoFillProfile, checkFacts, findProfileFacts, sameTag } from "@/features/profile-facts";
import { DOCUMENTS, PROFILES, PROJECTS } from "@/mocks/users";
import type { CareerDocument, CareerProfile } from "@/types";

const NOW = new Date("2026-12-20T09:00:00+09:00");
const daraDocs = DOCUMENTS.filter((d) => d.userId === "dara");
const daraProjects = PROJECTS.filter((p) => p.userId === "dara");
const empty: CareerProfile = { ...PROFILES.dara, segment: "신입", totalYears: 0, currentCompany: "", currentRole: "", skills: [], certificates: [], languages: [], awards: [] };
const textDoc = (text: string): CareerDocument => ({ id: "t", userId: "x", name: "내_경력기술서.txt", kind: "경력기술서", size: 1, mime: "text/plain", uploadedAt: "", status: "분석 완료", inUse: true, simulated: false, extractedText: text });

describe("자료 → 내 정보", () => {
  it("같은 기술 이름은 괄호·설명이 달라도 하나로 본다", () => {
    expect(sameTag("SQL(BigQuery)", "SQL")).toBe(true);
    expect(sameTag("ADsP(데이터분석 준전문가)", "ADsP")).toBe(true);
    expect(sameTag("Python 기초", "Python(pandas)")).toBe(true);
    expect(sameTag("Figma", "SQL")).toBe(false);
  });

  it("데모 자료(본문 없음)는 프로젝트 기간·소속·도구와 자격증 파일 이름으로만 찾는다", () => {
    const f = findProfileFacts(daraDocs, daraProjects, NOW);
    expect(f.currentCompany?.value).toBe("(가상) 스트림온 미디어커머스");
    expect(f.totalYears?.note).toContain("최소");
    expect(f.segment?.value).toBe("경력");
    expect(f.certificates.map((c) => c.value)).toContain("ADsP");
    expect(f.skills.some((s) => s.value === "Tableau" && s.sources[0].startsWith("프로젝트"))).toBe(true);
    expect(f.currentRole).toBeUndefined(); // 근거가 없으면 지어내지 않는다
    expect(f.languages).toEqual([]);
  });

  it("본문이 있는 자료에서는 경력·회사·직무·자격증·어학·수상·기술을 찾는다", () => {
    const f = findProfileFacts([textDoc("총 경력 4.5년\n현재 회사: 가나다 커머스\n직무: CRM 마케터\nSQLD 취득, OPIc IH\n- 2024 사내 혁신상 수상\nSQL과 Braze로 캠페인 자동화")], [], NOW);
    expect(f.totalYears).toEqual({ value: 4.5, sources: ["내_경력기술서.txt"] });
    expect(f.currentCompany?.value).toBe("가나다 커머스");
    expect(f.currentRole?.value).toBe("CRM 마케터");
    expect(f.certificates.map((c) => c.value)).toContain("SQLD");
    expect(f.languages.map((c) => c.value)).toContain("OPIc IH");
    expect(f.awards.map((c) => c.value)).toContain("2024 사내 혁신상 수상");
    expect(f.skills.map((c) => c.value)).toEqual(expect.arrayContaining(["SQL", "Braze"]));
  });

  it("dara 프로필과 비교하면 회사·자격증은 '같음', 프로젝트에만 있는 도구는 새 값으로 보여 준다", () => {
    const checks = checkFacts(PROFILES.dara, findProfileFacts(daraDocs, daraProjects, NOW));
    const by = Object.fromEntries(checks.map((c) => [c.key, c]));
    expect(by.currentCompany.state).toBe("same");
    expect(by.totalYears.state).toBe("same"); // 6.3년 ≥ 최소 경력
    expect(by.currentRole.state).toBe("none");
    expect(by.certificates.confirmed?.["ADsP(데이터분석 준전문가)"]).toEqual(["ADsP_합격증.png"]);
    expect(by.skills.extra?.length).toBeGreaterThan(0);
    expect(by.skills.extra?.some((x) => x.value === "Tableau")).toBe(false); // 이미 있음
  });

  it("자동 채우기는 빈 칸만 채우고 이미 적은 값은 건드리지 않는다", () => {
    const f = findProfileFacts(daraDocs, daraProjects, NOW);
    const r = autoFillProfile(empty, f);
    expect(r.filled).toEqual(expect.arrayContaining(["currentCompany", "totalYears", "segment", "skills", "certificates"]));
    expect(r.next.currentCompany).toBe("(가상) 스트림온 미디어커머스");
    expect(r.sources.certificates).toEqual(["ADsP_합격증.png"]);
    const kept = autoFillProfile(PROFILES.dara, f);
    expect(kept.next.currentCompany).toBe(PROFILES.dara.currentCompany);
    expect(kept.next.skills).toEqual(PROFILES.dara.skills);
    expect(kept.filled).toEqual([]);
  });
});
