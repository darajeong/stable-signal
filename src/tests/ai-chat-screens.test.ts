import { describe, expect, it } from "vitest";
import type { UserData } from "@/stores/data";
import type { Project } from "@/types";
import { contextFromPath, respond, suggestions } from "@/features/ai-chat";
import { DRAFT_TAG } from "@/features/projects-from-docs";
import { buildSeedState } from "@/features/agent/seed";
import { topRecommended } from "@/features/job-recommend";

const proj = (over: Partial<Project>): Project => ({ id: "p", userId: "u", name: "P", originalName: "P", period: { start: "", end: "" }, org: "", purpose: "", problem: "", process: "", role: "", outcome: "", quantitative: [], qualitative: [], tools: [], competencies: [], industries: [], evidence: [], aiTags: [], updatedAt: "", ...over });
const data = (over: Partial<UserData>) => ({ userId: "u", projects: [], approvals: [], runs: [], jobHistory: [], favoriteJobs: [], favoriteCompanies: [], valueAnswers: [], valueKeywords: [], profile: {}, ...over }) as unknown as UserData;

describe("AI 매니저: 화면별 맥락", () => {
  it.each([
    ["/career/experience", "내 경험", "career"],
    ["/jobs/history", "관심 공고", "jobsearch"],
    ["/my/strengths", "강점과 약점 분석", "self"],
    ["/my/values", "가치관 탐색", "self"],
    ["/inbox", "시그 레이더", "home"],
  ])("%s → %s", (path, label, kind) => {
    const c = contextFromPath(path);
    expect(c.label).toBe(label);
    expect(c.kind).toBe(kind);
    expect(suggestions(c).length).toBeGreaterThan(1);
  });
  it("보관함: 확인 필요한 프로젝트는 빠진 칸과 함께, 적용 안 한 것은 빼고 답한다", () => {
    const d = data({ projects: [proj({ id: "a", name: "초안 A", aiTags: [DRAFT_TAG] }), proj({ id: "b", name: "숨긴 초안", aiTags: [DRAFT_TAG], archived: true })] });
    const m = respond("확인 필요한 프로젝트 알려줘", contextFromPath("/career/experience"), d, "정다라")!;
    expect(m.text).toContain("초안 A — 빠진 칸: 수행 역할");
    expect(m.text).not.toContain("숨긴 초안");
  });
  it("분석 기록: 기록이 없으면 어디서 생기는지 알려 준다", () => {
    const m = respond("최근 분석한 공고 정리해줘", contextFromPath("/jobs/history"), data({}), "정다라")!;
    expect(m.text).toContain("아직 분석한 공고가 없어요");
  });
  it("추천 직무: 추천 직무 탭과 같은 순서로 답하고, 경험이 없으면 무엇을 올릴지 알려 준다", () => {
    const home = contextFromPath("/dashboard");
    const q = "내 경험과 맞는 추천 직무 뭐 있어?";
    expect(suggestions(home)).toContain(q);
    const s = buildSeedState("dara");
    const full = data({ projects: s.projects, profile: s.profile });
    const titles = topRecommended(s.projects, 3, s.profile.desiredRoles[0]).map((r) => r.title);
    expect(titles).toHaveLength(3);
    expect([...respond(q, home, full, "정다라")!.text.matchAll(/^\d\. (.+)$/gm)].map((m) => m[1])).toEqual(titles);
    expect(respond(q, home, data({ profile: s.profile }), "정다라")!.text).toContain("신입이라면");
    expect(respond("LG전자에서 나한테 맞는 직무 추천해줘", home, full, "정다라")).toBeNull();
  });
  it.each([
    ["내가 파트너사와 협상한 경험 있어?", "/dashboard"],
    ["내 경력에서 가장 큰 성과가 뭐야?", "/dashboard"],
    ["무신사 공고에서 필수 요건이 뭐야?", "/dashboard"],
    ["마감을 앞당긴 경험 있어?", "/jobs"],
    ["숫자로 된 성과가 가장 큰 프로젝트는?", "/career/experience"],
    ["이 문장의 근거를 보여줘", "/studio/resume"],
    ["내 강점을 면접 답변으로 바꿔줘", "/my/strengths"],
  ])("내용을 묻는 질문은 고정된 답 대신 서버에 맡긴다: %s", (q, path) => {
    expect(respond(q, contextFromPath(path), data({ projects: [proj({})] }), "정다라")).toBeNull();
  });
  it("공고 화면에서는 그 공고를 맥락으로 쓴다", () => {
    expect(contextFromPath("/jobs/kakao-dmkt")).toMatchObject({ kind: "job", jobId: "kakao-dmkt", companyId: "kakao" });
    expect(contextFromPath("/jobs/analyze").jobId).toBeUndefined();
  });
});
