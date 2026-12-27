/**
 * 경력기술서 쓰기(/studio/resume/write)의 계산 부분.
 * - 지원 직무(희망 직무나 내 공고)마다 글을 따로 둔다. 기간과 추가 질문의 답은 사실이라 내 경험(Project)에 저장한다
 * - AI가 쓴 글은 내가 확인하거나 고치기 전까지 '확인 전'이다. 질문과 제안은 문서에 넣지 않는다
 */
import { INTRO_PARTS, introLines, type IntroFacts, type IntroPart } from "@/features/career-intro";
import { careerPosting, type PostingSource } from "@/features/career-target";
import { MAX_ROLES, periodText, rolesOf, sheetLines, sheetOf, type SheetText } from "@/features/project-format";
import type { Block } from "@/features/resume";
import { hidePersonal, type AiPosting, type SheetAi } from "@/features/site-ai/client";
import type { Project, ProjectNote, Resume } from "@/types";
import { hashString } from "@/lib/utils";

export type SheetSort = "recent" | "fit" | "custom";
export interface SheetItem extends SheetAi {
  /** AI가 쓴 시각. 처음부터 직접 썼으면 없다 */ madeAt?: string;
  /** 내가 확인했거나 고친 시각 */ checkedAt?: string;
  /** 내가 고친 글인지 */ edited?: boolean;
  /** 쓸 때 본 내 경험. 달라졌으면 다시 쓰라고 알린다 */ from: string;
}
export interface SheetPlan { items: Record<string, SheetItem>; sort: SheetSort; order: string[]; excluded: string[]; /** 문서에서 뺄 소개 부분(학력, 강점 등). 정하지 않았으면 있는 것을 모두 넣는다 */ hide?: IntroPart[]; /** 예전 스위치. false면 소개를 모두 뺀 것 */ facts?: boolean }
export const EMPTY_PLAN: SheetPlan = { items: {}, sort: "recent", order: [], excluded: [] };

/* ── 지원 직무 ── */
export interface SheetTarget { key: string; label: string; group: "희망 직무" | "내 공고"; role?: string; posting?: AiPosting; jobId?: string; custom?: Resume["custom"] }
export const NO_TARGET = "none";
export const roleTarget = (role: string): SheetTarget => ({ key: `role:${role}`, label: role, group: "희망 직무", role });

/** 고를 수 있는 지원 직무. asked는 주소로 들어온 공고나 지금 고른 직무라 목록에 없어도 넣는다 */
export function sheetTargets(d: PostingSource & { profile: { desiredRoles: string[] } }, asked = ""): SheetTarget[] {
  const keys = [...(asked.startsWith("job:") || asked.startsWith("record:") ? [asked] : []), ...d.applications.map((a) => `job:${a.jobId}`), ...(d.jobHistory ?? []).map((r) => (r.jobId ? `job:${r.jobId}` : `record:${r.id}`))];
  const roles = [...d.profile.desiredRoles, ...(asked.startsWith("role:") ? [asked.slice(5)] : [])].map((r) => r.trim()).filter(Boolean);
  return [...[...new Set(roles)].map(roleTarget), ...[...new Set(keys)].flatMap((key) => { const p = careerPosting(d, key); return p ? [{ key, group: "내 공고" as const, ...p }] : []; })];
}

/* ── 프로젝트 하나 ── */
/** 화면과 문서에 나오는 글. 아직 쓰지 않았으면 내 경험에 적힌 그대로 */
export const sheetText = (p: Project, item?: SheetItem): SheetText => (item ? { name: item.name, period: periodText(p.period), outcome: item.outcome, roles: item.roles, tools: item.tools, knowledge: item.knowledge } : sheetOf(p));
export const missingOf = (p: Project, s: SheetText): string[] =>
  [!(p.period.start && p.period.end) && "기간", !s.outcome && "핵심성과", !s.roles.length && "담당 역할", !s.tools.length && !s.knowledge.length && "기술"].filter((x): x is string => !!x);

const ASK: Record<string, SheetAi["questions"][number]> = {
  핵심성과: { about: "전후 변화", question: "이 프로젝트를 하고 무엇이 얼마나 달라졌나요?" },
  "담당 역할": { about: "역할", question: "여기서 직접 맡아서 한 일은 무엇인가요?" },
  기술: { about: "기술", question: "실제로 쓴 도구나 프로그램은 무엇인가요?" },
};
/** 아직 답하지 않은 질문. AI가 쓰기 전에는 비어 있는 칸만 묻는다 */
export function questionsOf(p: Project, item?: SheetItem): SheetAi["questions"] {
  const known = new Set((p.notes ?? []).map((n) => n.about));
  const missing = missingOf(p, sheetText(p, item)).flatMap((m) => ASK[m] ?? []);
  const asked = item?.questions ?? [];
  return [...asked, ...missing.filter((m) => !asked.some((q) => q.about === m.about))].filter((q) => !known.has(q.about));
}
/** 답을 내 경험에 더한다. 같은 것을 다시 답하면 새 답으로 바꾼다 */
export function addNotes(p: Project, answers: ProjectNote[]): ProjectNote[] {
  const fresh = answers.map((a) => ({ ...a, answer: a.answer.trim().slice(0, 1500) })).filter((a) => a.answer);
  return [...(p.notes ?? []).filter((n) => !fresh.some((a) => a.about === n.about)), ...fresh];
}

export type SheetStatus = "작성 전" | "추가 정보 필요" | "확인 전" | "작성 완료";
export function statusOf(p: Project, item?: SheetItem): SheetStatus {
  const missing = missingOf(p, sheetText(p, item)).length > 0;
  if (item?.checkedAt && !missing) return "작성 완료";
  if (missing || (item && questionsOf(p, item).length > 0)) return "추가 정보 필요";
  return item ? "확인 전" : "작성 전";
}

const cut = (text: string, max: number) => hidePersonal(text).slice(0, max);
/** 서버에 보내는 프로젝트. 직접 고친 글이 있으면 그 글을 사실로 보낸다 */
export function sheetProject(p: Project, item?: SheetItem) {
  const mine = item?.edited ? item : undefined;
  const list = (items: string[], max: number, count: number) => items.map((x) => cut(x, max)).filter(Boolean).slice(0, count);
  return {
    name: cut(mine?.name ?? p.name, 200), org: cut(p.org, 200), period: periodText(p.period).slice(0, 40), purpose: cut(p.purpose, 3000), problem: cut(p.problem, 3000), process: cut(p.process, 3000), role: cut(p.role, 1000),
    roles: list((mine ? mine.roles : rolesOf(p)).map((r) => (r.kind ? `${r.kind}: ${r.text}` : r.text)), 500, 10), outcome: cut(mine?.outcome ?? p.outcome, 3000),
    quantitative: list(p.quantitative, 300, 20), qualitative: list(p.qualitative, 300, 20), tools: list(mine?.tools ?? p.tools, 100, 30), knowledge: list(mine?.knowledge ?? p.knowledge ?? [], 100, 20),
  };
}
export const sheetBody = (p: Project, target: SheetTarget | undefined, kpis: string[], item?: SheetItem) => ({
  project: sheetProject(p, item), target: (target?.label ?? "").slice(0, 300), kpis: kpis.map((k) => k.slice(0, 40)).slice(0, 8),
  notes: (p.notes ?? []).slice(-16).map((n) => ({ about: n.about, question: n.question.slice(0, 300), answer: cut(n.answer, 1500) })),
});
/** 내 경험이 바뀌었는지 보는 표시 */
export const sourceOf = (p: Project) => hashString(JSON.stringify([sheetProject(p), p.notes ?? []])).toString(36);
export const itemOf = (p: Project, ai: SheetAi, at: string): SheetItem => ({ ...ai, roles: ai.roles.slice(0, MAX_ROLES), madeAt: at, from: sourceOf(p) });

/* ── 순서와 점검 ── */
const endOf = (p: Project) => (p.period.end === "현재" ? "9999" : p.period.end || p.period.start);
const FIT = { 높음: 0, 보통: 1, 낮음: 2 };
export function sortProjects(projects: Project[], plan: Pick<SheetPlan, "items" | "sort" | "order">): Project[] {
  const recent = (a: Project, b: Project) => endOf(b).localeCompare(endOf(a)) || b.period.start.localeCompare(a.period.start);
  const fit = (p: Project) => FIT[plan.items[p.id]?.fit ?? "보통"];
  const at = (p: Project) => { const i = plan.order.indexOf(p.id); return i < 0 ? plan.order.length : i; };
  return [...projects].sort((a, b) => (plan.sort === "fit" ? fit(a) - fit(b) : plan.sort === "custom" ? at(a) - at(b) : 0) || recent(a, b));
}

/** 경력 기간 가운데 프로젝트가 하나도 없는 해 */
export function emptyYears(projects: Project[], totalYears: number, now = new Date()): number[] {
  const last = now.getFullYear(), count = Math.min(Math.floor(totalYears), 30);
  const spans = projects.filter((p) => p.period.start).map((p) => [Number(p.period.start.slice(0, 4)), p.period.end === "현재" ? last : Number((p.period.end || p.period.start).slice(0, 4))]);
  return Array.from({ length: count }, (_, i) => last - count + 1 + i).filter((y) => !spans.some(([a, b]) => a <= y && y <= b));
}

/** 규칙으로 보는 작성 기준. AI 제안과 따로 보여 준다 */
export function checks(projects: Project[], plan: Pick<SheetPlan, "items">, totalYears: number, now = new Date()): { id: string; text: string; projects: Project[] }[] {
  const text = (p: Project) => sheetText(p, plan.items[p.id]);
  const years = emptyYears(projects, totalYears, now);
  return [
    { id: "number", text: "핵심성과에 숫자가 없어요. 비율, 건수, 시간 가운데 아는 것이 있으면 넣어 주세요.", projects: projects.filter((p) => text(p).outcome && !/\d/.test(text(p).outcome)) },
    { id: "roles", text: "담당 역할이 3개보다 적어요. 3~5개가 알맞지만, 없는 일을 만들어 채우지는 마세요.", projects: projects.filter((p) => { const n = text(p).roles.length; return n > 0 && n < 3; }) },
    { id: "fit", text: "지원 직무와 거리가 있어요. 최종 경력기술서에서 빼도 괜찮아요.", projects: projects.filter((p) => plan.items[p.id]?.fit === "낮음") },
    ...(years.length ? [{ id: "years", text: `${years.join(", ")}년에 한 프로젝트가 없어요. 한 해에 하나쯤 있으면 좋지만 꼭 채우지 않아도 돼요.`, projects: [] }] : []),
  ].filter((c) => c.projects.length || c.id === "years");
}

/* ── 최종 문서 ── */
export const yearsText = (years: number) => { const m = Math.round(years * 12); return [m >= 12 && `${Math.floor(m / 12)}년`, m % 12 > 0 && `${m % 12}개월`].filter(Boolean).join(" "); };
type Plain = Omit<Block, "id" | "section">;
/** 문서에서 뺀 소개 부분 */
export const hiddenParts = (plan: Pick<SheetPlan, "hide" | "facts">): IntroPart[] => plan.hide ?? (plan.facts === false ? INTRO_PARTS.map((x) => x.key) : []);
/** 이름과 소개(인적 사항·학력·교육·강점·회사)가 먼저, 그다음 프로젝트, 마지막에 자격증·어학·수상 */
export function finalBlocks(o: { name: string; target?: SheetTarget; totalYears: number; projects: Project[]; items: SheetPlan["items"]; facts?: IntroFacts; hide?: IntroPart[] }): Plain[] {
  const head = [o.target && `지원 직무: ${o.target.label}`, o.totalYears > 0 && `총 경력: ${yearsText(o.totalYears)}`].filter(Boolean).join(" · ");
  const parts = introLines(o.facts ?? {}), show = (key: IntroPart) => (o.hide?.includes(key) ? [] : parts[key]);
  return [
    { tag: "h1", text: `${o.name} · 경력기술서` }, ...(head ? [{ tag: "p" as const, text: head }] : []),
    ...INTRO_PARTS.filter((x) => x.key !== "extra").flatMap((x) => show(x.key)),
    { tag: "h2", text: "Project Experience" }, ...o.projects.flatMap((p) => sheetLines(sheetText(p, o.items[p.id]))),
    ...show("extra"),
  ];
}
/** 붙여 넣기 좋은 글 */
export const plainText = (blocks: Plain[]) => blocks.map((b, i) => `${b.tag === "h3" || (b.tag === "h2" && i) ? "\n" : ""}${b.tag === "li" ? "- " : ""}${b.text}`).join("\n");
