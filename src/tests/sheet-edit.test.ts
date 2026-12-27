import { describe, expect, it } from "vitest";
import { editItem, sheetText, statusOf, type SheetItem } from "@/features/career-sheet";
import { birthOf, editEntry, editSkills, genderOf, listOf, mergeTail, periodOf, readTail, tailText, yearsOf } from "@/features/sheet-edit";
import type { Project } from "@/types";

const TEXT = `Certificates

* ADsP – 한국데이터산업진흥원 (2021.05.29)
* 가나 면허 – 다라청 (2009.12.28)

Activities

* Campus Guide (2011.03 – 2011.12)

Skills
Data Analysis

* SQL
* Python

Microsoft

* Word`;

describe("문서에서 바로 고치기", () => {
  it("고친 자리만 바꾸고, 둘 다 지우면 그 줄을 뺀다", () => {
    const lines = ["가나대학교 (2012.03 ~ 2016.02) | 경영학과 (3.8 / 4.5)", "다라고등학교"];
    expect(editEntry("education", lines, 0, "body", "경제학과 (3.8 / 4.5)")).toEqual(["가나대학교 (2012.03 ~ 2016.02) | 경제학과 (3.8 / 4.5)", "다라고등학교"]);
    expect(editEntry("education", lines, 1, "head", "라마 | 고등학교 (2012.02)")).toEqual([lines[0], "라마 고등학교 (2012.02)"]);
    expect(editEntry("education", lines, 1, "head", "")).toEqual([lines[0]]);
    expect(editEntry("learned", ["가나 과정 (2025.03): SQL"], 0, "head", "가나 과정: 심화 (2025.03)")).toEqual(["가나 과정 심화 (2025.03): SQL"]);
    expect(editSkills(["A: x, y", "B: z"], 0, "A", [])).toEqual(["B: z"]);
    expect(editSkills(["A: x, y", "B: z"], 0, "가", ["x"])).toEqual(["가: x", "B: z"]);
    expect(listOf("SQL, Python (pandas, NumPy),, SQL")).toEqual(["SQL", "Python (pandas, NumPy)"]);
  });

  it("날짜와 기간은 알아볼 수 있을 때만 바꾼다", () => {
    expect([birthOf("1990.1.2"), birthOf("19900102"), birthOf(""), birthOf("1990.13.02"), birthOf("모름")]).toEqual(["1990-01-02", "1990-01-02", "", null, null]);
    expect([genderOf("Female"), genderOf("남"), genderOf(" "), genderOf("?")]).toEqual(["여성", "남성", "", null]);
    expect([yearsOf("5년 6개월"), yearsOf("6.5"), yearsOf("4개월"), yearsOf(""), yearsOf("많음")]).toEqual([5.5, 6.5, 0.33, 0, null]);
    expect(periodOf("2024.01 ~ 2024.06 (6개월)")).toEqual({ start: "2024-01", end: "2024-06" });
    expect(periodOf("2024년 1월 ~ 현재")).toEqual({ start: "2024-01", end: "현재" });
    expect(periodOf("2024.03")).toEqual({ start: "2024-03", end: "2024-03" });
    expect(periodOf("2024.01 ~ (끝난 달 입력 필요)")).toEqual({ start: "2024-01", end: "" });
    expect([periodOf("2024.06 ~ 2024.01"), periodOf("2024.13 ~ 2025.01"), periodOf("작년")]).toEqual([null, null, null]);
  });

  it("고친 프로젝트는 확인한 것이 되고, 확인하지 못한 말이 남아 있으면 계속 알려 준다", () => {
    const p = { id: "a", name: "가", period: { start: "2024-01", end: "2024-02" }, org: "", purpose: "", problem: "", process: "", role: "", roles: [{ kind: "의사소통", text: "협의" }], outcome: "매출 10% 증가", quantitative: [], qualitative: [], tools: ["SQL"], knowledge: [] } as unknown as Project;
    const mine = editItem(p, undefined, { outcome: "매출 12% 증가" }, "2026-12-27");
    expect([sheetText(p, mine).outcome, mine.roles, statusOf(p, mine)]).toEqual(["매출 12% 증가", p.roles, "작성 완료"]);
    const ai: SheetItem = { ...mine, edited: undefined, checkedAt: undefined, doubt: ["Tableau"], tools: ["SQL", "Tableau"] };
    expect(editItem(p, ai, { name: "나" }, "2026-12-27")).toMatchObject({ doubt: ["Tableau"], checkedAt: undefined, edited: true });
    expect(editItem(p, ai, { tools: ["SQL"] }, "2026-12-27")).toMatchObject({ doubt: [], checkedAt: "2026-12-27" });
  });
});

describe("적어 둔 글 붙여 넣기", () => {
  const want = { certificates: ["ADsP – 한국데이터산업진흥원 (2021.05.29)", "가나 면허 – 다라청 (2009.12.28)"], activities: ["Campus Guide (2011.03 – 2011.12)"], skillGroups: ["Data Analysis: SQL, Python", "Microsoft: Word"] };
  it("제목 줄로 나누고, 기술은 묶음 이름을 지킨다", () => {
    expect(readTail(TEXT)).toEqual(want);
    expect(tailText(readTail(TEXT))).toBe("자격증 2개, 활동 1개, 기술 2묶음");
    // 화면에서 복사해 글머리표가 사라진 글, 마크다운, 한 줄에 적은 기술
    expect(readTail(TEXT.replace(/^\* /gm, ""))).toEqual(want);
    expect(readTail(`## 자격증\n- ADsP (2021.05.29)\n## 보유 기술\n- 디자인: Figma, Canva\n## 경력\n- 가나전자`)).toEqual({ certificates: ["ADsP (2021.05.29)"], skillGroups: ["디자인: Figma, Canva"] });
    expect(readTail("제목 없이 적은 글")).toEqual({});
  });
  it("같은 것은 붙여 넣은 글로 바꾸고 나머지는 남긴다", () => {
    expect(mergeTail({ certificates: ["ADsP(데이터분석 준전문가)", "내 자격증"], activities: undefined }, readTail(TEXT))).toEqual({ ...want, certificates: [...want.certificates, "내 자격증"] });
  });
});
