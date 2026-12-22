/**
 * 내 경험 · 자료를 올리면 AI가 바로 읽는다.
 * 파일 하나를 읽으면 결과가 세 군데로 퍼진다: 프로젝트(자동으로 만듦), 내 프로필(넣을 만한 정보), 추천 직무(바뀌었는지).
 * 그 결과를 ReadResult 한 장으로 모아 'AI가 방금 읽었어요' 카드에 보여 준다.
 * - 같은 자료에서 이미 만든 이름의 프로젝트는 다시 만들지 않는다 (다시 읽기도 안전)
 * - 자격증 파일은 프로젝트를 만들지 않고 내 프로필 정보로만 본다
 */
import type { CareerDocument, CareerProfile, Project } from "@/types";
import type { ReadAi } from "@/features/site-ai/client";
import { extractCompetencies } from "@/mocks/competencies";
import { uid } from "@/lib/utils";
import { DRAFT_TAG, draftProjects } from "@/features/projects-from-docs";
import { checkFacts, findProfileFacts, sameTag } from "@/features/profile-facts";
import { topRecommended } from "@/features/job-recommend";

export interface ReadResult {
  /** AI가 읽었는지. 없으면 규칙으로 읽은 것 */
  ai?: boolean;
  id: string;
  docId: string;
  docName: string;
  at: string;
  /** 이번에 새로 만든 프로젝트 */
  projectIds: string[];
  /** 내 프로필에 넣을 만한 정보 수 (빈 칸·다른 값·새 기술 등) */
  profileCount: number;
  recoBefore: string[];
  recoAfter: string[];
  /** 사용자가 카드에서 '확인했어요'를 눌렀는지 */
  seen: boolean;
}

/** 같은 이름·크기의 파일을 이미 올렸는지 (링크는 주소가 같으면) */
export function findDuplicate(docs: CareerDocument[], name: string, size: number) {
  return docs.find((x) => x.name === name && (x.size === size || x.status === "링크"));
}

/** AI가 읽은 경험 → 프로젝트 초안. 비어 있는 칸은 그대로 비워 둔다 */
export function projectsFromAi(ai: ReadAi, doc: CareerDocument, userId: string, now = new Date()): Project[] {
  return ai.projects.map((p) => {
    const comps = extractCompetencies([p.name, p.purpose, p.problem, p.process, p.role, p.outcome, ...p.tools].join("\n")).map((c) => c.key);
    return {
      id: uid("prj"), userId, name: p.name, originalName: p.name, period: { start: p.start, end: p.end || p.start }, org: p.org,
      purpose: p.purpose, problem: p.problem, process: p.process, role: p.role, outcome: p.outcome || p.quantitative.join(", "), quantitative: p.quantitative, qualitative: [], tools: p.tools,
      competencies: comps, industries: [], evidence: [doc.id], aiTags: [DRAFT_TAG, ...comps.slice(0, 2).map(String)], updatedAt: now.toISOString(),
    };
  });
}

export function readDocument(
  d: { userId: string; projects: Project[]; profile: CareerProfile },
  doc: CareerDocument,
  now = new Date(),
  ai: ReadAi | null = null,
): { projects: Project[]; result: ReadResult } {
  // 다시 읽을 때 AI가 이름을 조금 다르게 적어도 같은 경험이면 또 만들지 않는다 (이름이 이어지거나 성과 숫자가 같으면 같은 것)
  const mine = d.projects.filter((p) => p.evidence.includes(doc.id));
  const known = (p: Project) => mine.some((x) => x.name === p.name || (!!ai && (sameTag(x.name, p.name) || x.quantitative.some((q) => p.quantitative.includes(q)))));
  const made = doc.kind === "자격증" || !doc.inUse || !doc.extractedText?.trim() ? [] : (ai ? projectsFromAi(ai, doc, d.userId, now) : draftProjects([doc], d.userId)).filter((p) => !known(p)).map((p) => ({ ...p, fresh: true }));
  const before = topRecommended(d.projects, 3, d.profile.desiredRoles[0]).map((r) => r.title);
  const after = topRecommended([...made, ...d.projects], 3, d.profile.desiredRoles[0]).map((r) => r.title);
  const checks = checkFacts(d.profile, findProfileFacts([doc], made, now));
  const profileCount = checks.reduce((n, c) => n + (c.found ? (c.state === "found" || c.state === "differs" ? 1 : 0) : (c.extra?.length ?? 0)), 0);
  return {
    projects: made,
    result: { ai: !!ai, id: `read-${doc.id}-${now.getTime()}`, docId: doc.id, docName: doc.name, at: now.toISOString(), projectIds: made.map((p) => p.id), profileCount, recoBefore: before, recoAfter: after, seen: false },
  };
}

/** 추천 직무가 바뀌었는지 (순서 무시, 상위 목록 구성이 다르면) */
export const recoChanged = (r: Pick<ReadResult, "recoBefore" | "recoAfter">) =>
  r.recoBefore.length !== r.recoAfter.length || r.recoAfter.some((x) => !r.recoBefore.includes(x));
