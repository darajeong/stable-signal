/**
 * 경력기술서(/studio/resume/write)의 계산 부분.
 * - 공고마다 글을 따로 둔다. 공고에서 아직 쓰지 않은 프로젝트는 공고 없이 쓴 기본 글을 보여 준다. 기간과 추가 질문의 답은 사실이라 내 경험(Project)에 저장한다
 * - AI가 쓴 글은 내가 확인하거나 고치기 전까지 '확인 전'이다. 질문과 제안은 문서에 넣지 않는다
 */
import { INTRO_PARTS, introLines, TAIL_PARTS, type IntroFacts, type IntroPart } from "@/features/career-intro";
import { careerPosting, type PostingSource } from "@/features/career-target";
import type { JobRecord } from "@/features/job-history";
import { MAX_ROLES, periodText, rolesOf, sheetLines, sheetOf, sortProjects as byProjectSort, type ProjectSort, type SheetText } from "@/features/project-format";
import type { Block } from "@/features/resume";
import { hidePersonal, type AiPosting, type MatchAi, type SheetAi } from "@/features/site-ai/client";
import type { Project, ProjectNote, Resume } from "@/types";
import { hashString } from "@/lib/utils";

/** name·period·added는 내 경험과 같은 정렬이다. recent는 전에 쓰던 기본값이라 이름순으로 읽는다 (basePlan) */
export type SheetSort = "name" | "period" | "added" | "recent" | "fit" | "custom";
export const SHEET_SORTS: { value: SheetSort; label: ProjectSort }[] = [{ value: "name", label: "프로젝트 이름순" }, { value: "period", label: "프로젝트 기간순" }, { value: "added", label: "입력 최신순" }];
export interface SheetItem extends SheetAi {
  /** AI가 쓴 시각. 처음부터 직접 썼으면 없다 */ madeAt?: string;
  /** 내가 확인했거나 고친 시각 */ checkedAt?: string;
  /** 내가 고친 글인지 */ edited?: boolean;
  /** 쓸 때 본 내 경험. 달라졌으면 다시 쓰라고 알린다 */ from: string;
  /** 직접 고친 글을 AI가 다시 썼을 때, 고쳤던 글. 다음에 다시 써도 거기 적은 사실을 잃지 않는다 */ own?: Pick<SheetAi, "name" | "outcome" | "roles" | "tools" | "knowledge">;
  /** 부탁하면서 직접 적은 말 */ said?: string[];
}
/** 공고를 읽고 고른 것. seen은 그때 있던 프로젝트. 나중에 생긴 프로젝트는 직접 켜기 전까지 넣지 않는다 */
export interface SheetMatch extends MatchAi { seen: string[]; at: string }
export interface SheetPlan { match?: SheetMatch; items: Record<string, SheetItem>; sort: SheetSort; order: string[]; excluded: string[]; /** 문서에서 뺄 소개 부분(학력, 강점 등). 정하지 않았으면 있는 것을 모두 넣는다 */ hide?: IntroPart[]; /** 예전 스위치. false면 소개를 모두 뺀 것 */ facts?: boolean }
export const EMPTY_PLAN: SheetPlan = { items: {}, sort: "name", order: [], excluded: [] };

/* ── 지원 직무 ── */
export interface SheetTarget { key: string; label: string; group: "희망 직무" | "내 공고"; role?: string; posting?: AiPosting; jobId?: string; custom?: Resume["custom"]; /** 내가 넣은 공고의 기록. brief가 있으면 공고 글은 아직 없다 */ record?: JobRecord }
export const NO_TARGET = "none";
export const roleTarget = (role: string): SheetTarget => ({ key: `role:${role}`, label: role, group: "희망 직무", role });

/** 고를 수 있는 공고. asked는 주소로 들어온 공고나 지금 고른 것이라 목록에 없어도 넣는다. 희망 직무는 전에 그 직무로 써 둔 글이 있을 때만 남긴다 */
export function sheetTargets(d: PostingSource & { careerSheets?: Record<string, SheetPlan> }, asked = ""): SheetTarget[] {
  const keys = [...(asked.startsWith("job:") || asked.startsWith("record:") ? [asked] : []), ...(d.jobHistory ?? []).map((r) => (r.jobId ? `job:${r.jobId}` : `record:${r.id}`)), ...d.applications.map((a) => `job:${a.jobId}`)];
  const roles = Object.entries(d.careerSheets ?? {}).filter(([key, plan]) => key.startsWith("role:") && Object.keys(plan.items).length > 0).map(([key]) => key.slice(5));
  return [...[...new Set(keys)].flatMap((key) => { const p = careerPosting(d, key); return p ? [{ key, group: "내 공고" as const, ...p }] : []; }), ...roles.map(roleTarget)];
}

/**
 * 전에는 희망 직무마다 글을 따로 썼다. 기본 경력기술서가 비어 있으면 보고 있던 직무의 글을 그대로 기본으로 옮긴다.
 * 다른 직무로 써 둔 글은 목록에 남긴다. 옮길 것이 없으면 null
 */
export function adoptRolePlan(d: { careerTarget?: string; careerSheets?: Record<string, SheetPlan> }): { careerTarget: string; careerSheets: Record<string, SheetPlan> } | null {
  const plans = d.careerSheets ?? {}, size = (key: string) => Object.keys(plans[key]?.items ?? {}).length;
  const roles = Object.keys(plans).filter((key) => key.startsWith("role:") && size(key)).sort((a, b) => size(b) - size(a));
  if (size(NO_TARGET) || !roles.length) return null;
  const from = roles.find((key) => key === d.careerTarget) ?? roles[0], { [from]: plan, ...rest } = plans;
  return { careerTarget: !d.careerTarget || d.careerTarget === from ? NO_TARGET : d.careerTarget, careerSheets: { ...rest, [NO_TARGET]: { ...plans[NO_TARGET], ...plan } } };
}

/* ── 공고에 맞는 프로젝트 고르기 ── */
/** 문서에 넣을 프로젝트인지 */
export const isOn = (plan: Pick<SheetPlan, "excluded" | "match" | "items">, id: string) => !plan.excluded.includes(id) && (!plan.match || plan.match.seen.includes(id) || !!plan.items[id]);
/** 프로젝트 여럿을 문서에 넣거나 뺀다 */
export const setOn = (plan: SheetPlan, ids: string[], on: boolean): Partial<SheetPlan> => ({
  excluded: on ? plan.excluded.filter((id) => !ids.includes(id)) : [...new Set([...plan.excluded, ...ids])],
  ...(on && plan.match && { match: { ...plan.match, seen: [...new Set([...plan.match.seen, ...ids])] } }),
});
export function matchBody(projects: Project[], posting: AiPosting, items: SheetPlan["items"]) {
  const list = projects.slice(0, 150), most = Math.min(1500, Math.floor(76_000 / Math.max(list.length, 1)));
  return {
    posting,
    projects: list.map((p) => {
      const s = sheetProject(p, items[p.id]);
      const text = [s.outcome || s.quantitative.join(", "), s.roles.join("\n") || s.role, [...s.tools, ...s.knowledge].join(", "), s.process, s.problem, s.purpose].filter(Boolean).join("\n");
      return { id: p.id, name: s.name, org: s.org, period: s.period, text: text.slice(0, most) };
    }),
  };
}
/** 메일에 적힌 것만 아는 공고면, 메일과 비교할 때 맞았던 프로젝트를 맨 앞에 둔다. 공고 글을 보지 못했으니 '이 공고가 찾는 것'은 비운다. AI가 쉬고 있어도 그 프로젝트는 넣는다 */
export function withBrief(ai: MatchAi | null, brief: JobRecord["brief"]): MatchAi | null {
  if (!brief || (!ai && !brief.picks.length)) return ai;
  return { points: [], kpis: ai?.kpis ?? [], picks: [...brief.picks, ...(ai?.picks ?? []).filter((p) => !brief.picks.some((x) => x.id === p.id))] };
}
/** 고른 결과를 문서에 옮긴다. choose면 맞는 프로젝트만 남기고, 맞는 순서로 늘어놓는다 */
export function applyMatch(plan: SheetPlan, ai: MatchAi, ids: string[], at: string, choose: boolean): Partial<SheetPlan> {
  const picks = ai.picks.filter((p) => ids.includes(p.id)), chosen = picks.map((p) => p.id);
  const match: SheetMatch = { points: ai.points, kpis: ai.kpis, picks, seen: ids, at };
  if (!choose || !chosen.length) return { match };
  const rest = ids.filter((id) => !chosen.includes(id));
  return { match, excluded: rest, sort: "custom", order: [...chosen, ...rest] };
}
/** 이 프로젝트를 쓸 때 앞세울, 공고가 찾는 것. 고를 때 이어진 것이 없으면 모두 보낸다 */
export function wantsOf(match: SheetMatch | undefined, id: string): string[] {
  const all = match?.points ?? [], mine = all.filter((p) => p.projects.includes(id));
  return (mine.length ? mine : all).map((p) => [p.label, p.quote].filter(Boolean).join(": ").slice(0, 300)).slice(0, 8);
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
const ownText = (item?: SheetItem): SheetItem["own"] => (item?.edited ? { name: item.name, outcome: item.outcome, roles: item.roles, tools: item.tools, knowledge: item.knowledge } : item?.own);
export function sheetProject(p: Project, item?: SheetItem) {
  const mine = ownText(item);
  const list = (items: string[], max: number, count: number) => items.map((x) => cut(x, max)).filter(Boolean).slice(0, count);
  return {
    name: cut(mine?.name ?? p.name, 200), org: cut(p.org, 200), period: periodText(p.period).slice(0, 40), purpose: cut(p.purpose, 3000), problem: cut(p.problem, 3000), process: cut(p.process, 3000), role: cut(p.role, 1000),
    roles: list((mine ? mine.roles : rolesOf(p)).map((r) => (r.kind ? `${r.kind}: ${r.text}` : r.text)), 500, 10), outcome: cut(mine?.outcome ?? p.outcome, 3000),
    quantitative: list(p.quantitative, 300, 20), qualitative: list(p.qualitative, 300, 20), tools: list(mine?.tools ?? p.tools, 100, 30), knowledge: list(mine?.knowledge ?? p.knowledge ?? [], 100, 20),
  };
}
/** ask: 지금 글을 이렇게 고쳐 달라는 부탁. now: 지금 보이는 글. wants: 공고가 찾는 것. source: 올린 자료에서 이 프로젝트가 나오는 부분. 다듬기 전 성과도 보내서 거기 있던 숫자를 잃지 않게 한다 */
export const sheetBody = (p: Project, target: SheetTarget | undefined, kpis: string[], item?: SheetItem, more: { wants?: string[]; source?: string; ask?: string; now?: string } = {}) => ({
  project: sheetProject(p, item), target: (target?.label ?? "").slice(0, 300), kpis: kpis.map((k) => k.slice(0, 40)).slice(0, 8),
  notes: (p.notes ?? []).slice(-16).map((n) => ({ about: n.about, question: n.question.slice(0, 300), answer: cut(n.answer, 1500) })),
  wants: more.wants ?? [], source: cut(more.source ?? "", 6000), ask: cut(more.ask ?? "", 300), now: more.ask ? cut(more.now ?? "", 6000) : "", before: cut(item?.outcome ?? "", 3000), said: (item?.said ?? []).map((x) => cut(x, 300)),
});
/** 내 경험이 바뀌었는지 보는 표시 */
export const sourceOf = (p: Project) => hashString(JSON.stringify([sheetProject(p), p.notes ?? []])).toString(36);
/** before: 다시 쓰기 전 글. 거기에 직접 적은 사실은 이어 간다 */
export function itemOf(p: Project, ai: SheetAi, at: string, before?: SheetItem, said?: string): SheetItem {
  const own = ownText(before), all = [...(before?.said ?? []), ...(said ? [said] : [])].slice(-5);
  return { ...ai, roles: ai.roles.slice(0, MAX_ROLES), madeAt: at, from: sourceOf(p), ...(own && { own }), ...(all.length && { said: all }) };
}

/** 직접 고친 글을 저장할 모양으로. 확인하지 못한 말이 글에 남아 있으면 아직 확인한 것으로 보지 않는다 */
export function editItem(p: Project, item: SheetItem | undefined, patch: Partial<Pick<SheetItem, "name" | "outcome" | "roles" | "tools" | "knowledge">>, at: string): SheetItem {
  const { name, outcome, roles, tools, knowledge } = { ...sheetText(p, item), ...patch };
  const next: SheetItem = { kpi: "", fit: "보통", fit_note: "", questions: [], tips: [], result: "", doubt: [], from: sourceOf(p), ...item, name, outcome, roles: roles.map((r) => ({ kind: r.kind ?? "", text: r.text })), tools, knowledge, edited: true };
  const all = JSON.stringify([name, outcome, roles, tools, knowledge]), doubt = next.doubt.filter((x) => all.includes(x));
  return { ...next, doubt, checkedAt: doubt.length ? item?.checkedAt : at };
}

/* ── 순서와 점검 ── */
/** 처음에는 이름순으로 놓는다. 전에 희망 직무로 쓰던 글을 옮겨 오면 '직무에 가까운 순'이 남아 있다 */
export const basePlan = (key: string, plan: SheetPlan = EMPTY_PLAN): SheetPlan => (plan.sort === "recent" || (key === NO_TARGET && plan.sort === "fit") ? { ...plan, sort: "name" } : plan);
const endOf = (p: Project) => (p.period.end === "현재" ? "9999" : p.period.end || p.period.start);
const FIT = { 높음: 0, 보통: 1, 낮음: 2 };
export function sortProjects(projects: Project[], plan: Pick<SheetPlan, "items" | "sort" | "order">): Project[] {
  const same = SHEET_SORTS.find((x) => x.value === plan.sort);
  if (same) { // 다듬은 이름이 있으면 화면에 보이는 그 이름으로 늘어놓는다
    const own = new Map(projects.map((p) => [p.id, p]));
    return byProjectSort(projects.map((p) => ({ ...p, name: sheetText(p, plan.items[p.id]).name })), same.label).map((p) => own.get(p.id)!);
  }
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

/** 규칙으로 보는 작성 기준. AI 제안과 같이 프로젝트 아래에 보여 주고, 문서에는 넣지 않는다 */
export function checksOf(p: Project, item?: SheetItem): string[] {
  const s = sheetText(p, item);
  return [
    s.outcome && !/\d/.test(s.outcome) && "핵심성과에 숫자가 없어요. 비율, 건수, 시간 가운데 아는 것이 있으면 넣어 주세요.",
    s.roles.length > 0 && s.roles.length < 3 && "담당 역할이 3개보다 적어요. 3~5개가 알맞지만, 없는 일을 만들어 채우지는 마세요.",
  ].filter((x): x is string => !!x);
}

/* ── 최종 문서 ── */
export const yearsText = (years: number) => { const m = Math.round(years * 12); return [m >= 12 && `${Math.floor(m / 12)}년`, m % 12 > 0 && `${m % 12}개월`].filter(Boolean).join(" "); };
type Plain = Omit<Block, "id" | "section">;
/** 문서에서 뺀 소개 부분 */
export const hiddenParts = (plan: { hide?: string[]; facts?: boolean }): IntroPart[] => {
  // 'extra'는 자격증·어학·수상을 한 칸으로 켜고 끄던 때의 이름
  const off = plan.hide?.flatMap((x) => (x === "extra" ? ["certificates", "activities"] : [x])) ?? [];
  return INTRO_PARTS.map((x) => x.key).filter((key) => (plan.hide ? off.includes(key) : plan.facts === false));
};
export interface FinalPart { key: "head" | "projects" | IntroPart | `project:${string}`; lines: Plain[] }
/** 이름 아래 한 줄: '지원 공고: … · '과 '총 경력: …' */
export function headText(target: SheetTarget | undefined, totalYears: number): { before: string; years: string } {
  const years = totalYears > 0 ? `총 경력: ${yearsText(totalYears)}` : "", goal = target ? `${target.posting ? "지원 공고" : "지원 직무"}: ${target.label}` : "";
  return { before: goal && years ? `${goal} · ` : goal, years };
}
interface FinalInput { name: string; target?: SheetTarget; totalYears: number; projects: Project[]; items: SheetPlan["items"]; facts?: IntroFacts; hide?: IntroPart[] }
/** 문서를 부분으로 나눈 것. 이름과 소개(인적 사항·학력·교육·강점·회사)가 먼저, 그다음 프로젝트, 마지막에 자격증·활동·기술 */
export function finalParts(o: FinalInput): FinalPart[] {
  const { before, years } = headText(o.target, o.totalYears), head = `${before}${years}`;
  const parts = introLines(o.facts ?? {}), show = (key: IntroPart): FinalPart[] => (o.hide?.includes(key) || !parts[key].length ? [] : [{ key, lines: parts[key] }]);
  return [
    { key: "head", lines: [{ tag: "h1", text: `${o.name} · 경력기술서` }, ...(head ? [{ tag: "p" as const, text: head }] : [])] },
    ...INTRO_PARTS.filter((x) => !TAIL_PARTS.includes(x.key)).flatMap((x) => show(x.key)),
    { key: "projects", lines: [{ tag: "h2", text: "Project Experience" }] },
    ...o.projects.map((p): FinalPart => ({ key: `project:${p.id}`, lines: sheetLines(sheetText(p, o.items[p.id])) })),
    ...TAIL_PARTS.flatMap(show),
  ];
}
export const finalBlocks = (o: FinalInput): Plain[] => finalParts(o).flatMap((part) => part.lines);
/** 붙여 넣기 좋은 글 */
export const plainText = (blocks: Plain[]) => blocks.map((b, i) => `${b.tag === "h3" || (b.tag === "h2" && i) ? "\n" : ""}${b.tag === "li" ? "- " : ""}${b.text}`).join("\n");
