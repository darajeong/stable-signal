import { describe, expect, it } from "vitest";
import { hidePersonal, toQuestions, type ReadAi, type ResumeAi } from "@/features/site-ai/client";
import { aiChanges, aiPoints } from "@/features/site-ai/resume";
import { applyChanges, type Block } from "@/features/resume";
import { readDocument } from "@/features/ingest";
import { findProfileFacts } from "@/features/profile-facts";
import { aiSec } from "@/components/jobs/sections";
import type { CareerDocument, CareerProfile, Project } from "@/types";

const ref = (doc_id: string, text: string) => ({ ref: `${doc_id}#1`, doc_id, kind: "경력" as const, title: doc_id, text });
const blocks: Block[] = [
  { id: "b0", tag: "h3", text: "프로젝트 가", section: "" }, { id: "b1", tag: "li", text: "가 성과", section: "" },
  { id: "b2", tag: "h3", text: "프로젝트 나", section: "" }, { id: "b3", tag: "li", text: "나 성과", section: "" },
];
const project = { id: "p1", name: "프로젝트 다" } as Project;

describe("AI 결과를 화면 모양으로", () => {
  it("수정 제안을 문서에 그대로 반영할 수 있고, 제목을 빼면 아래 줄도 함께 뺀다", () => {
    const ai: ResumeAi = { order: [], focus: [{ label: "협상", quote: "협상 경험", must: true, status: "없음", note: "", projects: ["p1", "없는 것"] }], edits: [
      { type: "변경", block: "b1", after: "가 성과 38%", reason: "", quote: "", focus: 0, refs: [ref("p1", "성과 38%")] },
      { type: "추가", block: "b1", after: "새 줄", reason: "", quote: "", focus: -1, refs: [ref("p1", "근거")] },
      { type: "삭제", block: "b2", after: "", reason: "", quote: "", focus: -1, refs: [] },
      { type: "변경", block: "b9", after: "없는 줄", reason: "", quote: "", focus: 0, refs: [] },
    ] };
    const changes = aiChanges(ai, blocks, [project]);
    expect(changes).toHaveLength(3);
    expect(changes[0].evidence.projectId).toBe("p1");
    expect(applyChanges(blocks, changes, "all").map((b) => b.text)).toEqual(["프로젝트 가", "가 성과 38%", "새 줄"]);
    expect(aiPoints(ai, blocks, [project])[0].candidateIds).toEqual(["p1"]);
  });

  it("질문에 근거 프로젝트를 이어 준다", () => {
    const [q] = toQuestions({ questions: [{ question: "왜요?", type: "직무", interviewer: "임원", intent: "의도", about: "경력", basis: "근거", refs: [ref("p1", "글")], followUps: [], avoid: [], keywords: [], difficulty: 2 }] }, { projects: [project] });
    expect(q).toMatchObject({ projectId: "p1", projectName: "프로젝트 다", ai: true });
  });

  it("AI가 쓰지 않은 항목에는 AI 표시를 붙이지 않는다", () => {
    const s = { id: "x", label: "x", kind: "ai" as const };
    expect(aiSec(s, { data: {}, loading: false }).kind).toBe("ai");
    expect(aiSec(s, { data: null, loading: true }).kind).toBe("wait");
    expect(aiSec(s, { data: null, loading: false }).kind).toBe("guide");
  });
});

describe("올린 자료를 AI가 읽기", () => {
  it("보내기 전에 연락처와 주민등록번호를 가린다", () => {
    const text = hidePersonal("홍길동 010-0000-0000 a.b@example.com 02-000-0000 900101-1000000 2024.03 매출 1,200건");
    expect(text).toBe("홍길동 [전화번호] [이메일] [전화번호] [주민등록번호] 2024.03 매출 1,200건");
    expect(hidePersonal("DOB : 1990.01.02\nGender : Female\n생년월일 1990년 1월 2일\n성별: 여\n기간 2024.03.01")).toBe("DOB : [생년월일]\nGender : [성별]\n생년월일 [생년월일]\n성별: [성별]\n기간 2024.03.01");
  });

  it("프로젝트를 만들고, 다시 읽어도 같은 경험을 또 만들지 않는다", () => {
    const doc = { id: "d1", userId: "u", name: "이력서.txt", kind: "이력서", inUse: true, extractedText: "본문" } as CareerDocument;
    const profile = { desiredRoles: [], skills: [], certificates: [], languages: [], awards: [], totalYears: 0, currentCompany: "", currentRole: "" } as unknown as CareerProfile;
    const one = { name: "해지 방어 캠페인", org: "", start: "2024-03", end: "", purpose: "", problem: "", process: "SQL 분석", role: "", outcome: "", quantitative: ["12% → 8%"], tools: ["SQL"] };
    const ai: ReadAi = { projects: [one], profile: { totalYears: 4, currentCompany: "가나", currentRole: "", skills: ["Braze"], certificates: [], languages: [], awards: [] } };
    const first = readDocument({ userId: "u", projects: [], profile }, { ...doc, aiFacts: ai.profile }, new Date(), ai);
    expect(first.result.ai).toBe(true);
    expect(first.projects[0]).toMatchObject({ name: "해지 방어 캠페인", evidence: ["d1"], period: { start: "2024-03", end: "" } });
    const again = readDocument({ userId: "u", projects: first.projects, profile }, doc, new Date(), { ...ai, projects: [{ ...one, name: "구독 해지 방어" }] });
    expect(again.projects).toEqual([]);
    expect(findProfileFacts([{ ...doc, aiFacts: ai.profile }], []).totalYears?.value).toBe(4);
  });
});
