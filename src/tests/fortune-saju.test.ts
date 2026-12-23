import { describe, expect, it } from "vitest";
import { dayStem, elementOfYear, expectedQuestion, relationOf, sajuReading, stemLabel, yearStem, zodiacOf } from "@/features/fortune-saju";
import { PROJECTS } from "@/mocks/users";
import { TAROT } from "@/mocks/personal";

describe("사주로 보는 오늘의 면접 기운", () => {
  it("태어난 해의 천간은 입춘(2월 4일) 기준으로 바뀐다", () => {
    expect(stemLabel(yearStem("1984-06-01"))).toBe("갑(木)"); // 갑자년
    expect(stemLabel(yearStem("1993-05-12"))).toBe("계(水)"); // 계유년
    expect(yearStem("1994-01-20")).toBe(yearStem("1993-05-12")); // 입춘 전이면 앞 해
    expect(elementOfYear("1990-03-01")).toBe("금"); // 경오년
    expect(zodiacOf("1990-03-01")).toBe("말띠");
    expect(zodiacOf("1990-01-01")).toBe("뱀띠"); // 입춘 전이라 1989년 기사년
  });
  it("오늘 일진의 천간: 2000-01-01은 무오일, 열흘마다 같은 천간", () => {
    expect(stemLabel(dayStem("2000-01-01"))).toBe("무(土)");
    expect(dayStem("2000-01-11")).toBe(dayStem("2000-01-01"));
    expect(dayStem("1999-12-31")).toBe(3); // 하루 전은 정
  });
  it("상생·상극 관계를 고른다", () => {
    expect(relationOf("목", "목")).toBe("같은 기운");
    expect(relationOf("화", "목")).toBe("도와주는 기운"); // 목생화
    expect(relationOf("목", "화")).toBe("내가 쏟는 기운");
    expect(relationOf("토", "목")).toBe("누르는 기운"); // 목극토
    expect(relationOf("목", "토")).toBe("내가 이끄는 기운");
  });
  it("한 줄 해석과 팁을 만든다", () => {
    const r = sajuReading("1993-05-12", "2026-12-21");
    expect(r.me).toBe("수");
    expect(r.title.length).toBeGreaterThan(5);
    expect(r.tip.length).toBeGreaterThan(5);
  });
});

describe("오늘의 예상 질문", () => {
  it("카드마다 질문이 있고, 프로젝트를 엮는 카드는 내 프로젝트 이름을 넣는다", () => {
    for (const card of TAROT) expect(expectedQuestion(card.id, PROJECTS, 3).question).toMatch(/[?？]$/);
    const q = expectedQuestion("bridge", PROJECTS, 0);
    expect(q.project).toBeTruthy();
    expect(q.question).toContain(q.project!.name);
    expect(q.tip).toContain(q.project!.quantitative[0]);
  });
  it("프로젝트가 없으면 일반 질문으로", () => {
    const q = expectedQuestion("bridge", [], 0);
    expect(q.project).toBeUndefined();
    expect(q.question).toContain("지금까지의 경험");
  });
});
