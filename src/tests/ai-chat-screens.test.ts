import { describe, expect, it } from "vitest";
import type { UserData } from "@/stores/data";
import type { Project } from "@/types";
import { contextFromPath, respond, suggestions } from "@/features/ai-chat";
import { DRAFT_TAG } from "@/features/projects-from-docs";

const proj = (over: Partial<Project>): Project => ({ id: "p", userId: "u", name: "P", originalName: "P", period: { start: "", end: "" }, org: "", purpose: "", problem: "", process: "", role: "", outcome: "", quantitative: [], qualitative: [], tools: [], competencies: [], industries: [], evidence: [], aiTags: [], updatedAt: "", ...over });
const data = (over: Partial<UserData>) => ({ userId: "u", projects: [], approvals: [], runs: [], jobHistory: [], favoriteJobs: [], favoriteCompanies: [], valueAnswers: [], valueKeywords: [], profile: {}, ...over }) as unknown as UserData;

describe("AI 매니저: 화면별 맥락", () => {
  it.each([
    ["/career/projects", "프로젝트 보관함", "career"],
    ["/career/documents", "자료 등록", "career"],
    ["/jobs/history", "분석 기록", "jobsearch"],
    ["/jobs/recommendations", "추천 직무", "jobsearch"],
    ["/my/strengths", "강점과 약점 분석", "self"],
    ["/my/values", "가치관 탐색", "self"],
    ["/inbox", "알림·승인", "home"],
  ])("%s → %s", (path, label, kind) => {
    const c = contextFromPath(path);
    expect(c.label).toBe(label);
    expect(c.kind).toBe(kind);
    expect(suggestions(c).length).toBeGreaterThan(1);
  });
  it("보관함: 확인 필요한 프로젝트는 빠진 칸과 함께, 적용 안 한 것은 빼고 답한다", () => {
    const d = data({ projects: [proj({ id: "a", name: "초안 A", aiTags: [DRAFT_TAG] }), proj({ id: "b", name: "숨긴 초안", aiTags: [DRAFT_TAG], archived: true })] });
    const m = respond("확인 필요한 프로젝트 알려줘", contextFromPath("/career/projects"), d, "정다라");
    expect(m.text).toContain("초안 A — 빠진 칸: 수행 역할");
    expect(m.text).not.toContain("숨긴 초안");
  });
  it("분석 기록: 기록이 없으면 어디서 생기는지 알려 준다", () => {
    const m = respond("최근 분석한 공고 정리해줘", contextFromPath("/jobs/history"), data({}), "정다라");
    expect(m.text).toContain("아직 분석한 공고가 없어요");
  });
  it("강점: 프로젝트에서 가장 많이 쓰인 역량과 실제 숫자로 답한다", () => {
    const d = data({ projects: [proj({ name: "리타겟팅", competencies: ["data", "sql"], quantitative: ["전환율 3.1% → 5.5%"] }), proj({ id: "c", competencies: ["data"] })] });
    const m = respond("내 강점을 면접 답변으로 바꿔줘", contextFromPath("/my/strengths"), d, "정다라");
    expect(m.text).toContain("전환율 3.1% → 5.5%");
  });
});
