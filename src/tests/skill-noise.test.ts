import { describe, expect, it } from "vitest";
import { doubtfulSkills, dropNoise, isAward, realTool } from "@/features/skill-noise";
import type { CareerDocument, CareerProfile, Project } from "@/types";

const doc = (extractedText: string, skills?: string[]) => ({ extractedText, ...(skills && { aiFacts: { skills } }) }) as CareerDocument;

describe("기술과 수상에 잘못 들어간 것", () => {
  it("주소, 파일 이름, 자잘한 도구는 기술이 아니다", () => {
    for (const x of ["127.0.0.1", "127.0.0.1:8000", "localhost:3000", "https://a.io", "a@b.co", "main.py", ".env", "3.12.1", "JSON", "Data Tables", "npm", "PowerShell"]) expect([x, realTool(x)]).toEqual([x, false]);
    for (const x of ["SQL", "R", "C++", ".NET", "Next.js", "Node.js", "GA4", "Power BI", "A/B 테스트", "Python (pandas)", "CI/CD", "n8n"]) expect([x, realTool(x)]).toEqual([x, true]);
  });

  it("상이나 수료를 적은 줄만 수상으로 본다", () => {
    for (const x of ["2024 사내 혁신상 수상", "데이터 공모전 대상", "Academic Honors 장학생 (2018)", "가나과학원 과정 수료 (2025.08)", "우수상 (가상 해커톤)"]) expect([x, isAward(x)]).toEqual([x, true]);
    for (const x of ["## MVP Flow", "### 대상 사용자", "→ Filter (대상 댓글 선별)", "docs: clarify PoC and MVP scope", "대상: 담당자 A, B, C", "이성 간 매칭으로 MVP를 제한할지 여부", "가격·수수료·이동비 등 부담", "현재 기획 및 MVP 개발 단계입니다."]) expect([x, isAward(x)]).toEqual([x, false]);
  });

  it("전에 잘못 들어간 것만 빼고, 직접 적은 것은 남긴다", () => {
    const d = {
      profile: { skills: ["SQL", "127.0.0.1", "npm"], awards: ["## MVP Flow", "대상: 담당자 A", "신규 대상 캠페인 대상 선정", "사내 혁신상 수상", "Dean's List (2018)"] } as unknown as CareerProfile,
      projects: [{ id: "a", tools: ["Git", "127.0.0.1"] }, { id: "b", tools: ["SQL"] }] as Project[], documents: [doc("안내\n대상: 담당자 A\n끝")],
    };
    const made = dropNoise(d);
    expect(made.profile.skills).toEqual(["SQL", "npm"]);
    expect(made.profile.awards).toEqual(["신규 대상 캠페인 대상 선정", "사내 혁신상 수상", "Dean's List (2018)"]);
    expect(made.projects.map((p) => p.tools)).toEqual([["Git"], ["SQL"]]);
    expect(made.projects[1]).toBe(d.projects[1]);
    expect(dropNoise(made)).toBe(made);
  });

  it("자잘한 것은 지우지 않고 물어볼 것으로 모은다", () => {
    const skills = ["SQL", "R", "npm"];
    expect(doubtfulSkills(skills, [doc("", ["SQL"])], [])).toEqual(["R", "npm"]);
    expect(doubtfulSkills(skills, [doc("", ["SQL"])], [{ tools: ["R"] }])).toEqual(["npm"]);
    expect(doubtfulSkills(skills, [], [])).toEqual(["npm"]); // 자료가 없으면 직접 적은 것이다
  });
});
