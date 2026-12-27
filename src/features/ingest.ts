/**
 * 내 경험 · 자료를 넣고 [분석하기]를 누르면 AI가 읽는다. 나중에 더 넣으면 새 자료만 읽는다.
 * 파일 하나를 읽으면 결과가 세 군데로 퍼진다: 프로젝트(자동으로 만듦), 내 프로필(넣을 만한 정보), 추천 직무(바뀌었는지).
 * 그 결과를 ReadResult 한 장으로 모아 'AI가 방금 읽었어요' 카드에 보여 준다.
 * - 이미 있는 경험이면 또 만들지 않고 빈 칸만 채운다. 내가 고친 글은 바꾸지 않는다 (다시 읽기도 안전)
 * - 자격증 파일은 프로젝트를 만들지 않고 내 프로필 정보로만 본다
 */
import type { CareerDocument, CareerProfile, Project } from "@/types";
import type { ReadAi } from "@/features/site-ai/client";
import { extractCompetencies } from "@/mocks/competencies";
import { uid } from "@/lib/utils";
import { cleanRoles, MAX_ROLES } from "@/features/project-format";
import { DRAFT_TAG, draftProjects } from "@/features/projects-from-docs";
import { checkFacts, findProfileFacts, norm, sameTag } from "@/features/profile-facts";
import { canRead } from "@/lib/file-extract";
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
  /** 이미 있어서 내용을 보탠 프로젝트 */
  mergedIds?: string[];
  /** 내 프로필에 넣을 만한 정보 수 (빈 칸·다른 값·새 기술 등) */
  profileCount: number;
  recoBefore: string[];
  recoAfter: string[];
  /** 사용자가 카드에서 '확인했어요'를 눌렀는지 */
  seen: boolean;
}

/** 같은 이름·크기의 파일을 이미 올렸는지 (링크는 주소가 같으면) */
export function findDuplicate(docs: CareerDocument[], name: string, size: number) {
  return docs.find((x) => x.name === name && (x.size === size || !!x.url));
}

/** AI가 읽은 경험 → 프로젝트 초안. 비어 있는 칸은 그대로 비워 둔다 */
export function projectsFromAi(ai: ReadAi, doc: CareerDocument, userId: string, now = new Date()): Project[] {
  return ai.projects.map((p) => {
    const roles = cleanRoles(p.roles ?? []);
    const comps = extractCompetencies([p.name, p.purpose, p.problem, p.process, p.role, ...roles.map((r) => r.text), p.outcome, ...p.tools].join("\n")).map((c) => c.key);
    return {
      id: uid("prj"), userId, name: p.name, originalName: p.name, period: { start: p.start, end: p.end }, org: p.org,
      purpose: p.purpose, problem: p.problem, process: p.process, role: p.role || roles.map((r) => r.text).join(", "), ...(roles.length ? { roles } : {}), outcome: p.outcome || p.quantitative.join(", "),
      quantitative: p.quantitative, qualitative: [], tools: p.tools, knowledge: p.knowledge ?? [], ...(doc.url ? { link: doc.url } : {}),
      competencies: comps, industries: [], evidence: [doc.id], aiTags: [DRAFT_TAG, ...comps.slice(0, 2).map(String)], updatedAt: now.toISOString(),
    };
  });
}

const ONE_READ = 18_000;
/** 긴 자료는 문단이 끊기지 않게 나눠 보낸다. 서버는 한 번에 2만 자까지 받는다 */
export function splitText(text: string, size = ONE_READ, most = 3): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest && out.length < most) {
    if (rest.length <= size) { out.push(rest); break; }
    const head = rest.slice(0, size);
    const cut = Math.max(head.lastIndexOf("\n# "), head.lastIndexOf("\n\n"));
    const at = cut > size / 2 ? cut : size;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  return out;
}

/** 나눠 읽은 결과를 하나로 */
export function joinAi(parts: ReadAi[]): ReadAi {
  const all = (key: "skills" | "certificates" | "languages" | "awards") => [...new Set(parts.flatMap((p) => p.profile[key]))];
  return {
    projects: parts.flatMap((p) => p.projects),
    profile: {
      totalYears: Math.max(0, ...parts.map((p) => p.profile.totalYears)), currentCompany: parts.find((p) => p.profile.currentCompany)?.profile.currentCompany ?? "",
      currentRole: parts.find((p) => p.profile.currentRole)?.profile.currentRole ?? "", skills: all("skills"), certificates: all("certificates"), languages: all("languages"), awards: all("awards"),
    },
  };
}

const words = (name: string) => new Set(name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2 && !/^(프로젝트|개선|운영|기획|구축|개발)$/.test(w)));
/** 이름에서 겹치는 낱말의 비율(짧은 쪽 기준) */
function overlap(a: string, b: string) {
  const x = words(a), y = words(b), both = [...x].filter((w) => y.has(w)).length;
  return both / Math.max(1, Math.min(x.size, y.size));
}
const metric = (q: string) => (q.match(/\d[\d,.]*\s?(?:%p|%|\p{L})?/gu) ?? []).map((n) => n.replace(/[\s,]/g, "")).join("|");

/** 서로 다른 자료에서 온 두 프로젝트가 같은 경험인지. 확실할 때만 같다고 본다 */
export function sameProject(a: Project, b: Project): boolean {
  if (norm(a.name).length >= 6 && norm(b.name).length >= 6 && sameTag(a.name, b.name)) return true;
  const near = overlap(a.name, b.name), numbers = a.quantitative.map(metric), shared = b.quantitative.some((q) => numbers.includes(metric(q)));
  const sameStart = !!a.period.start && a.period.start === b.period.start;
  return shared && (near >= 0.3 || sameStart) || sameStart && a.period.end === b.period.end && near >= 0.6;
}

/**
 * 이미 있는 프로젝트에 자료에서 찾은 내용을 보탠다. 적혀 있는 글은 바꾸지 않는다.
 * more: 처음 보는 자료면 true. 빈 칸을 채우는 데 더해, 그 자료에만 있는 숫자·한 일·역할을 뒤에 덧붙인다. 같은 자료를 다시 읽을 때는 빈 칸만 채운다
 */
export function mergeProject(old: Project, made: Project, more: boolean, now = new Date()): Project {
  const keep = (a: string, b: string) => (a.trim() ? a : b);
  const union = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.some((y) => norm(y) === norm(x)))];
  const oldForm = old.aiTags.includes(DRAFT_TAG) && !old.roles?.length; // 형식이 생기기 전에 AI가 만든 초안은 새 형식으로 바꾼다
  const digits = (list: string[]) => list.flatMap((x) => x.match(/\d+(?:[.,]\d+)*/g) ?? []);
  // 같은 숫자를 다르게 적은 것은 또 넣지 않는다
  const newNumbers = made.quantitative.filter((q) => digits([q]).some((n) => !digits(old.quantitative).includes(n)));
  const newRoles = (made.roles ?? []).filter((r) => !(old.roles ?? []).some((x) => overlap(x.text, r.text) >= 0.5));
  const roles = old.roles?.length ? (more ? [...old.roles, ...newRoles].slice(0, MAX_ROLES) : old.roles) : oldForm || !old.role.trim() ? made.roles : undefined;
  const add = (a: string, b: string) => (!a.trim() ? b : !more || !b.trim() || overlap(a, b) >= 0.8 ? a : `${a}\n${b}`.slice(0, 3000));
  return {
    ...old,
    period: old.period.start ? old.period : made.period, org: keep(old.org, made.org), purpose: keep(old.purpose, made.purpose), problem: add(old.problem, made.problem),
    process: add(old.process, made.process), role: keep(old.role, made.role), outcome: oldForm && made.outcome ? made.outcome : keep(old.outcome, made.outcome),
    ...(roles?.length ? { roles } : {}), knowledge: union(old.knowledge ?? [], old.knowledge?.length && !more ? [] : made.knowledge ?? []).slice(0, 10),
    quantitative: !old.quantitative.length ? made.quantitative : more ? [...old.quantitative, ...newNumbers] : old.quantitative, tools: union(old.tools, made.tools), link: old.link ?? made.link,
    evidence: [...new Set([...old.evidence, ...made.evidence])], updatedAt: now.toISOString(),
  };
}

/** 읽은 결과를 내 프로젝트에 더한다. projects는 새로 생긴 것, merged는 이미 있어서 보탠 것 */
export function readDocument(
  d: { userId: string; projects: Project[]; profile: CareerProfile },
  doc: CareerDocument,
  now = new Date(),
  ai: ReadAi | null = null,
): { projects: Project[]; merged: Project[]; result: ReadResult } {
  const found = doc.kind === "자격증" || !doc.inUse || !doc.extractedText?.trim() ? [] : ai ? projectsFromAi(ai, doc, d.userId, now) : draftProjects([doc], d.userId);
  const made: Project[] = [], merged = new Map<string, Project>();
  found.forEach((p, i) => {
    const sameId = ai?.projects[i]?.sameId;
    const list = d.projects.map((x) => merged.get(x.id) ?? x);
    // 같은 자료를 다시 읽을 때는 AI가 이름을 조금 다르게 적어도 같은 경험으로 본다 (이름이 이어지거나 성과 숫자가 같으면)
    const again = (x: Project) => x.evidence.includes(doc.id) && (x.name === p.name || (!!ai && (sameTag(x.name, p.name) || x.quantitative.some((q) => p.quantitative.includes(q)))));
    const old = list.find((x) => x.id === sameId) ?? list.find(again) ?? list.find((x) => sameProject(x, p));
    if (old) { merged.set(old.id, mergeProject(old, p, !old.evidence.includes(doc.id), now)); return; }
    const twin = made.findIndex((x) => x.name === p.name || sameProject(x, p));
    if (twin >= 0) made[twin] = mergeProject(made[twin], p, true, now);
    else made.push({ ...p, fresh: true });
  });
  const before = topRecommended(d.projects, 3, d.profile.desiredRoles[0]).map((r) => r.title);
  const after = topRecommended([...made, ...d.projects.map((x) => merged.get(x.id) ?? x)], 3, d.profile.desiredRoles[0]).map((r) => r.title);
  const checks = checkFacts(d.profile, findProfileFacts([doc], made, now));
  const profileCount = checks.reduce((n, c) => n + (c.found ? (c.state === "found" || c.state === "differs" ? 1 : 0) : (c.extra?.length ?? 0)), 0);
  return {
    projects: made, merged: [...merged.values()],
    result: { ai: !!ai, id: `read-${doc.id}-${now.getTime()}`, docId: doc.id, docName: doc.title ?? doc.name, at: now.toISOString(), projectIds: made.map((p) => p.id), mergedIds: [...merged.keys()], profileCount, recoBefore: before, recoAfter: after, seen: false },
  };
}

/** 분석을 마친 자료인지 */
export const isRead = (doc: CareerDocument) => doc.status === "분석 완료" || !!doc.readAt;
/** 분석할 수 있는 자료: 링크이거나(예시 계정의 링크는 진짜가 아니라 뺀다), 읽어 둔 본문이 있거나, 이 브라우저에 읽을 수 있는 원본이 있다 */
export const canAnalyze = (doc: CareerDocument) => (!!doc.url && !doc.simulated) || !!doc.extractedText?.trim() || (!doc.simulated && canRead(doc.name, doc.mime));
/** '분석하기'를 누르면 읽을 자료. 이미 분석했거나 읽지 못한 자료는 건너뛴다 */
export const isWaiting = (doc: CareerDocument) => doc.inUse && canAnalyze(doc) && !isRead(doc) && !doc.failed && doc.status !== "추출 실패" && doc.status !== "분석 중";

/** 추천 직무가 바뀌었는지 (순서 무시, 상위 목록 구성이 다르면) */
export const recoChanged = (r: Pick<ReadResult, "recoBefore" | "recoAfter">) =>
  r.recoBefore.length !== r.recoAfter.length || r.recoAfter.some((x) => !r.recoBefore.includes(x));
