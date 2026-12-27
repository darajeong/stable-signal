/**
 * 내 경험 · 자료를 넣으면 AI가 저절로 읽는다. 이미 읽은 글은 다시 읽지 않고, 링크는 바뀐 부분만 읽는다.
 * 파일 하나를 읽으면 결과가 세 군데로 퍼진다: 프로젝트(자동으로 만듦), 내 프로필(넣을 만한 정보), 추천 직무(바뀌었는지).
 * 그 결과를 ReadResult 한 장으로 모아 'AI가 방금 읽었어요' 카드에 보여 준다.
 * - 이미 있는 경험이면 또 만들지 않고 보탠다. 내가 고친 칸은 바꾸지 않는다 (다시 읽어도 안전)
 * - 자격증 파일과, 내가 '교육 자료'라고 고른 자료는 프로젝트를 만들지 않고 내 프로필 정보(자격증, 배운 내용)로만 본다
 */
import type { CareerDocument, CareerProfile, Project } from "@/types";
import type { ReadAi } from "@/features/site-ai/client";
import { extractCompetencies } from "@/mocks/competencies";
import { hashString, uid } from "@/lib/utils";
import { cleanRoles, linesOf, MAX_OUTCOMES, MAX_ROLES } from "@/features/project-format";
import { DRAFT_TAG, draftProjects } from "@/features/projects-from-docs";
import { checkFacts, findProfileFacts, norm, sameTag } from "@/features/profile-facts";
import { realTool } from "@/features/skill-noise";
import { canRead } from "@/lib/file-extract";
import { linkKind } from "@/features/read-link";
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
    return withMarks({
      id: uid("prj"), userId, name: p.name, originalName: p.name, period: { start: p.start, end: p.end }, org: p.org,
      purpose: p.purpose, problem: p.problem, process: p.process, role: p.role || roles.map((r) => r.text).join(", "), ...(roles.length ? { roles } : {}), outcome: p.outcome || p.quantitative.join(", "),
      quantitative: p.quantitative, qualitative: [], tools: p.tools.filter(realTool), knowledge: p.knowledge ?? [], ...(doc.url ? { link: doc.url } : {}),
      competencies: comps, industries: [], evidence: [doc.id], aiTags: [DRAFT_TAG, ...comps.slice(0, 2).map(String)], updatedAt: now.toISOString(),
    });
  });
}

/* ── AI가 쓴 칸인지, 내가 고친 칸인지 ── */
const FIELDS = ["period", "org", "purpose", "problem", "process", "role", "roles", "outcome", "quantitative", "knowledge"] as const;
type Field = (typeof FIELDS)[number];
const markOf = (p: Project, f: Field) => hashString(JSON.stringify(p[f] ?? null));
const withMarks = (p: Project): Project => ({ ...p, ai: Object.fromEntries(FIELDS.map((f) => [f, markOf(p, f)])) });
/** AI가 쓴 그대로인 칸들. reads: 자료를 읽은 때. 표시가 생기기 전에 만든 프로젝트는 읽은 뒤 저장한 적이 없으면 그대로라고 본다 */
const untouched = (p: Project, reads: string[]) => new Set<Field>(FIELDS.filter((f) => (p.ai ? p.ai[f] === markOf(p, f) : p.aiTags.includes(DRAFT_TAG) && reads.includes(p.updatedAt))));

/** 한 번에 보내는 글의 길이. 자세히 옮겨 적을수록 답이 길어져서, 화면 중계가 끊는 55초 안에 끝나게 작게 나눈다 */
const ONE_READ = 5_000;
const HEADING = /^(#{1,6})\s+(.+)/;
const DATED = /기간\s*[:：·|]|(?:19|20)\d{2}\s?[.\-/년]\s?\d{0,2}[^\n]{0,12}(?:~|–|—|-)/;
/** 긴 자료를 경험 하나가 둘로 갈리지 않게 나눈다. 소제목이나 기간이 적힌 제목 앞, 없으면 빈 줄에서 나눈다. 뒷부분에는 위에 있던 큰 제목을 붙여 어디에 속한 글인지 알린다 */
export function splitText(text: string, size = ONE_READ, most = 20): string[] {
  const lines = text.trim().split("\n"), out: string[] = [];
  const near = (i: number) => lines.slice(i + 1, i + 5).filter((l) => l.trim()).slice(0, 2);
  const strength = (i: number) => {
    const line = lines[i].trim();
    if (!line) return 0;
    if (HEADING.test(line) || /^(\[[^\]]{2,}\]|■|▶|◆)/.test(line)) return 3;
    if (line.length <= 80 && !DATED.test(line) && near(i).some((l) => l.length <= 80 && DATED.test(l))) return 3;
    return i > 0 && !lines[i - 1].trim() ? 2 : 1;
  };
  let from = 0, above: [number, string][] = [];
  while (from < lines.length && out.length < most) {
    let to = from, length = 0, best = -1, power = 0;
    while (to < lines.length && (length + lines[to].length + 1 <= size || to === from)) {
      length += lines[to].length + 1; to++;
      if (to < lines.length && length > size * 0.35 && strength(to) >= power) { best = to; power = strength(to); }
    }
    const end = to >= lines.length ? lines.length : best > from ? best : to, first = lines[from].match(HEADING);
    const path = above.filter(([level]) => !first || level < first[1].length).map(([, name]) => name);
    out.push(`${path.length ? `(앞 제목: ${path.join(" > ")})\n` : ""}${lines.slice(from, end).join("\n").trim()}`);
    for (const line of lines.slice(from, end)) { const h = line.match(HEADING); if (h) above = [...above.filter(([level]) => level < h[1].length), [h[1].length, h[2].trim().slice(0, 80)]]; }
    from = end;
  }
  return out.filter((part) => part.replace(/^\(앞 제목:[^\n]*\n?/, "").trim());
}

/** 나눠 읽은 결과를 하나로 */
export function joinAi(parts: ReadAi[]): ReadAi {
  const all = (key: "skills" | "certificates" | "languages" | "awards") => [...new Set(parts.flatMap((p) => p.profile[key]))];
  /** 새 서버만 주는 칸. 아무 답에도 없으면 '못 찾음'이 아니라 '아직 모름'이라 비워 둔다 */
  const later = (key: "education" | "learned" | "strengths" | "work") => { const found = parts.flatMap((p) => p.profile[key] ? [p.profile[key]] : []); return found.length ? { [key]: [...new Set(found.flat())] } : {}; };
  const kinds = parts.map((p) => p.kind).filter((k) => !!k), sure = kinds.filter((k) => k !== "기타");
  const count = (k: (typeof kinds)[number]) => sure.filter((x) => x === k).length;
  return {
    kind: [...sure].sort((a, b) => count(b) - count(a))[0] ?? kinds[0], projects: parts.flatMap((p) => p.projects),
    profile: {
      totalYears: Math.max(0, ...parts.map((p) => p.profile.totalYears)), currentCompany: parts.find((p) => p.profile.currentCompany)?.profile.currentCompany ?? "",
      currentRole: parts.find((p) => p.profile.currentRole)?.profile.currentRole ?? "", skills: all("skills"), certificates: all("certificates"), languages: all("languages"), awards: all("awards"), ...later("education"), ...later("learned"), ...later("strengths"), ...later("work"),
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
 * 이미 있는 프로젝트에 자료에서 찾은 내용을 보탠다. 내가 고친 칸은 바꾸지 않는다.
 * - more: 처음 보는 자료거나 자료의 글이 바뀌었으면 true. 그 자료에만 있는 숫자·한 일·역할을 뒤에 덧붙인다
 * - AI가 쓴 그대로인 칸은, 그 프로젝트가 이 자료에서만 왔으면 새로 읽은 글로 바꾸고, 다른 자료도 있으면 같은 말 가운데 자세한 쪽을 남긴다
 * - together: 방금 같은 자료의 앞부분에서 읽은 것에 뒷부분을 보탤 때. 앞부분을 지우지 않는다
 */
export function mergeProject(old: Project, made: Project, more: boolean, now = new Date(), reads: string[] = [], together = false): Project {
  const free = untouched(old, reads), alone = !together && old.evidence.every((id) => made.evidence.includes(id));
  const text = (f: "org" | "purpose" | "problem" | "process" | "role") => {
    const a = old[f], b = made[f];
    if (!a.trim() || !b.trim()) return a.trim() ? a : b;
    if (free.has(f) && alone) return b;
    return f !== "problem" && f !== "process" || !more || overlap(a, b) >= 0.8 ? a : `${a}\n${b}`.slice(0, 3000);
  };
  const union = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.some((y) => norm(y) === norm(x)))];
  /** 줄마다 견줘서 합친다. 고친 칸이면 있던 줄은 그대로 두고 새 줄만 뒤에 붙인다 */
  const lines = <T,>(f: Field, a: T[], b: T[], say: (x: T) => string, most: number): T[] => {
    if (!a.length || !b.length) return a.length ? a : b;
    if (free.has(f) && alone) return b;
    if (!more && !free.has(f)) return a;
    const out = [...a];
    for (const line of b) {
      const at = out.findIndex((x) => overlap(say(x), say(line)) >= 0.5);
      if (at < 0) out.push(line);
      else if (free.has(f) && say(line).length > say(out[at]).length) out[at] = line;
    }
    return out.slice(0, Math.max(most, a.length));
  };
  const digits = (list: string[]) => list.flatMap((x) => x.match(/\d+(?:[.,]\d+)*/g) ?? []);
  // 같은 숫자를 다르게 적은 것은 또 넣지 않는다
  const newNumbers = made.quantitative.filter((q) => digits([q]).some((n) => !digits(old.quantitative).includes(n)));
  // 형식이 생기기 전에 한 줄로 적은 역할은 내가 적은 것이면 그대로 둔다
  const oneLine = !old.roles?.length && !!old.role.trim() && !free.has("role") && !old.aiTags.includes(DRAFT_TAG);
  const roles = oneLine ? [] : lines("roles", old.roles ?? [], made.roles ?? [], (r) => r.text, MAX_ROLES);
  const next: Project = {
    ...old,
    period: !old.period.start || free.has("period") && alone && made.period.start ? made.period : old.period, org: text("org"), purpose: text("purpose"), problem: text("problem"), process: text("process"), role: text("role"),
    outcome: free.has("outcome") ? lines("outcome", linesOf(old.outcome), linesOf(made.outcome), (x) => x, MAX_OUTCOMES).join("\n") : old.outcome.trim() ? old.outcome : made.outcome,
    ...(roles.length ? { roles } : {}), knowledge: free.has("knowledge") && alone && made.knowledge?.length ? made.knowledge : union(old.knowledge ?? [], old.knowledge?.length && !more ? [] : made.knowledge ?? []).slice(0, 10),
    quantitative: !old.quantitative.length || free.has("quantitative") && alone && made.quantitative.length ? made.quantitative : more ? [...old.quantitative, ...newNumbers] : old.quantitative,
    tools: union(old.tools, made.tools), link: old.link ?? made.link, evidence: [...new Set([...old.evidence, ...made.evidence])], updatedAt: now.toISOString(),
  };
  const blank = (f: Field) => { const v = old[f]; return !v || (typeof v === "string" ? !v.trim() : Array.isArray(v) ? !v.length : !v.start); };
  // 비어 있었거나 손대지 않은 칸은 여전히 AI가 쓴 칸이다. 고친 칸에는 맞지 않는 표시(0)를 남긴다
  return { ...next, ai: Object.fromEntries(FIELDS.map((f) => [f, free.has(f) || blank(f) ? markOf(next, f) : 0])) };
}

/** 프로젝트를 만들지 않는 자료인지. '교육 자료'는 내가 직접 고른 때만 그렇다. 수업에서 한 팀 프로젝트가 있을 수 있어서다 */
export const noProjects = (doc: Pick<CareerDocument, "kind" | "kindByMe">) => doc.kind === "자격증" || doc.kind === "교육 자료" && !!doc.kindByMe;

/** 읽은 결과를 내 프로젝트에 더한다. projects는 새로 생긴 것, merged는 이미 있어서 보탠 것 */
export function readDocument(
  d: { userId: string; projects: Project[]; profile: CareerProfile; readResults?: ReadResult[] },
  doc: CareerDocument,
  now = new Date(),
  ai: ReadAi | null = null,
  /** 전에 읽은 자료인데 글이 바뀌었으면 true */ changed = false,
): { projects: Project[]; merged: Project[]; result: ReadResult } {
  const found = noProjects(doc) || !doc.inUse || !doc.extractedText?.trim() ? [] : ai ? projectsFromAi(ai, doc, d.userId, now) : draftProjects([doc], d.userId);
  const made: Project[] = [], merged = new Map<string, Project>(), reads = (d.readResults ?? []).map((r) => r.at);
  found.forEach((p, i) => {
    const sameId = ai?.projects[i]?.sameId;
    const list = d.projects.map((x) => merged.get(x.id) ?? x);
    // 같은 자료를 다시 읽을 때는 AI가 이름을 조금 다르게 적어도 같은 경험으로 본다 (이름이 이어지거나 성과 숫자가 같으면)
    const again = (x: Project) => x.evidence.includes(doc.id) && (x.name === p.name || (!!ai && (sameTag(x.name, p.name) || x.quantitative.some((q) => p.quantitative.includes(q)))));
    const old = list.find((x) => x.id === sameId) ?? list.find(again) ?? list.find((x) => sameProject(x, p));
    if (old) { merged.set(old.id, merged.has(old.id) ? mergeProject(old, p, true, now, [], true) : mergeProject(old, p, changed || !old.evidence.includes(doc.id), now, reads)); return; }
    const twin = made.findIndex((x) => x.name === p.name || sameProject(x, p));
    if (twin >= 0) made[twin] = mergeProject(made[twin], p, true, now, [], true);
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

/** 자료를 읽는 방식. AI에게 시키는 말이 크게 나아지면 올린다. 그러면 전에 읽은 자료도 한 번 다시 읽는다 (2: 담당 역할과 핵심성과를 줄이지 않고 자세히, 깃허브는 코드까지. 3: 학력과 배운 내용도 찾고, 노션은 하위 페이지를 끝까지. 4: 강점과 다닌 회사도 찾고, 기획서의 글을 내 이력으로 잘못 읽지 않게) */
export const READ_FORMAT = 4;
export const partMark = (text: string) => hashString(text);
const HOUR = 3_600_000;

/** 분석을 마친 자료인지 */
export const isRead = (doc: CareerDocument) => doc.status === "분석 완료" || !!doc.readAt;
/** 분석할 수 있는 자료: 링크이거나(예시 계정의 링크는 진짜가 아니라 뺀다), 읽어 둔 본문이 있거나, 이 브라우저에 읽을 수 있는 원본이 있다 */
export const canAnalyze = (doc: CareerDocument) => (!!doc.url && !doc.simulated) || !!doc.extractedText?.trim() || (!doc.simulated && canRead(doc.name, doc.mime));
/**
 * 지금 읽을 자료인지. 단추 없이 저절로 읽으므로 여기서 정한다.
 * - 새 자료와, 예전 방식으로 읽은 자료: 바로
 * - 다 읽은 파일: 글이 바뀌지 않으니 다시 읽지 않는다
 * - 링크: 한 시간에 한 번 바뀐 것이 있는지만 본다. 읽지 못한 자료도 한 시간 뒤에 다시 해 본다
 * - 올리다가 화면을 닫아 '분석 중'에 멈춘 자료는 5분 뒤에 이어서 읽는다
 */
export function isDue(doc: CareerDocument, now = Date.now()): boolean {
  if (!doc.inUse || doc.simulated || !canAnalyze(doc) || doc.status === "분석 중" && now - Date.parse(doc.uploadedAt) < HOUR / 12) return false;
  if (doc.url && !linkKind(doc.url)) return !isRead(doc) && !doc.failed; // 예전에 받던 포트폴리오 사이트. 못 읽으니 한 번만 알려 준다
  const rested = !doc.checkedAt || now - Date.parse(doc.checkedAt) > HOUR;
  if (doc.failed) return rested && (!!doc.url || !!doc.extractedText?.trim());
  return !isRead(doc) || rested && (!!doc.url || doc.format !== READ_FORMAT);
}

/** 추천 직무가 바뀌었는지 (순서 무시, 상위 목록 구성이 다르면) */
export const recoChanged = (r: Pick<ReadResult, "recoBefore" | "recoAfter">) =>
  r.recoBefore.length !== r.recoAfter.length || r.recoAfter.some((x) => !r.recoBefore.includes(x));
