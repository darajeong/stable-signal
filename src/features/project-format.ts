/**
 * 프로젝트를 적는 형식 (12/27 다라가 정함. 꼭 지킨다)
 *   프로젝트명 / 1. 기간 / 2. 핵심성과(HOW + RESULT) / 3. 담당 역할 / 4. 기술(기술·도구, 업무 지식)
 * 담당 역할의 유형(문제 해결 등)은 내 경험 카드에서만 보여 주고, 문서에는 적지 않는다.
 * 핵심성과와 담당 역할은 한 줄로 줄이지 않고, 무엇을 어떻게 했는지 여러 줄로 자세히 적는다.
 * 내 경험의 프로젝트 카드, 경력기술서 작성, 내보내는 문서가 모두 이 파일을 쓴다.
 */
import type { Project, RoleLine } from "@/types";

export const ROLE_KINDS = ["문제 해결", "생산성 향상", "의사소통"];
export const ROLE_HINT: Record<string, string> = {
  "문제 해결": "어떤 문제를 찾아 어떻게 풀었는지",
  "생산성 향상": "시간·비용·업무 효율을 어떻게 나아지게 했는지",
  "의사소통": "누구와 어떻게 협업하고 의견을 맞췄는지",
};
/** 내 경험에 담아 두는 줄 수. 경력기술서에는 AI가 직무에 맞는 3~5개를 고른다 */
export const MAX_ROLES = 8;
export const MAX_OUTCOMES = 5;
/** 여러 줄로 적은 글을 줄마다 나눈다. 앞에 붙은 글머리표는 뺀다 */
export const linesOf = (text: string) => text.split("\n").map((l) => l.replace(/^\s*[-•·*]\s+/, "").trim()).filter(Boolean);

const ym = (value: string) => { const m = value.match(/^(\d{4})-(\d{2})/); return m ? { text: `${m[1]}.${m[2]}`, n: Number(m[1]) * 12 + Number(m[2]) - 1 } : null; };

/** 몇 개월인지(시작 달과 끝 달을 모두 센다). 알 수 없으면 0 */
export function monthsOf(period: Project["period"], now = new Date()): number {
  const from = ym(period.start);
  const to = ym(period.end) ?? (period.end === "현재" ? { n: now.getFullYear() * 12 + now.getMonth() } : null);
  return from && to && to.n >= from.n ? to.n - from.n + 1 : 0;
}

/** 2024.01 ~ 2024.06 (6개월). 기간이 없으면 빈 글 */
export function periodText(period: Project["period"], now = new Date()): string {
  const from = ym(period.start);
  if (!from) return "";
  const months = monthsOf(period, now);
  return `${from.text} ~ ${ym(period.end)?.text ?? (period.end === "현재" ? "현재" : "(끝난 달 입력 필요)")}${months ? ` (${months}개월)` : ""}`;
}

/** 내 경험 목록의 순서. 처음에는 이름순(가나다, 그다음 ABC)이다 (12/28 다라가 정함) */
export const PROJECT_SORTS = ["이름순", "기간순", "최신순", "성과 많은 순"] as const;
export type ProjectSort = (typeof PROJECT_SORTS)[number];
const names = new Intl.Collator("ko", { numeric: true, ignorePunctuation: true });
const byName = (a: Project, b: Project) => names.compare(a.name, b.name);
/** 끝난 달. 하는 중이면 가장 늦은 것으로, 끝난 달을 모르면 시작한 달로 본다. 둘 다 모르면 빈 글 */
const lastMonth = ({ start, end }: Project["period"]) => (end === "현재" ? "9999-12" : ym(end) ? end : ym(start) ? start : "");

/** 기간순: 하는 중, 최근에 끝난 것 순. 기간을 모르는 프로젝트는 맨 뒤에 모은다. 최신순: 최근에 넣거나 고친 순. 같으면 이름순 */
export function sortProjects(list: Project[], sort: ProjectSort): Project[] {
  const later = (a: string, b: string) => (a === b ? 0 : !a ? 1 : !b ? -1 : a < b ? 1 : -1);
  const order: Record<ProjectSort, (a: Project, b: Project) => number> = {
    "이름순": byName,
    "기간순": (a, b) => later(lastMonth(a.period), lastMonth(b.period)) || later(a.period.start, b.period.start),
    "최신순": (a, b) => later(a.updatedAt, b.updatedAt),
    "성과 많은 순": (a, b) => b.quantitative.length - a.quantitative.length,
  };
  return [...list].sort((a, b) => order[sort](a, b) || byName(a, b));
}

/** 본인이 한 일. 형식이 생기기 전에 만든 프로젝트는 적어 둔 역할 한 줄을 그대로 보여 준다 */
export const rolesOf = (p: Pick<Project, "roles" | "role">): { kind?: string; text: string }[] => p.roles?.length ? p.roles : p.role.trim() ? [{ text: p.role }] : [];

/** 핵심성과. 비어 있으면 숫자로 된 성과를 보여 준다 */
export const outcomeOf = (p: Pick<Project, "outcome" | "quantitative">) => p.outcome.trim() || p.quantitative.join(", ");

/** 자료에서 못 찾아 사람이 채워야 할 칸. 형식의 네 칸만 센다 */
export function missingFormat(p: Project): string[] {
  return [!(p.period.start && p.period.end) && "기간", !outcomeOf(p) && "핵심성과", !rolesOf(p).length && "담당 역할", !p.tools.length && !p.knowledge?.length && "기술"].filter((x): x is string => !!x);
}

export interface SheetText { name: string; period: string; outcome: string; roles: { kind?: string; text: string }[]; tools: string[]; knowledge: string[] }
export const sheetOf = (p: Project): SheetText => ({ name: p.name, period: periodText(p.period), outcome: outcomeOf(p), roles: rolesOf(p), tools: p.tools, knowledge: p.knowledge ?? [] });

/** 비어 있는 칸에 넣는 말 */
export const NONE = "(입력 필요)";
/** 문서에 넣을 줄. 번호와 순서를 꼭 지킨다. 비어 있는 칸은 '(입력 필요)'로 남겨 채워야 한다는 것을 보인다 */
export function sheetLines(s: SheetText): { tag: "h3" | "p" | "li"; text: string }[] {
  const li = (text: string) => ({ tag: "li" as const, text });
  const results = linesOf(s.outcome).map(li);
  const roles = s.roles.map((r) => li(r.text));
  const skills = [s.tools.length && li(`활용 기술·도구: ${s.tools.join(", ")}`), s.knowledge.length && li(`업무 지식·프로세스: ${s.knowledge.join(", ")}`)].filter((x) => !!x);
  return [
    { tag: "h3", text: s.name },
    { tag: "p", text: `1. 기간: ${s.period || NONE}` },
    { tag: "p", text: results.length ? "2. 핵심성과" : `2. 핵심성과: ${NONE}` }, ...results,
    { tag: "p", text: roles.length ? "3. 담당 역할" : `3. 담당 역할: ${NONE}` }, ...roles,
    { tag: "p", text: skills.length ? "4. 기술" : `4. 기술: ${NONE}` }, ...skills,
  ];
}

/** 문서의 소제목이 이 프로젝트의 것인지. 경력기술서에서 이름을 다듬었어도 알아본다 */
export const hasTitle = (p: Pick<Project, "name" | "titles">, text: string) => [p.name, ...(p.titles ?? [])].some((name) => !!name && text.startsWith(name));

export const cleanRoles = (roles: RoleLine[]) => roles.map((r) => ({ ...r, kind: r.kind.trim(), text: r.text.trim() })).filter((r) => r.text).slice(0, MAX_ROLES);
