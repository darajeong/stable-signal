/**
 * 학력·회사·교육 과정·자격증·활동·기술 한 줄 ↔ 칸.
 * 내 프로필에는 '가나대학교 (2012.03 ~ 2016.02) | 경영학과 학사 (3.8 / 4.5)'처럼 한 줄로 저장하고(문서에 그대로 들어간다),
 * 고칠 때만 학교·전공·입학·졸업·학점 칸으로 나눠 보여 준다. 예전에 다른 모양으로 적은 줄도 읽는다.
 */
import type { HistoryAi } from "@/features/site-ai/client";
import { realTool } from "@/features/skill-noise";
import { SKILLS } from "@/mocks/catalog";

/** 날짜는 'YYYY-MM', 다니는 중이면 '현재', 모르면 빈 글 */
export interface Span { start: string; end: string }
export interface School extends Span { name: string; major: string; gpa: string; scale: string }
export interface Company extends Span { name: string; team: string }
export interface Course extends Span { name: string; status: string; topics: string }
export const COURSE_STATUS = ["수료", "수강 중", "수료 예정"] as const;
/** date는 '2021.05.29'처럼 적힌 만큼만 */
export interface Cert { name: string; issuer: string; date: string }
export interface Activity extends Span { name: string }
export interface SkillGroup { name: string; items: string[] }
export type RowKey = "education" | "work" | "learned" | "certificates" | "activities";

const DATE = /((?:19|20)\d{2})\s*[.\-/년]\s*(\d{1,2})(?!\d)(?:\s*[.\-/월]\s*\d{1,2}(?!\d)\s*일?|\s*월)?/g;
const NOW = /현재|재직|재학|수강 중|present|current/i;
const month = (y: string, m: string) => `${y}-${m.padStart(2, "0")}`;

/** 글에 적힌 기간. 달이 하나뿐이면 물결표 앞은 시작, 그 밖에는 끝(졸업한 달, 수료한 달)으로 본다 */
export function spanOf(text: string): Span | null {
  const found = [...text.matchAll(DATE)], now = NOW.test(text) ? "현재" : "";
  if (!found.length) return null;
  const [a, b] = found.map((m) => month(m[1], m[2]));
  if (b) return { start: a, end: b };
  const opens = /^\s*(?:입학|입사)?\s*[~–—-]/.test(text.slice(found[0].index + found[0][0].length));
  return opens || now ? { start: a, end: now } : { start: "", end: a };
}
/** 날짜와 '입학', '~' 같은 말을 빼고 남는 것 */
const besidesSpan = (text: string) => text.replace(DATE, "").replace(/입학|졸업|입사|퇴사|현재|재직\s*중|재학\s*중|수강 중|수료 예정|수료|present|current|[~–—\-(),\s]/gi, "");
/** '이름 (기간)'에서 기간이 든 괄호를 떼어 낸다. '(US)'처럼 기간이 아닌 괄호는 이름에 남는다 */
function cutSpan(text: string): { rest: string; inside: string } {
  const m = text.match(/\s*\(([^()]*(?:19|20)\d{2}[^()]*)\)/);
  return m && spanOf(m[1]) ? { rest: (text.slice(0, m.index) + text.slice(m.index! + m[0].length)).trim(), inside: m[1] } : { rest: text.trim(), inside: "" };
}
const GPA = /\(?\s*(?:학점|평점|GPA)?\s*[:：]?\s*(\d(?:\.\d{1,3})?)\s*\/\s*(\d(?:\.\d{1,2})?)\s*\)?\s*$/i;
const pieces = (line: string) => line.split(/\s*[|｜]\s*/).filter(Boolean);

function entry(line: string): Span & { name: string; tail: string[] } {
  const [head = "", ...more] = pieces(line), cut = cutSpan(head);
  let span = cut.inside ? spanOf(cut.inside) : null;
  const tail = more.filter((x) => { if (span || !spanOf(x) || besidesSpan(x)) return true; span = spanOf(x); return false; });
  return { ...(span ?? { start: "", end: "" }), name: cut.rest, tail };
}
export function parseSchool(line: string): School {
  const { name, start, end, tail } = entry(line);
  let gpa = "", scale = "";
  const major = tail.map((x) => { const m = !gpa && x.match(GPA); if (!m) return x; [, gpa, scale] = m; return x.slice(0, m.index).trim(); }).filter(Boolean).join(", ");
  return { name, major, start, end, gpa, scale };
}
export function parseCompany(line: string): Company {
  const { name, start, end, tail } = entry(line);
  return { name, team: tail.join(" · "), start, end };
}
export function parseCourse(line: string): Course {
  const m = line.match(/^([^:：]+)[:：]\s+(.+)$/), { rest, inside } = cutSpan(m ? m[1] : line);
  const status = COURSE_STATUS.findLast((x) => inside.includes(x)) ?? "", span = spanOf(inside.replace(/수강 중/, "")) ?? { start: "", end: "" };
  return { name: rest, start: span.start, end: span.end, status, topics: m ? m[2].trim() : "" };
}

/** 끝에 적은 날짜. 괄호가 없으면 달까지 적은 것만 날짜로 본다('MOS Excel 2016'의 2016은 이름이다) */
const DAY = /\s*\(\s*((?:19|20)\d{2}[^()]*)\)\s*$|[\s,·|]+((?:19|20)\d{2}\s?[.\-/년]\s?\d{1,2}(?:\s?[.\-/월]\s?\d{1,2}\s?일?|\s?월)?)\s*(?:취득|발급)?\s*$/;
export const dayText = (text: string) => (text.match(/\d+/g) ?? []).slice(0, 3).map((x, i) => (i ? x.padStart(2, "0") : x)).join(".");
export function parseCert(line: string): Cert {
  const m = line.match(DAY), [name = "", ...issuer] = (m ? line.slice(0, m.index) : line).split(/\s+[–—-]\s+|\s*[|｜]\s*/);
  return { name: name.trim(), issuer: issuer.join(" – ").trim(), date: m ? dayText(m[1] ?? m[2]) : "" };
}
/** 자격증 이름만. 문장 안에서 부를 때 쓴다 */
export const certName = (line: string) => parseCert(line).name || line;
export function parseActivity(line: string): Activity {
  const { name, start, end, tail } = entry(line);
  return { name: [name, ...tail].join(" · "), start, end };
}
/** 쉼표로 이은 것을 나눈다. 'Python (pandas, NumPy)'의 괄호 안은 나누지 않는다 */
export const LIST = /\s*[,，]\s*(?![^()]*\))/;
export function parseSkills(line: string): SkillGroup {
  const at = line.search(/[:：]\s/), items = (at < 0 ? line : line.slice(at + 1)).split(LIST).map((x) => x.trim()).filter(Boolean);
  return { name: at < 0 ? "" : line.slice(0, at).trim(), items: [...new Set(items)] };
}

const dot = (value: string) => value.replace("-", ".");
const spanText = ({ start, end }: Span) => (start ? `${dot(start)} ~ ${dot(end)}`.trim() : dot(end));
const paren = (...parts: string[]) => { const text = parts.filter(Boolean).join(", "); return text ? ` (${text})` : ""; };
const clean = (text: string) => text.replace(/[|｜]/g, " ").replace(/\s+/g, " ").trim();
export function schoolLine(x: School): string {
  const gpa = x.gpa.trim() && `(${[x.gpa.trim(), x.scale.trim()].filter(Boolean).join(" / ")})`, tail = [clean(x.major), gpa].filter(Boolean).join(" ");
  return `${clean(x.name)}${paren(spanText(x))}${tail && ` | ${tail}`}`.trim();
}
export const companyLine = (x: Company) => `${clean(x.name)}${paren(spanText(x))}${clean(x.team) && ` | ${clean(x.team)}`}`.trim();
export const certLine = (x: Cert) => `${clean(x.name)}${clean(x.issuer) && ` – ${clean(x.issuer)}`}${paren(dayText(x.date))}`.trim();
export const activityLine = (x: Activity) => `${clean(x.name)}${paren(x.start ? `${dot(x.start)} – ${dot(x.end)}`.trim() : dot(x.end))}`.trim();
export const skillsLine = (x: SkillGroup) => (x.items.length ? [clean(x.name).replace(/[:：]\s*/g, " "), x.items.map(clean).join(", ")].filter(Boolean).join(": ") : "");
export const courseLine = (x: Course) => `${clean(x.name)}${paren(spanText(x), x.status)}${clean(x.topics) && `: ${clean(x.topics)}`}`.trim();

/* ── 기술 묶기 ── */
const GROUPS: [string, RegExp][] = [
  ["Microsoft", /^(?:ms\s|microsoft|word$|excel|ppt|power ?point|outlook|워드|엑셀|파워포인트)/i],
  ["Google Suite", /^(?:google (?:docs|sheets|slides|drive|workspace|suite)|구글 (?:문서|시트|스프레드시트|슬라이드|독스))/i],
  ["CRM Tool", /^(?:sales ?force|sales ?loft|zoom ?info|hub ?spot|braze|pipedrive|zoho|세일즈포스|허브스팟|브레이즈)/i],
];
const BY_KIND: Record<string, string> = { 데이터: "Data Analysis", 시각화: "Data Analysis", "분석 방법": "Data Analysis", 마케팅: "Marketing", "기획·디자인": "Design", 협업: "Collaboration", AI: "AI", 개발: "Development", "업무 자동화": "Automation" };
const ORDER = ["Data Analysis", "Microsoft", "Google Suite", "CRM Tool", "Marketing", "Design", "Collaboration", "AI", "Development", "Automation", "Tools"];
/** 늘어놓은 기술을 분야별로 묶은 줄. 목록에 없는 것은 Tools에 모은다 */
export function groupSkills(skills: string[]): string[] {
  const kind = (x: string) => {
    const word = x.replace(/\(.*?\)/g, "").trim().toLowerCase();
    const known = SKILLS.find((c) => [c.name, ...(c.aliases ?? [])].some((n) => n.toLowerCase() === word)) ?? SKILLS.find((c) => c.name.length > 2 && word.startsWith(`${c.name.toLowerCase()} `));
    return GROUPS.find(([, re]) => re.test(x.trim()))?.[0] ?? BY_KIND[known?.group ?? ""] ?? "Tools";
  };
  const real = [...new Set(skills.map((x) => x.trim()).filter((x) => x && realTool(x)))];
  return ORDER.flatMap((name) => skillsLine({ name, items: real.filter((x) => kind(x) === name) }) || []);
}

const flat = (text: string) => text.replace(/\(.*?\)/g, "").replace(/[\s·,.\-_/]+/g, "").toLowerCase();
const months = (value: string) => (/^\d/.test(value) ? Number(value.slice(0, 4)) * 12 + Number(value.slice(5)) : null);
const PARSE: Record<RowKey, (line: string) => Span & { name: string }> = {
  education: parseSchool, work: parseCompany, learned: parseCourse, activities: parseActivity,
  certificates: (line) => { const { name, date } = parseCert(line); return { name, start: date.length > 4 ? date.slice(0, 7).replace(".", "-") : "", end: "" }; }, // 다시 딴 자격증은 딴 달로 가른다
};
/** 같은 학교(회사, 과정)를 적은 두 줄인지. 이름이 같아도 시작한 달이 반년 넘게 다르면 다른 학위나 다른 재직이다 */
export function sameRow(key: RowKey, a: string, b: string): boolean {
  const x = PARSE[key](a), y = PARSE[key](b);
  const from = months(x.start), to = months(y.start), p = flat(x.name), q = flat(y.name);
  return !!p && !!q && (p.startsWith(q) || q.startsWith(p)) && !(from !== null && to !== null && Math.abs(from - to) > 6);
}
/** 최근 것부터. 다니는 중인 곳이 맨 위 */
export function recentFirst(key: RowKey, lines: string[]): string[] {
  const at = (line: string) => { const x = PARSE[key](line); return `${x.end === "현재" ? 1 : 0}${x.start || x.end || "0"}`; };
  return [...lines].sort((a, b) => at(b).localeCompare(at(a)));
}

const FIELD: Record<string, string> = { 시작: "시작한 달", 끝: "끝난 달", 취득일: "딴 날" };
/** 자료에서 찾은 것 한 줄. note는 사용자가 확인할 것, ask면 처음에는 고르지 않는다 */
export interface HistoryLine { value: string; sources: string[]; note?: string; ask?: boolean }
export function historyLines(h: HistoryAi): Record<RowKey | "skillGroups", HistoryLine[]> {
  const row = (x: Pick<HistoryAi["companies"][number], "sources" | "check" | "differs">, value: string): HistoryLine => ({
    value, sources: x.sources, ask: !!x.check,
    note: [x.check, ...x.differs.map((y) => `자료마다 ${FIELD[y.field] ?? y.field}이 달라요: ${y.values.join(" / ")}`)].filter(Boolean).join(" ") || undefined,
  });
  return {
    education: h.schools.map((x) => row(x, schoolLine({ ...x, name: x.name || x.level || "학교" }))),
    work: h.companies.map((x) => row(x, companyLine(x))),
    learned: h.courses.map((x) => row(x, courseLine({ ...x, topics: "" }))),
    certificates: (h.certificates ?? []).map((x) => row(x, certLine(x))),
    activities: (h.activities ?? []).map((x) => row(x, activityLine(x))),
    // 묶음 이름 없이 늘어놓은 기술은 여기서 묶는다
    skillGroups: (h.skills ?? []).flatMap((x) => (x.name ? [skillsLine(x)] : groupSkills(x.items)).map((value) => ({ value, sources: x.sources }))),
  };
}
