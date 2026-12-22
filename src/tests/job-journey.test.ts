import { describe, expect, it } from "vitest";
import type { UserData } from "@/stores/data";
import { companyUses, journeyFor, tailoredQuestions, withJob } from "@/features/job-journey";
import { PROFILES, PROJECTS } from "@/mocks/users";
import { buildSeedState } from "@/features/agent/seed";

const base = () => ({ ...buildSeedState("dara"), userId: "dara", projects: PROJECTS.filter((p) => p.userId === "dara"), profile: PROFILES.dara, coverLetters: [], resumes: [] }) as unknown as UserData;

describe("공고 하나로 이어지는 흐름", () => {
  it("없는 공고면 흐름이 없다", () => {
    expect(journeyFor(base(), "nope")).toBeUndefined();
    expect(journeyFor(base(), null)).toBeUndefined();
  });
  it("삼성전자 글로벌 사업 전략: 기업·공고·적합도가 이어진다", () => {
    const j = journeyFor(base(), "samsung-gbs")!;
    expect(j.company.name).toBe("삼성전자");
    expect(j.version.title).toBe("글로벌 사업 전략");
    expect(j.match.requiredTotal).toBeGreaterThan(0);
    expect(j.hasDocs).toBe(false);
  });
  it("기업 분석 → 지원 활용 5줄, 예시는 이 회사의 전략·공시 값", () => {
    const j = journeyFor(base(), "samsung-gbs")!;
    const rows = companyUses(j);
    expect(rows.map((r) => r.use)).toEqual(["지원동기 작성", "입사 후 포부 작성", "기업 관련 예상 면접 질문", "내 프로젝트 경험과 연결", "산업 이해도와 면접 답변 준비"]);
    expect(rows[0].example).toContain(j.company.hiringThemes[0].change);
    expect(rows[2].example).toContain(j.disclosure!.title);
    expect(rows.every((r) => r.href.includes("samsung"))).toBe(true);
  });
  it("맞춤 면접 질문 5개: 출처별로 하나씩, 자소서가 있으면 자소서 문장으로", () => {
    const d = { ...base(), coverLetters: [{ id: "c", companyId: "samsung", question: "q", limit: 800, text: "[소제목]\n시장을 숫자로 읽는 사람이 되고 싶었습니다. 그래서…", updatedAt: "" }] } as UserData;
    const qs = tailoredQuestions(journeyFor(d, "samsung-gbs")!);
    expect(qs.map((q) => q.source)).toEqual(["공고 기반", "기업 전략 기반", "자기소개서 기반", "프로젝트 기반", "경력기술서 꼬리 질문"]);
    expect(qs[2].question).toContain("시장을 숫자로 읽는 사람이 되고 싶었습니다");
    expect(qs[2].question).not.toContain("[소제목]");
    expect(new Set(qs.map((q) => q.id)).size).toBe(5);
  });
  it("다음 화면 주소에 공고를 싣는다", () => {
    expect(withJob("/studio", "samsung-gbs")).toBe("/studio?job=samsung-gbs");
    expect(withJob("/interview/practice?company=samsung", "samsung-gbs")).toBe("/interview/practice?company=samsung&job=samsung-gbs");
    expect(withJob("/studio", null)).toBe("/studio");
  });
  it("대표 공고별 질문이 서로 다른 경험과 같은 기업의 예시 자료를 참조한다", () => {
    const lg = tailoredQuestions(journeyFor(base(), "lg-tvod")!);
    const samsung = tailoredQuestions(journeyFor(base(), "samsung-gbs")!);
    expect(lg.find((q) => q.source === "프로젝트 기반")?.projectId).toBe("p-data");
    expect(samsung.find((q) => q.source === "프로젝트 기반")?.projectId).toBe("p-sea");
    const strategy = samsung.find((q) => q.source === "기업 전략 기반");
    expect(strategy?.projectId).toBe("p-kaist");
    expect(strategy?.basis.map((item) => item.href)).toEqual(expect.arrayContaining([
      "/companies/samsung?tab=strategy&job=samsung-gbs",
      expect.stringMatching(/^\/companies\/samsung\/disclosures\?id=.+&job=samsung-gbs$/),
    ]));
  });
});
