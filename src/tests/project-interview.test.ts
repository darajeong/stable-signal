import { describe, expect, it } from "vitest";
import type { CareerDocument, Project } from "@/types";
import { buildProjectQuestions, defaultProjectPicks, questionsForProject } from "@/features/project-interview";

const P = (over: Partial<Project>): Project => ({ id: "p", userId: "u", name: "리타겟팅 개선", originalName: "", period: { start: "2024-03", end: "2024-09" }, org: "", purpose: "", problem: "구매 전환율이 떨어지는 원인을 몰랐다", process: "구매 로그를 세그먼트로 나눠 캠페인을 다시 설계", role: "분석 리드", outcome: "전환율 개선", quantitative: ["전환율 3.1% → 5.5%"], qualitative: [], tools: ["SQL", "Python"], competencies: ["data", "sql"], industries: [], evidence: ["d1"], aiTags: [], updatedAt: "", ...over });
const doc: CareerDocument = { id: "d1", userId: "u", name: "제휴·데이터 포트폴리오.pdf", kind: "포트폴리오", size: 1, mime: "application/pdf", uploadedAt: "", status: "분석 완료", inUse: true, simulated: true };

describe("내 프로젝트로 면접 질문 만들기", () => {
  it("프로젝트에 실제로 있는 칸만 질문이 된다", () => {
    const qs = questionsForProject(P({}), { targetRole: "제휴마케팅", docs: [doc] });
    expect(qs.map((q) => q.angle)).toEqual(["역할", "성과 검증", "문제 정의", "의사결정", "도구 선택", "근거 자료", "직무 연결", "회고"]);
    expect(qs.find((q) => q.angle === "성과 검증")!.question).toContain("전환율 3.1% → 5.5%");
    expect(qs.find((q) => q.angle === "근거 자료")!.question).toContain("제휴·데이터 포트폴리오");
    expect(qs.every((q) => q.projectId === "p" && q.source === "프로젝트 기반")).toBe(true);
  });
  it("수치·도구·문제가 없으면 그 질문은 만들지 않고, 역할이 비면 역할부터 묻는다", () => {
    const qs = questionsForProject(P({ role: "", quantitative: [], outcome: "", problem: "", process: "", tools: [], evidence: [] }));
    expect(qs.map((q) => q.angle)).toEqual(["역할", "회고"]);
    expect(qs[0].question).toContain("정확히 무엇이었나요");
  });
  it("여러 프로젝트를 돌아가며 뽑고 개수를 지킨다", () => {
    const qs = buildProjectQuestions([P({ id: "a", name: "A" }), P({ id: "b", name: "B" })], { count: 5, difficulty: "보통" });
    expect(qs).toHaveLength(5);
    expect(qs.slice(0, 2).map((q) => q.projectName)).toEqual(["A", "B"]);
    expect(new Set(qs.map((q) => q.id)).size).toBe(5);
    expect(qs[0].angle).not.toBe(qs[1].angle); // 프로젝트마다 다른 각도로 시작
  });
  it("쉬움은 압박 질문을 빼고, 어려움은 어려운 질문부터", () => {
    const easy = buildProjectQuestions([P({})], { count: 8, difficulty: "쉬움" });
    expect(easy.some((q) => q.type === "압박")).toBe(false);
    const hard = buildProjectQuestions([P({})], { count: 1, difficulty: "어려움" });
    expect(hard[0].difficulty).toBe(3);
  });
  it("처음 고르는 프로젝트: 적용한 것 중 즐겨찾기·숫자 성과 많은 순", () => {
    const ids = defaultProjectPicks([P({ id: "x", quantitative: [] }), P({ id: "y", starred: true, quantitative: [] }), P({ id: "z", archived: true }), P({ id: "w", quantitative: ["1", "2"] })], 2);
    expect(ids).toEqual(["y", "w"]);
  });
});
