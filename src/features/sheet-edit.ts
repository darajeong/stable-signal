/** 경력기술서 문서에서 바로 고친 글을 저장할 값으로 바꾼다. 알아볼 수 없으면 null을 주고, 화면은 고치기 전 글로 돌아간다 */
import { splitCourse, splitEntry } from "@/features/career-intro";
import { groupSkills, LIST, skillsLine, spanOf } from "@/features/career-rows";
import { sameFact } from "@/features/profile-facts";
import type { CareerProfile, Project } from "@/types";

const bare = (text: string) => text.replace(/[|｜]/g, " ").replace(/\s+/g, " ").trim();

/** 학력·교육 과정·회사 한 줄의 제목이나 설명을 바꾼다. 둘 다 지우면 그 줄을 뺀다 */
export function editEntry(key: "education" | "learned" | "work", lines: string[], at: number, part: "head" | "body", text: string): string[] {
  const now = { ...(key === "learned" ? splitCourse : splitEntry)(lines[at]), [part]: bare(text) };
  const head = now.head || now.body, body = now.head ? now.body : "";
  const line = !body ? head : key === "learned" ? `${head.replace(/[:：]\s*/g, " ")}: ${body}` : `${head} | ${body}`;
  return lines.flatMap((x, i) => (i !== at ? [x] : line ? [line] : []));
}

/** 'YYYY-MM-DD'. 지웠으면 빈 글 */
export function birthOf(text: string): string | null {
  if (!text.trim()) return "";
  const m = text.match(/((?:19|20)\d{2})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})/) ?? text.match(/((?:19|20)\d{2})(\d{2})(\d{2})/);
  return m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : null;
}
export function genderOf(text: string): CareerProfile["gender"] | null {
  const t = text.trim();
  return !t ? "" : /^(?:f|여)/i.test(t) ? "여성" : /^(?:m|남)/i.test(t) ? "남성" : null;
}
/** '6년 4개월', '6.5년', '6' → 햇수 */
export function yearsOf(text: string): number | null {
  if (!text.trim()) return 0;
  const year = text.match(/(\d+(?:\.\d+)?)\s*년/) ?? text.match(/^\s*(\d+(?:\.\d+)?)\s*$/), month = text.match(/(\d+)\s*개월/);
  const years = Number(year?.[1] ?? 0) + Number(month?.[1] ?? 0) / 12;
  return (year || month) && years <= 45 ? Math.round(years * 100) / 100 : null;
}
/** '2024.01 ~ 2024.06', '2024.01 ~ 현재'. 달을 하나만 적으면 그달에 한 일로 본다 */
export function periodOf(text: string): Project["period"] | null {
  const span = spanOf(text.replace(/\(\s*\d+\s*개월\s*\)|\(끝난 달[^)]*\)/g, ""));
  const month = (x: string) => !/^\d/.test(x) || (+x.slice(5) >= 1 && +x.slice(5) <= 12);
  if (!span || !month(span.start) || !month(span.end)) return null;
  const start = span.start || span.end;
  return /^\d/.test(span.end) && span.end < start ? null : { start, end: span.end };
}
export const listOf = (text: string) => [...new Set(text.split(LIST).map((x) => x.trim()).filter(Boolean))];

/** 기술 묶음 하나의 이름이나 안에 든 기술을 바꾼다. 비우면 그 묶음을 뺀다 */
export const editSkills = (groups: string[], at: number, name: string, items: string[]) => groups.flatMap((x, i) => (i === at ? skillsLine({ name, items }) || [] : [x]));

/* ── 적어 둔 글 붙여 넣기 ── */
type Tail = Pick<CareerProfile, "certificates" | "languages" | "activities" | "awards" | "skillGroups">;
const TAIL_UNIT: Record<keyof Tail, (n: number) => string> = { certificates: (n) => `자격증 ${n}개`, languages: (n) => `어학 ${n}개`, activities: (n) => `활동 ${n}개`, awards: (n) => `수상 ${n}개`, skillGroups: (n) => `기술 ${n}묶음` };
/** '자격증 7개, 활동 5개, 기술 4묶음' */
export const tailText = (x: Partial<Tail>) => (Object.keys(TAIL_UNIT) as (keyof Tail)[]).filter((k) => x[k]?.length).map((k) => TAIL_UNIT[k](x[k]!.length)).join(", ");
const HEADS: [keyof Tail | "", RegExp][] = [
  ["certificates", /^(?:certificat\w*|licen[sc]es?|자격증?(?: ?사항)?|자격 ?및 ?면허)$/i],
  ["languages", /^(?:languages?|어학(?: ?(?:사항|능력|성적))?)$/i],
  ["activities", /^(?:(?:extracurricular )?activit(?:y|ies)|volunteer\w*|(?:대외|주요)? ?활동(?: ?사항)?|봉사(?: ?활동)?)$/i],
  ["awards", /^(?:awards?|honou?rs?|수상(?: ?(?:내역|경력|이력))?)$/i],
  ["skillGroups", /^(?:(?:technical )?skills?|(?:보유|활용)? ?기술|스킬)$/i],
  ["", /^(?:education|(?:professional |work |project )?(?:experiences?|development)|strengths?|personal information|학력|경력|강점|프로젝트|교육 ?과정)$/i],
];
const BULLET = /^\s*(?:[-•·*‣◦▪●]|\d+[.)])\s+/;
/** 이력서 끝부분을 통째로 붙여 넣은 글에서 자격증·어학·활동·수상·기술을 나눈다. 제목 줄이 있어야 알아본다 */
export function readTail(text: string): Partial<Tail> {
  const rows: Record<string, string[]> = {};
  let key: string = "";
  for (const raw of text.replace(/\u00a0/g, " ").split(/\r?\n/)) {
    const title = raw.replace(/^[\s#>*\-•[【<]+|[\s:：*\]】>]+$/g, ""), head = HEADS.find(([, re]) => re.test(title));
    if (head) { key = head[0]; continue; }
    if (key) (rows[key] ??= []).push(raw.trimEnd());
  }
  const plain = (list: string[] = []) => [...new Set(list.map((x) => bare(x.replace(BULLET, ""))).filter(Boolean))];
  const out: Partial<Tail> = {};
  for (const k of ["certificates", "languages", "activities", "awards"] as const) if (plain(rows[k]).length) out[k] = plain(rows[k]);
  const groups = skillRows(rows.skillGroups ?? []);
  if (groups.length) out.skillGroups = groups;
  return out;
}
/** 붙여 넣은 것을 앞에 두고, 전에 있던 것은 겹치지 않는 것만 뒤에 남긴다 */
export function mergeTail(now: Partial<Tail>, pasted: Partial<Tail>): Partial<Tail> {
  return Object.fromEntries((Object.keys(pasted) as (keyof Tail)[]).map((key) => [key, [...pasted[key]!, ...(now[key] ?? []).filter((x) => !pasted[key]!.some((y) => sameFact(key, x, y)))]]));
}
/** 글머리표가 있으면 없는 줄이 묶음 이름이다. 글머리표 없이 복사된 글은 빈 줄로 나뉜 한 줄짜리를 이름으로 본다 */
function skillRows(rows: string[]): string[] {
  const marked = rows.some((x) => BULLET.test(x)), groups: { name: string; items: string[] }[] = [];
  const title = (at: number) => (marked ? !BULLET.test(rows[at]) : !rows[at - 1]?.trim() && !rows[at + 1]?.trim() && rows.slice(at + 1).some((x) => x.trim()));
  rows.forEach((raw, at) => {
    const text = raw.replace(BULLET, "").trim(), line = text.match(/^([^:：]{1,40})[:：]\s*(.+)$/);
    if (!text) return;
    if (line) groups.push({ name: line[1].trim(), items: listOf(line[2]) });
    else if (title(at) && !text.includes(",")) groups.push({ name: text.replace(/[:：]$/, ""), items: [] });
    else if (groups.length) groups.at(-1)!.items.push(...listOf(text));
    else groups.push({ name: "", items: listOf(text) });
  });
  return groups.flatMap((g) => (g.name ? skillsLine(g) || [] : groupSkills(g.items)));
}
