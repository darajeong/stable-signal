/** 경력기술서 AI 결과(/ai/resume) → 화면이 쓰는 수정 제안과 '이 공고의 핵심' */
import type { Project } from "@/types";
import type { Block, Change } from "@/features/resume";
import { inDocument, type FocusPoint } from "@/features/resume-focus";
import type { ResumeAi } from "./client";

export function aiChanges(ai: ResumeAi, blocks: Block[], projects: Pick<Project, "id">[]): Change[] {
  return ai.edits.flatMap((e, i): Change[] => {
    const at = blocks.findIndex((b) => b.id === e.block);
    const block = blocks[at];
    if (!block) return [];
    const base = {
      id: `ai-${i}`, reason: e.reason, jdQuote: e.quote, status: "대기" as const, alternatives: [], focus: e.focus,
      evidence: { projectId: e.refs.find((r) => projects.some((p) => p.id === r.doc_id))?.doc_id, text: [...new Set(e.refs.map((r) => r.text))].slice(0, 2).join(" / ") },
    };
    if (e.type === "추가") return [{ ...base, type: "추가", after: e.after, anchor: { id: block.id, where: "after" }, addBlocks: [{ tag: block.tag === "li" || block.tag === "h3" ? "li" : "p", text: e.after }] }];
    if (e.type === "변경") return [{ ...base, type: "변경", before: block.text, after: e.after, targets: [block.id] }];
    // 프로젝트 제목(h3)을 빼자는 제안이면 그 아래 줄까지 함께 뺀다
    const targets = [block.id];
    if (block.tag === "h3") for (const b of blocks.slice(at + 1)) { if (/^h/.test(b.tag)) break; targets.push(b.id); }
    return [{ ...base, type: "삭제", before: block.text, targets, evidence: { ...base.evidence, text: base.evidence.text || block.text } }];
  });
}

export const aiPoints = (ai: ResumeAi, blocks: Block[], projects: Project[]): Omit<FocusPoint, "comp">[] => ai.focus.map((f) => ({
  label: f.label, quote: f.quote, must: f.must, status: f.status, note: f.note,
  candidateIds: f.projects.filter((id) => projects.some((p) => p.id === id && !p.archived && !inDocument(blocks, p))),
}));
