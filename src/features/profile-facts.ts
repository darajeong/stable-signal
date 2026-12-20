/**
 * 등록한 자료 → 내 프로필 '나에 대한 정보' 자동 채우기.
 * 근거는 두 가지뿐이다: 자료 본문(텍스트를 뽑은 파일)과 자료에서 만든 프로젝트(기간·소속·도구), 자격증 파일 이름.
 * 찾은 값마다 출처(자료 이름 또는 '프로젝트 n개')를 함께 돌려준다. 못 찾은 칸은 비워 둔다 (지어내지 않는다).
 */
import type { CareerDocument, CareerProfile, Project } from "@/types";

export type FactKey = "segment" | "totalYears" | "currentCompany" | "currentRole" | "skills" | "certificates" | "languages" | "awards";
export const FACT_LABEL: Record<FactKey, string> = {
  segment: "신입 / 경력", totalYears: "총 경력", currentCompany: "현재 회사", currentRole: "현재 직무",
  skills: "보유 기술", certificates: "자격증", languages: "어학", awards: "수상·교육",
};
export const TAG_FACTS = ["skills", "certificates", "languages", "awards"] as const;
export type TagFact = (typeof TAG_FACTS)[number];

export interface Found<T> { value: T; sources: string[]; note?: string }
export interface ProfileFinds {
  segment?: Found<"신입" | "경력">;
  /** 프로젝트 기간으로 계산하면 '최소' 경력이다 (note에 표시) */
  totalYears?: Found<number>;
  currentCompany?: Found<string>;
  currentRole?: Found<string>;
  skills: Found<string>[];
  certificates: Found<string>[];
  languages: Found<string>[];
  awards: Found<string>[];
  /** 읽은 자료 수 (본문이 있는 자료 + 프로젝트) */
  scanned: { docs: number; withText: number; projects: number };
}

const NOT_WORK = /개인|사이드|학생회|대학|학교|과정|KAIST|동아리|스터디|부트캠프|교육/;
const SKILL_WORDS = ["SQL", "Python", "R", "Excel", "Tableau", "Power BI", "GA4", "Google Analytics", "Figma", "Notion", "Amplitude", "BigQuery", "Looker", "Jira", "PowerPoint", "Photoshop", "Google Ads", "Meta 광고", "LangGraph", "OpenAI API", "Streamlit", "Salesforce", "HubSpot", "Braze", "Mixpanel", "SPSS"];
const CERT_RE = /(ADsP|ADP|SQLD|SQLP|GAIQ|정보처리기사|빅데이터분석기사|컴퓨터활용능력\s?\d급|사회조사분석사\s?\d급|구글 애널리틱스[^\n,·]{0,12}|Google Ads[^\n,·]{0,12}인증|PMP)/g;
const LANG_RE = /(OPIc\s?(?:AL|IH|IM\d?|IL|NH)|TOEIC\s?Speaking\s?(?:AL|IH|IM\d?|Lv\.?\s?\d|\d{3})|TOEIC\s?\d{3}|TOEFL\s?\d{2,3}|IELTS\s?\d(?:\.\d)?|JLPT\s?N\d|HSK\s?\d급?)/gi;
const AWARD_LINE = /(수상|대상|최우수|우수상|장려상|MVP|수료)/;

/** 비교용: 괄호·공백을 빼고 소문자로 */
export const norm = (s: string) => s.replace(/\(.*?\)/g, "").replace(/\s+/g, "").toLowerCase();
/** 'SQL(BigQuery)'와 'SQL', 'Python 기초'와 'Python'처럼 앞부분이 같으면 같은 것으로 본다 */
export const sameTag = (a: string, b: string) => { const x = norm(a), y = norm(b); return !!x && !!y && (x.startsWith(y) || y.startsWith(x)); };

const ym = (s: string) => { const m = s.match(/^(\d{4})-(\d{2})/); return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null; };

function addTag(list: Found<string>[], value: string, source: string) {
  const v = value.trim();
  if (!v || v.length > 40) return;
  const hit = list.find((f) => sameTag(f.value, v));
  if (hit) { if (!hit.sources.includes(source)) hit.sources.push(source); return; }
  list.push({ value: v, sources: [source] });
}

export function findProfileFacts(docs: CareerDocument[], projects: Project[], now = new Date()): ProfileFinds {
  const out: ProfileFinds = { skills: [], certificates: [], languages: [], awards: [], scanned: { docs: docs.length, withText: 0, projects: 0 } };
  const usable = projects.filter((p) => !p.archived);
  out.scanned.projects = usable.length;

  // 1. 자료 본문
  for (const doc of docs) {
    const t = doc.extractedText;
    if (doc.kind === "자격증") addTag(out.certificates, doc.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_\s-]*(합격증|자격증|증명서|사본)$/, "").replace(/_/g, " "), doc.name);
    if (!t) continue;
    out.scanned.withText += 1;
    const years = t.match(/(?:총\s*)?경력\s*[:：]?\s*(\d+(?:\.\d)?)\s*년/) ?? t.match(/(\d+(?:\.\d)?)\s*년\s*차/);
    if (years && !out.totalYears) out.totalYears = { value: Number(years[1]), sources: [doc.name] };
    const company = t.match(/(?:현\s*직장|현재\s*회사|재직\s*중|소속)\s*[:：]\s*([^\n,|]{2,30})/);
    if (company && !out.currentCompany) out.currentCompany = { value: company[1].trim(), sources: [doc.name] };
    const role = t.match(/(?:현재\s*직무|직무|직책|포지션)\s*[:：]\s*([^\n,|]{2,30})/);
    if (role && !out.currentRole) out.currentRole = { value: role[1].trim(), sources: [doc.name] };
    for (const m of t.matchAll(CERT_RE)) addTag(out.certificates, m[1], doc.name);
    for (const m of t.matchAll(LANG_RE)) addTag(out.languages, m[1].replace(/\s+/g, " "), doc.name);
    for (const w of SKILL_WORDS) if (new RegExp(`(^|[^A-Za-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z]|$)`).test(t)) addTag(out.skills, w, doc.name);
    for (const line of t.split(/\n+/)) { const l = line.replace(/^[\s•\-*·]+/, "").trim(); if (AWARD_LINE.test(l) && l.length <= 40) addTag(out.awards, l, doc.name); }
  }

  // 2. 프로젝트 (자료에서 만든 것) — 도구, 회사 경력 기간, 최근 소속
  const pSrc = (n: number) => `프로젝트 ${n}개`;
  const toolCount = new Map<string, number>();
  for (const p of usable) for (const tool of p.tools) toolCount.set(tool, (toolCount.get(tool) ?? 0) + 1);
  for (const [tool, n] of [...toolCount.entries()].sort((a, b) => b[1] - a[1])) addTag(out.skills, tool, pSrc(n));

  const work = usable.filter((p) => p.org && !NOT_WORK.test(p.org) && ym(p.period.start) !== null);
  if (work.length) {
    const nowM = now.getFullYear() * 12 + now.getMonth();
    const endOf = (p: Project) => (/현재|진행/.test(p.period.end) ? nowM : Math.min(ym(p.period.end) ?? nowM, nowM));
    const start = Math.min(...work.map((p) => ym(p.period.start)!));
    const end = Math.max(...work.map(endOf));
    const years = Math.round(((end - start + 1) / 12) * 10) / 10;
    if (!out.totalYears && years > 0) out.totalYears = { value: years, sources: [pSrc(work.length)], note: "프로젝트 기간으로 계산한 최소 경력" };
    if (!out.currentCompany) {
      const latest = [...work].sort((a, b) => endOf(b) - endOf(a))[0];
      out.currentCompany = { value: latest.org, sources: [pSrc(work.filter((p) => p.org === latest.org).length)] };
    }
  }
  if (out.totalYears) out.segment = { value: out.totalYears.value >= 1 ? "경력" : "신입", sources: out.totalYears.sources };
  return out;
}

export type FactState = "same" | "found" | "differs" | "none";
export interface FactCheck {
  key: FactKey;
  state: FactState;
  /** 자료에서 찾은 값 (단일 칸) */
  found?: Found<string | number>;
  /** 태그 칸: 프로필에 아직 없는 새 값 */
  extra?: Found<string>[];
  /** 태그 칸: 프로필 값 중 자료로 확인된 것 → 출처 */
  confirmed?: Record<string, string[]>;
}

/** 지금 프로필과 자료에서 찾은 값을 칸마다 비교 */
export function checkFacts(p: Pick<CareerProfile, FactKey>, f: ProfileFinds): FactCheck[] {
  const single = (key: Exclude<FactKey, TagFact>): FactCheck => {
    const found = f[key] as Found<string | number> | undefined;
    if (!found) return { key, state: "none" };
    const cur = p[key];
    const empty = cur === "" || cur === undefined || cur === null || (key === "totalYears" && !cur);
    if (empty) return { key, state: "found", found };
    // 최소 경력: 지금 값이 그보다 크거나 같으면 맞는 것으로 본다
    if (key === "totalYears") {
      const c = Number(cur), v = Number(found.value);
      return { key, state: (found.note ? c + 0.05 >= v : Math.abs(c - v) < 0.05) ? "same" : "differs", found };
    }
    return { key, state: norm(String(cur)) === norm(String(found.value)) || sameTag(String(cur), String(found.value)) ? "same" : "differs", found };
  };
  const tags = (key: TagFact): FactCheck => {
    const cur = p[key] ?? [];
    const list = f[key];
    const confirmed: Record<string, string[]> = {};
    for (const c of cur) { const hit = list.find((x) => sameTag(x.value, c)); if (hit) confirmed[c] = hit.sources; }
    const extra = list.filter((x) => !cur.some((c) => sameTag(c, x.value)));
    return { key, state: !list.length ? "none" : !cur.length ? "found" : extra.length ? "differs" : "same", extra, confirmed };
  };
  return [single("segment"), single("totalYears"), single("currentCompany"), single("currentRole"), tags("skills"), tags("certificates"), tags("languages"), tags("awards")];
}

/**
 * 비어 있는 칸만 자료에서 찾은 값으로 채운다 (이미 적은 값은 건드리지 않는다).
 * 돌려주는 filled는 '확인해 주세요' 표시에 쓴다.
 */
export function autoFillProfile(p: CareerProfile, f: ProfileFinds): { next: CareerProfile; filled: FactKey[]; sources: Partial<Record<FactKey, string[]>> } {
  const next = { ...p };
  const filled: FactKey[] = [];
  const sources: Partial<Record<FactKey, string[]>> = {};
  for (const c of checkFacts(p, f)) {
    if (c.state !== "found") continue;
    if (c.found) {
      (next as Record<string, unknown>)[c.key] = c.found.value;
      sources[c.key] = c.found.sources;
    } else if (c.extra?.length) {
      (next as Record<string, unknown>)[c.key] = c.extra.map((x) => x.value);
      sources[c.key] = [...new Set(c.extra.flatMap((x) => x.sources))];
    } else continue;
    filled.push(c.key);
  }
  // 경력을 새로 채웠으면 신입/경력도 그에 맞춘다 (선택 칸이라 비어 있는 경우가 없다)
  if (filled.includes("totalYears") && f.segment && next.segment !== f.segment.value) {
    next.segment = f.segment.value;
    sources.segment = f.segment.sources;
    filled.push("segment");
  }
  return { next, filled, sources };
}

/** 자료가 바뀌었을 때(분석 완료) 내 프로필의 빈 칸을 채우는 변경분. 채울 게 없으면 null */
export function profileFillPatch(
  d: { profile: CareerProfile; documents: CareerDocument[]; projects: Project[]; profileSources?: Partial<Record<FactKey, { sources: string[]; at: string; confirmed: boolean }>> },
  now = new Date(),
) {
  const r = autoFillProfile(d.profile, findProfileFacts(d.documents, d.projects, now));
  if (!r.filled.length) return null;
  const at = now.toISOString();
  return {
    filled: r.filled,
    patch: { profile: r.next, profileSources: { ...(d.profileSources ?? {}), ...Object.fromEntries(r.filled.map((k) => [k, { sources: r.sources[k] ?? [], at, confirmed: false }])) } },
  };
}
