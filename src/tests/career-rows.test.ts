import { describe, expect, it } from "vitest";
import { historyDocs, historyKey, replaceOldImports, sameDocs, sourcesOf, unsure } from "@/features/career-history";
import { factsText, fillEmpty, findProfileFacts } from "@/features/profile-facts";
import { activityLine, certLine, certName, companyLine, courseLine, parseActivity, parseCert, parseCompany, parseCourse, parseSchool, parseSkills, recentFirst, sameRow, schoolLine, skillsLine } from "@/features/career-rows";
import { sameFact } from "@/features/profile-facts";
import type { HistoryAi } from "@/features/site-ai/client";
import type { CareerDocument } from "@/types";

describe("학력·회사·교육 과정 줄 ↔ 칸", () => {
  it("저장한 줄을 칸으로 나눴다가 다시 합치면 그대로다", () => {
    for (const line of ["가나대학교 (2012.03 ~ 2016.02) | 경영학과 학사 (3.8 / 4.5)", "가나대학교 (2023.03 ~ 현재) | 통계학 석사", "가나대학교 (2016.02) | 경영학과", "Gana University (US) (2011.03 ~ 2015.02) | B.A. in History (3.6 / 4)", "다라고등학교", "가나대학교 | (3.8 / 4.5)"]) expect(schoolLine(parseSchool(line))).toBe(line);
    for (const line of ["가나미디어 (2018.04 ~ 2024.06) | 광고 분석팀 / 매니저", "가나미디어 (2018.04 ~ 현재)", "가나미디어 (2018.04 ~)", "가나미디어"]) expect(companyLine(parseCompany(line))).toBe(line);
    for (const line of ["가나과학원 데이터 과정 (2025.03 ~ 2025.08, 수료): 통계, SQL", "가나과학원 데이터 과정 (2025.03 ~ 2025.08, 수강 중)", "가나과학원 데이터 과정 (수료)", "가나과학원 데이터 과정"]) expect(courseLine(parseCourse(line))).toBe(line);
  });

  it("자격증·활동·기술도 나눴다가 합치면 그대로다", () => {
    for (const line of ["ADsP – 한국데이터산업진흥원 (2021.05.29)", "가나 자격 2급 (2020.11)", "ADsP(데이터분석 준전문가)", "MOS Excel 2016", "다라 면허 – 가나청 (2009)"]) expect(certLine(parseCert(line))).toBe(line);
    for (const line of ["가나 봉사단 (2011.03 – 2012.02)", "Campus Guide (2011.03 – 현재)", "학생회"]) expect(activityLine(parseActivity(line))).toBe(line);
    for (const line of ["Data Analysis: SQL, Python (pandas, NumPy)", "SQL, Word"]) expect(skillsLine(parseSkills(line))).toBe(line);
    expect(parseCert("가나 자격 2급 - 다라협회, 2020년 11월 30일 취득")).toEqual({ name: "가나 자격 2급", issuer: "다라협회", date: "2020.11.30" });
    expect(certName("ADsP – 한국데이터산업진흥원 (2021.05.29)")).toBe("ADsP");
    expect(skillsLine({ name: "빈 묶음", items: [] })).toBe("");
  });

  it("같은 자격증인지는 이름으로 보고, 다시 딴 것은 따로 본다", () => {
    expect(sameFact("certificates", "ADsP", "데이터 ADsP – 가나원 (2021.05.29)")).toBe(true);
    expect(sameFact("certificates", "ADsP(데이터분석 준전문가)", "ADsP – 가나원 (2021.05.29)")).toBe(true);
    expect(sameFact("certificates", "가나 인증 – 다라 (2019.02)", "가나 인증 – 다라 (2021.05.29)")).toBe(false);
    expect(sameFact("certificates", "가나 자격 1급", "가나 자격 2급")).toBe(false);
  });

  it("칸마다 알맞은 값이 들어간다", () => {
    expect(parseSchool("가나대학교 (2012.03 ~ 2016.02) | 경영학과 학사 (3.8 / 4.5)")).toEqual({ name: "가나대학교", major: "경영학과 학사", start: "2012-03", end: "2016-02", gpa: "3.8", scale: "4.5" });
    expect(parseCompany("가나미디어 (2018.04 ~ 현재) | 매니저")).toEqual({ name: "가나미디어", team: "매니저", start: "2018-04", end: "현재" });
    expect(parseCourse("가나과학원 데이터 과정 (2025.03.04 ~ 2025.08.11, 수료 예정): SQL")).toEqual({ name: "가나과학원 데이터 과정", start: "2025-03", end: "2025-08", status: "수료 예정", topics: "SQL" });
  });

  it("다른 모양으로 적은 날짜와 학점도 읽는다", () => {
    expect(parseSchool("가나대학교 | 2012년 3월 입학 ~ 2016년 02월 졸업 | 경영학과 | 3.85 / 4.5")).toEqual({ name: "가나대학교", major: "경영학과", start: "2012-03", end: "2016-02", gpa: "3.85", scale: "4.5" });
    expect(parseCompany("가나미디어 | 2018-04-16 ~ 2024-06-30 | 영업본부 / 사원")).toEqual({ name: "가나미디어", team: "영업본부 / 사원", start: "2018-04", end: "2024-06" });
  });

  it("같은 학교를 알아보고, 최근 것부터 놓는다", () => {
    expect(sameRow("work", "가나미디어 (2018.04 ~ 2024.06) | 매니저", "가나미디어 코리아 (2018.05)")).toBe(true);
    expect(sameRow("work", "가나미디어 (2018.04 ~ 2019.06)", "가나미디어 (2022.01 ~ 현재)")).toBe(false);
    expect(sameRow("education", "", "가나대학교")).toBe(false);
    expect(recentFirst("work", ["가 (2014.01 ~ 2016.01)", "나 (2016.02 ~ 현재)", "다 (2018.01 ~ 2019.01)"]).map((x) => x[0])).toEqual(["나", "다", "가"]);
  });
});

const doc = (id: string, kind: CareerDocument["kind"], more: Partial<CareerDocument> = {}): CareerDocument => ({ id, userId: "u", name: id, kind, size: 1, mime: "text/plain", uploadedAt: "", status: "분석 완료", inUse: true, simulated: false, extractedText: `${id}에 적힌 학력과 회사 이야기. 전화 010-1234-5678`, ...more });

describe("이력 찾기에 보내는 자료", () => {
  it("이력이 적히는 자료만, 경력기술서부터, 개인정보를 가리고 보낸다", () => {
    const docs = historyDocs([doc("노트", "교육 자료"), doc("이력", "이력서"), doc("코드", "기타", { url: "https://github.com/a/b" }), doc("기획", "프로젝트 기획서"), doc("경력", "경력기술서"), doc("꺼 둔 것", "이력서", { inUse: false }), doc("빈 것", "이력서", { extractedText: "" })]);
    expect(docs.map((x) => x.id)).toEqual(["경력", "이력"]);
    expect(docs[0].text).toContain("[전화번호]");
    expect(historyKey(docs)).toBe(historyKey(structuredClone(docs)));
    expect(historyKey(docs)).not.toBe(historyKey(docs.slice(1)));
    expect(historyKey([])).toBe("");
  });

  it("아무리 길어도 서버가 받는 길이를 넘지 않는다", () => {
    const docs = historyDocs(Array.from({ length: 14 }, (_, i) => doc(`d${i}`, "이력서", { extractedText: "가".repeat(70_000) })));
    expect(docs.length).toBeLessThanOrEqual(12);
    expect(docs.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(240_000);
  });
});

describe("전에 잘못 넣은 줄 정리", () => {
  const row = { sources: ["이력서"], differs: [], check: "" };
  const found: HistoryAi = {
    schools: [{ ...row, name: "가나대학교", level: "대학교", major: "경영학과", start: "2012-03", end: "2016-02", gpa: "", scale: "" }],
    companies: [{ ...row, name: "가나미디어", team: "매니저", start: "2018-04", end: "2024-06" }, { ...row, name: "다라코리아", team: "", start: "2019-01", end: "2019-03", check: "고객사일 수 있어요." }],
    courses: [],
  };
  const aiFacts = { totalYears: 0, currentCompany: "", currentRole: "", skills: [], certificates: [], languages: [], awards: [], education: ["대학교 (2012.03 ~ 2016.02)", "Gana University (2012.03)"], work: ["다라코리아 (2019.01 ~ 2019.03)"], learned: ["선형 회귀: 결정계수"] };

  it("자료에서 온 줄만 새로 정리한 것으로 바꾸고 직접 적은 줄은 남긴다", () => {
    const next = replaceOldImports({ education: aiFacts.education, work: [...aiFacts.work, "내가 적은 회사 (2017.01 ~ 2018.01)"], learned: aiFacts.learned }, [{ aiFacts }], found);
    expect(next).toEqual({ education: ["가나대학교 (2012.03 ~ 2016.02) | 경영학과"], work: ["가나미디어 (2018.04 ~ 2024.06) | 매니저", "내가 적은 회사 (2017.01 ~ 2018.01)"], learned: [] });
  });

  it("직접 적은 것뿐이거나 새로 찾은 것이 없으면 건드리지 않는다", () => {
    expect(replaceOldImports({ education: ["직접 적은 학교"], work: [], learned: [] }, [{ aiFacts }], found)).toBeNull();
    expect(replaceOldImports({ education: aiFacts.education }, [{ aiFacts }], { schools: [], companies: [], courses: [] })).toBeNull();
  });
});

describe("경력기술서의 비어 있는 칸 채우기", () => {
  const row = { sources: ["이력서"], differs: [], check: "" };
  const found: HistoryAi = {
    schools: [{ ...row, name: "가나대학교", level: "학사", major: "경영학", start: "2012-03", end: "2016-02", gpa: "", scale: "" }],
    companies: [{ ...row, check: "두 자료의 회사 이름이 달라요.", name: "다라상사", team: "", start: "2020-01", end: "2021-01" }],
    courses: [], certificates: [{ ...row, name: "ADsP", issuer: "가나원", date: "2021-05-29" }],
    activities: [{ ...row, name: "가나 봉사단", start: "2011-03", end: "2012-02" }], skills: [{ name: "Data Analysis", items: ["SQL", "Python"], sources: ["이력서"] }, { name: "", items: ["Word"], sources: ["이력서"] }],
  };
  it("비어 있는 칸만 채우고 이미 적은 칸은 건드리지 않는다", () => {
    const empty = { skills: [], certificates: [], languages: [], awards: [] } as unknown as Parameters<typeof fillEmpty>[0], finds = findProfileFacts([], [], undefined, found);
    const { patch, done } = fillEmpty(empty, finds, []);
    expect(patch).toMatchObject({ certificates: ["ADsP – 가나원 (2021.05.29)"], activities: ["가나 봉사단 (2011.03 – 2012.02)"], skillGroups: ["Data Analysis: SQL, Python", "Microsoft: Word"] });
    expect(patch.education?.[0]).toContain("가나대학교");
    expect(factsText(patch)).toBe("학력 1개, 자격증 1개, 활동 1개, 분야별 기술 2묶음");
    // 확실하지 않은 것은 넣지 않고, 몇 개인지 알려 준다. 찾지 못한 칸은 다음 자료를 기다린다
    expect([patch.work, unsure("work", found), done.includes("work"), done.includes("learned")]).toEqual([undefined, 1, false, false]);
    // 이미 적은 칸은 그대로 두고, 한 번 채운 칸은 지워도 다시 채우지 않는다
    expect(fillEmpty({ ...empty, certificates: ["내가 적은 것"], activities: ["내 활동"], skillGroups: ["A: b"], education: ["내 학교"] }, finds, []).patch).toEqual({});
    expect(fillEmpty(empty, finds, done).patch).toEqual({});
    expect(sourcesOf("certificates", "ADsP – 가나원 (2021.05.29)", [], found)).toEqual(["이력서"]);
    expect([sameDocs("2.abc", "abc"), sameDocs("2.abc", "2.abd"), sameDocs("", "2.abc")]).toEqual([true, false, false]);
  });
});
