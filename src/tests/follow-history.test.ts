import { expect, it } from "vitest";
import { dropTwins, followHistory, NOTHING } from "@/features/career-history";
import { basePlan, EMPTY_PLAN, sortProjects } from "@/features/career-sheet";
import type { HistoryAi } from "@/features/site-ai/client";
import type { CareerProfile, Project } from "@/types";

const school = (name: string, more = {}) => ({ name, start: "2012-03", end: "2016-02", level: "", major: "경영학과 학사", gpa: "3.8", scale: "4.5", sources: ["이력서"], differs: [], check: "", ...more });
const found = (...schools: ReturnType<typeof school>[]): HistoryAi => ({ ...NOTHING, schools });
const line = (name: string) => `${name} (2012.03 ~ 2016.02) | 경영학과 학사 (3.8 / 4.5)`;
const profile = (...education: string[]) => ({ education, work: [], learned: [], certificates: [], activities: [], skillGroups: [] }) as Pick<CareerProfile, "education" | "work" | "learned" | "certificates" | "activities" | "skillGroups">;

it("자료를 바꾸면 저절로 넣은 옛 학교를 빼고 새 학교를 넣는다", () => {
  expect(followHistory(profile(line("가나대학교"), "직접 적은 학교"), found(school("가나대학교")), found(school("OO대학교")))?.education?.sort()).toEqual([line("OO대학교"), "직접 적은 학교"].sort());
  expect(followHistory(profile(line("가나대학교")), found(school("가나대학교")), NOTHING)?.education).toEqual([]);
});
it("이미 두 이름이 나란히 있으면 지금 자료에 없는 쪽을 뺀다", () => {
  const now = found(school("OO대학교"));
  expect(followHistory(profile(line("가나대학교"), line("OO대학교")), now, now)?.education).toEqual([line("OO대학교")]);
});
it("직접 고친 이름과 일부러 지운 줄은 건드리지 않는다", () => {
  const now = found(school("OO대학교"));
  expect(followHistory(profile(line("가나대학교")), now, now)).toBeNull();
  expect(followHistory(profile(), now, now)).toBeNull();
});
it("두 자료에 이름만 다르게 있으면 나중에 넣은 자료의 이름을 쓴다", () => {
  const doc = (name: string, uploadedAt: string) => ({ extractedText: `학력 ${name}`, uploadedAt, inUse: true }), both = found(school("가나대학교"), school("OO대학교"));
  expect(dropTwins(both, [doc("가나대학교", "2026-12-01"), doc("OO대학교", "2026-12-28")]).schools.map((x) => x.name)).toEqual(["OO대학교"]);
  expect(dropTwins(both, [doc("가나대학교 OO대학교", "2026-12-01")]).schools).toHaveLength(2);
  expect(dropTwins(found(school("가나대학교"), school("다라대학교", { major: "통계학 석사" })), []).schools).toHaveLength(2); // 전공이 다르면 다른 학교
});
it("경력기술서의 프로젝트는 처음에 이름순이고, 전에 저장한 최근 순도 이름순으로 본다", () => {
  const p = (id: string, name: string, end: string) => ({ id, name, period: { start: "2020-01", end }, updatedAt: "", outcome: "", quantitative: [], role: "", tools: [] }) as unknown as Project, list = [p("1", "나", "2026-01"), p("2", "가", "2021-01")];
  expect(EMPTY_PLAN.sort).toBe("name");
  expect(sortProjects(list, basePlan("job:1", { ...EMPTY_PLAN, sort: "recent" })).map((x) => x.name)).toEqual(["가", "나"]);
  expect(sortProjects(list, { ...EMPTY_PLAN, sort: "period" }).map((x) => x.name)).toEqual(["나", "가"]);
});
