/**
 * 내 경험 · 자료를 올리면 AI가 바로 읽는다.
 * 파일 하나를 읽으면 결과가 세 군데로 퍼진다: 프로젝트(자동으로 만듦), 내 프로필(넣을 만한 정보), 추천 직무(바뀌었는지).
 * 그 결과를 ReadResult 한 장으로 모아 'AI가 방금 읽었어요' 카드에 보여 준다.
 * - 같은 자료에서 이미 만든 이름의 프로젝트는 다시 만들지 않는다 (다시 읽기도 안전)
 * - 자격증 파일은 프로젝트를 만들지 않고 내 프로필 정보로만 본다
 */
import type { CareerDocument, CareerProfile, Project } from "@/types";
import { draftProjects } from "@/features/projects-from-docs";
import { checkFacts, findProfileFacts } from "@/features/profile-facts";
import { topRecommended } from "@/features/job-recommend";

export interface ReadResult {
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

export function readDocument(
  d: { userId: string; projects: Project[]; profile: CareerProfile },
  doc: CareerDocument,
  now = new Date(),
): { projects: Project[]; result: ReadResult } {
  const existing = new Set(d.projects.filter((p) => p.evidence.includes(doc.id)).map((p) => p.name));
  const made = doc.kind === "자격증" || !doc.inUse || !doc.extractedText?.trim() ? [] : draftProjects([doc], d.userId).filter((p) => !existing.has(p.name)).map((p) => ({ ...p, fresh: true }));
  const before = topRecommended(d.projects, 3, d.profile.desiredRoles[0]).map((r) => r.title);
  const after = topRecommended([...made, ...d.projects], 3, d.profile.desiredRoles[0]).map((r) => r.title);
  const checks = checkFacts(d.profile, findProfileFacts([doc], made, now));
  const profileCount = checks.reduce((n, c) => n + (c.found ? (c.state === "found" || c.state === "differs" ? 1 : 0) : (c.extra?.length ?? 0)), 0);
  return {
    projects: made,
    result: { id: `read-${doc.id}-${now.getTime()}`, docId: doc.id, docName: doc.name, at: now.toISOString(), projectIds: made.map((p) => p.id), profileCount, recoBefore: before, recoAfter: after, seen: false },
  };
}

/** 추천 직무가 바뀌었는지 (순서 무시, 상위 목록 구성이 다르면) */
export const recoChanged = (r: Pick<ReadResult, "recoBefore" | "recoAfter">) =>
  r.recoBefore.length !== r.recoAfter.length || r.recoAfter.some((x) => !r.recoBefore.includes(x));
