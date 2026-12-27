import { describe, expect, it } from "vitest";
import { checkFacts, findProfileFacts, sameFact, sameTag, workYears } from "@/features/profile-facts";
import { DOCUMENTS, PROFILES, PROJECTS } from "@/mocks/users";
import type { HistoryAi } from "@/features/site-ai/client";
import type { CareerDocument } from "@/types";

const NOW = new Date("2026-12-20T09:00:00+09:00");
const daraDocs = DOCUMENTS.filter((d) => d.userId === "dara");
const daraProjects = PROJECTS.filter((p) => p.userId === "dara");
const textDoc = (text: string): CareerDocument => ({ id: "t", userId: "x", name: "내_경력기술서.txt", kind: "경력기술서", size: 1, mime: "text/plain", uploadedAt: "", status: "분석 완료", inUse: true, simulated: false, extractedText: text });

const row = { sources: ["이력서"], differs: [], check: "" };
const HISTORY: HistoryAi = {
  schools: [{ ...row, name: "가나대학교", level: "대학교", major: "경영학과 학사", start: "2012-03", end: "2016-02", gpa: "3.8", scale: "4.5", sources: ["이력서", "학력사항"], differs: [{ field: "끝", values: ["2016.02", "2016.08"] }] },
    { ...row, name: "", level: "고등학교", major: "", start: "2009-03", end: "2012-02", gpa: "", scale: "", check: "대학 학력이 있으면 고등학교는 보통 적지 않아요." }],
  companies: [{ ...row, name: "가나미디어", team: "매니저", start: "2023-01", end: "현재" }, { ...row, name: "다라코리아", team: "", start: "2020-01", end: "2020-03", check: "고객사일 수 있어요." }],
  courses: [{ ...row, name: "가나과학원 데이터 과정", start: "2025-03", end: "2025-08", status: "수료" }],
};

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

  it("학력·회사·교육 과정은 자료를 모두 견줘 정리한 이력에서만 온다", () => {
    const aiFacts = { totalYears: 0, currentCompany: "", currentRole: "", skills: [], certificates: [], languages: [], awards: [], education: ["대학교 (2012.03 ~ 2016.02)"], learned: ["선형 회귀: 결정계수"], work: ["고객사 (2020.01 ~ 2020.03)"] };
    const alone = findProfileFacts([{ ...textDoc("학력"), title: "학력사항", aiFacts }], [], NOW);
    expect([alone.education, alone.learned, alone.work]).toEqual([[], [], []]);
    const f = findProfileFacts([{ ...textDoc("학력"), title: "학력사항", aiFacts }], [], NOW, HISTORY);
    expect(f.education[0]).toEqual({ value: "가나대학교 (2012.03 ~ 2016.02) | 경영학과 학사 (3.8 / 4.5)", sources: ["이력서", "학력사항"], ask: false, note: "자료마다 끝난 달이 달라요: 2016.02 / 2016.08" });
    expect([f.education[1].value, f.education[1].ask]).toEqual(["고등학교 (2009.03 ~ 2012.02)", true]);
    // 고객사일 수 있는 회사는 총 경력과 현재 회사에 넣지 않는다
    expect([f.totalYears?.value, f.currentCompany?.value, f.work.length]).toEqual([4, "가나미디어", 2]);
    const once = findProfileFacts([{ ...textDoc("교육 가나과학원 과정 수료 2025.08\nSQL"), name: "https://www.notion.so/abc", title: "학력사항", aiFacts: { ...aiFacts, awards: ["가나과학원 과정 수료 (2025.08)"] } }], [], NOW);
    expect([once.awards.map((x) => x.value), once.skills]).toEqual([["가나과학원 과정 수료 (2025.08)"], []]);
    const learned = (mine: string[]) => checkFacts({ ...PROFILES.dara, education: undefined, learned: mine }, f).find((c) => c.key === "learned")!;
    expect(learned([]).state).toBe("found");
    expect(learned(["가나과학원 데이터 과정: SQL"]).state).toBe("same");
    expect(learned(["다른 과정: 디자인"]).extra).toHaveLength(1);
  });

  it("AI가 읽은 자료에서는 낱말만 보고 수상이나 기술을 찾지 않는다", () => {
    const aiFacts = { totalYears: 0, currentCompany: "", currentRole: "", skills: ["Django", "127.0.0.1", "npm"], certificates: [], languages: [], awards: [], education: [], learned: [], strengths: ["협업: 디자이너와 일정 조율"] };
    const f = findProfileFacts([{ ...textDoc("## MVP Flow\n### 대상 사용자\n대상: 담당자 A, B\nR 타입 사용자\n생년월일: 1990.1.2\n성별: 여"), aiFacts }], [], NOW);
    expect([f.awards, f.skills.map((x) => x.value), f.strengths.length]).toEqual([[], ["Django"], 1]);
    expect([f.resumeBirth?.value, f.gender?.value]).toEqual(["1990-01-02", "여성"]);
  });

  it("같은 학교는 한 번만, 다른 학위는 따로 본다", () => {
    expect(sameFact("education", "가나대학교 (2012.03 ~ 2016.02) | 경영학과 학사", "가나대학교 경영학과 (2016.02)")).toBe(true);
    expect(sameFact("education", "가나대학교 (2012.03 ~ 2016.02) | 경영학과 학사", "가나대학교 (2017.03 ~ 2019.02) | 통계학 석사")).toBe(false);
  });

  it("회사에 다닌 기간은 겹치는 달을 한 번만 센다", () => {
    expect(workYears(["가 (2020.01 ~ 2020.12)", "나 (2020.07 ~ 2021.06)", "기간 없는 회사"], NOW)).toBe(1.5);
    expect(workYears(["가 (2026.01 ~ 현재)"], NOW)).toBe(1);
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

});
