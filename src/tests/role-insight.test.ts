import { describe, expect, it } from "vitest";
import { COMP_GUIDE, fillCo, ROLE_INSIGHT, yearsGuide } from "@/mocks/role-insight";
import { ROLES } from "@/mocks/roles";
import { COMPETENCIES } from "@/mocks/competencies";

describe("직무별 입사 후 미리보기 내용", () => {
  const keys = Object.keys(ROLES) as (keyof typeof ROLES)[];

  it.each(keys)("%s: 하루·문제·성장·확장 직무가 빠짐없이 있다", (k) => {
    const r = ROLE_INSIGHT[k];
    expect(r.essence.length).toBeGreaterThan(20);
    expect(r.day.map((d) => d.period)).toEqual(["오전", "오후"]);
    r.day.flatMap((d) => d.items).forEach((it) => { expect(it.time).toMatch(/^\d{2}:\d{2}$/); expect(it.bullets.length).toBeGreaterThanOrEqual(3); });
    expect(r.problem.asIs.length).toBe(r.problem.toBe.length);
    expect(r.growth.map((g) => g.when)).toEqual(["입사 1년 후", "입사 3년 후", "입사 5년 후", "입사 10년 후"]);
    expect(r.tracks.routes).toHaveLength(3);
    expect(r.careers.length).toBeGreaterThanOrEqual(7);
    expect(r.kpis.length).toBeGreaterThanOrEqual(5);
    expect(r.terms.length).toBeGreaterThanOrEqual(5);
  });

  it("필수·우대 풀이가 모든 역량에 있다", () => {
    for (const c of Object.keys(COMPETENCIES)) expect(COMP_GUIDE[c as keyof typeof COMP_GUIDE]).toBeDefined();
  });

  it("연차 문장은 연차 풀이로, 회사 이름은 채워 넣는다", () => {
    expect(yearsGuide("제휴 경력 4년 이상")?.look).toContain("4년");
    expect(yearsGuide("SQL 활용")).toBeNull();
    expect(fillCo("{co}의 CS 정책 이해", "쿠팡")).toBe("쿠팡의 CS 정책 이해");
  });
});
