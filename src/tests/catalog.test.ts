import { describe, expect, it } from "vitest";
import { canonical, certLabel, CERTIFICATES, langLabel, LANGUAGE_TESTS, searchCatalog, SKILLS } from "@/mocks/catalog";

describe("자동완성 목록", () => {
  it("한글 발음·줄임말로도 찾는다", () => {
    expect(searchCatalog(SKILLS, "파").map((c) => c.name)).toEqual(expect.arrayContaining(["Python", "PowerPoint"]));
    expect(searchCatalog(SKILLS, "태블").map((c) => c.name)[0]).toBe("Tableau");
    expect(searchCatalog(CERTIFICATES, "컴활").map((c) => c.name)).toEqual(["컴퓨터활용능력 1급", "컴퓨터활용능력 2급"]);
    expect(searchCatalog(SKILLS, "")).toEqual([]);
  });

  it("이름으로 시작하는 것을 먼저 보여 준다", () => {
    const r = searchCatalog(SKILLS, "sql").map((c) => c.name);
    expect(r[0]).toBe("SQL");
  });

  it("제각각 적은 값을 정식 이름으로 바꾼다", () => {
    expect(canonical(CERTIFICATES, "구글 애널리틱스 자격", certLabel)).toBe("GAIQ(Google Analytics 인증)");
    expect(canonical(CERTIFICATES, "ADsP", certLabel)).toBe("ADsP(데이터분석 준전문가)");
    expect(canonical(SKILLS, "pandas")).toBe("Python (pandas)");
    expect(canonical(SKILLS, "엑셀")).toBe("Excel");
    expect(canonical(SKILLS, "아무 기술")).toBeNull();
  });

  it("어학은 언어·시험·등급으로 만든다", () => {
    expect(langLabel("영어", "OPIc", "IH")).toBe("영어 OPIc IH");
    expect(LANGUAGE_TESTS["영어"].find((t) => t.name === "TOEIC")?.score?.max).toBe(990);
    expect(LANGUAGE_TESTS["일본어"].find((t) => t.name === "JLPT")?.grades?.[0]).toBe("N1");
  });
});
