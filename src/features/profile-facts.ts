/**
 * 등록한 자료 → 내 프로필 '나에 대한 정보' 자동 채우기.
 * 근거는 세 가지뿐이다: 자료 본문(텍스트를 뽑은 파일)과 자료에서 만든 프로젝트(기간·소속·도구), 자격증 파일 이름.
 * 학력·다닌 회사·교육 과정·활동·분야별 기술은 여러 자료를 한꺼번에 보고 정리한 이력(features/career-history.ts)에서만 온다. 자료마다 따로 찾으면 겹치고 섞인다.
 * 찾은 값마다 출처(자료 이름 또는 '프로젝트 n개')를 함께 돌려준다. 못 찾은 칸은 비워 둔다 (지어내지 않는다).
 */
import type { CareerDocument, CareerProfile, Project } from "@/types";
import type { HistoryAi } from "@/features/site-ai/client";
import { certName, historyLines, parseCert, recentFirst, sameRow } from "@/features/career-rows";
import { isAward, realTool } from "@/features/skill-noise";
import { canonical, certLabel, CERTIFICATES, SKILLS } from "@/mocks/catalog";

export type FactKey = "segment" | "totalYears" | "currentCompany" | "currentRole" | "skills" | "certificates" | "languages" | "awards" | "education" | "learned" | "strengths" | "work" | "activities" | "skillGroups" | "resumeBirth" | "gender";
export const FACT_LABEL: Record<FactKey, string> = {
  segment: "신입 / 경력", totalYears: "총 경력", currentCompany: "현재 회사", currentRole: "현재 직무",
  skills: "보유 기술", certificates: "자격증", languages: "어학", awards: "수상", education: "학력", learned: "교육 과정", strengths: "강점", work: "다닌 회사", activities: "활동", skillGroups: "분야별 기술", resumeBirth: "생년월일", gender: "성별",
};
export const TAG_FACTS = ["education", "learned", "strengths", "work", "skills", "certificates", "languages", "activities", "awards", "skillGroups"] as const;
export type TagFact = (typeof TAG_FACTS)[number];
/** 자료를 하나씩 읽을 때 AI가 찾는 칸 */
const READ_TAGS = ["strengths", "skills", "certificates", "languages", "awards"] as const;
/** 내 프로필에서 채우는 칸과, 경력기술서에서 채우는 칸 */
export const PROFILE_FACTS: FactKey[] = ["segment", "totalYears", "currentCompany", "currentRole", "skills", "certificates", "languages", "awards"];
export const RESUME_FACTS: FactKey[] = ["resumeBirth", "gender", "education", "learned", "strengths", "work", "certificates", "languages", "activities", "awards", "skillGroups"];

/** 경력기술서를 열면 비어 있을 때 저절로 채우는 칸. 어학과 수상은 자격증·활동을 찾을 때 함께 찾아서 뺀다 */
const FILL_FACTS: FactKey[] = RESUME_FACTS.filter((k) => k !== "languages" && k !== "awards");
/** 강점은 자료마다 적혀 있어 많다. 저절로 채울 때는 이만큼만 */
const FILL_STRENGTHS = 5;

/** note: 넣기 전에 볼 말. ask면 처음에는 고르지 않는다 */
export interface Found<T> { value: T; sources: string[]; note?: string; ask?: boolean }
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
  education: Found<string>[];
  learned: Found<string>[];
  strengths: Found<string>[];
  work: Found<string>[];
  activities: Found<string>[];
  skillGroups: Found<string>[];
  resumeBirth?: Found<string>;
  gender?: Found<string>;
  /** 읽은 자료 수 (본문이 있는 자료 + 프로젝트) */
  scanned: { docs: number; withText: number; projects: number };
}

const NOT_WORK = /개인|사이드|학생회|대학|학교|과정|KAIST|동아리|스터디|부트캠프|교육/;
const SKILL_WORDS = ["SQL", "Python", "R", "Excel", "Tableau", "Power BI", "GA4", "Google Analytics", "Figma", "Notion", "Amplitude", "BigQuery", "Looker", "Jira", "PowerPoint", "Photoshop", "Google Ads", "Meta 광고", "LangGraph", "OpenAI API", "Streamlit", "Salesforce", "HubSpot", "Braze", "Mixpanel", "SPSS"];
const CERT_RE = /(ADsP|ADP|SQLD|SQLP|GAIQ|정보처리기사|빅데이터분석기사|컴퓨터활용능력\s?\d급|사회조사분석사\s?\d급|구글 애널리틱스[^\n,·]{0,12}|Google Ads[^\n,·]{0,12}인증|PMP)/g;
const LANG_RE = /(OPIc\s?(?:AL|IH|IM\d?|IL|NH)|TOEIC\s?Speaking\s?(?:AL|IH|IM\d?|Lv\.?\s?\d|\d{3})|TOEIC\s?\d{3}|TOEFL\s?\d{2,3}|IELTS\s?\d(?:\.\d)?|JLPT\s?N\d|HSK\s?\d급?)/gi;
/** 생년월일과 성별은 이 브라우저 안에서만 찾는다. AI에게 보내는 글에서는 가린다 */
const BIRTH_RE = /(?:DOB|Date of Birth|생년월일)\s*[:：]?\s*((?:19|20)\d{2})\s?[.\-/년]\s?(\d{1,2})\s?[.\-/월]\s?(\d{1,2})/i;
const GENDER_RE = /(?:Gender|성별)\s*[:：]\s*(Female|Male|여|남)/i;
/** 칸마다 받는 글자 수 */
const LONGEST: Partial<Record<TagFact, number>> = { strengths: 400, certificates: 80 };

/** 비교용: 괄호·공백을 빼고 소문자로 */
export const norm = (s: string) => s.replace(/\(.*?\)/g, "").replace(/\s+/g, "").toLowerCase();
/** 'SQL(BigQuery)'와 'SQL', 'Python 기초'와 'Python'처럼 앞부분이 같으면 같은 것으로 본다 */
export const sameTag = (a: string, b: string) => { const x = norm(a), y = norm(b); return !!x && !!y && (x.startsWith(y) || y.startsWith(x)); };

/** 같은 정보인지. 강점은 '이름: 설명'에서 이름이 같으면 같은 것으로 본다 */
export const sameFact = (key: TagFact, a: string, b: string) => {
  if (key === "education" || key === "work" || key === "learned" || key === "activities") return sameRow(key, a, b);
  // 'ADsP'와 '데이터 ADsP – 기관 (날짜)'는 같은 자격증이다. 딴 때가 다르면 다시 딴 것으로 본다
  if (key === "certificates") { const x = norm(certName(a)), y = norm(certName(b)); return !!x && !!y && (sameRow(key, a, b) || (x.includes(y) || y.includes(x)) && !(parseCert(a).date && parseCert(b).date)); }
  const name = (s: string) => (key === "strengths" || key === "skillGroups" ? s.split(/[:：]/)[0] : s);
  return sameTag(name(a), name(b));
};

const ym = (s: string) => { const m = s.match(/^(\d{4})-(\d{2})/); return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null; };

/** 회사마다 적은 재직 기간을 더한 햇수. 겹치는 달은 한 번만 센다 */
export function workYears(lines: string[], now = new Date()): number {
  const spans = lines.flatMap((l) => {
    const m = l.match(/((?:19|20)\d{2})[.\-/](\d{1,2})(?:[.\-/]\d{1,2})?\s*[~–—-]\s*(?:((?:19|20)\d{2})[.\-/](\d{1,2})|현재|재직)/);
    return m ? [[Number(m[1]) * 12 + Number(m[2]), m[3] ? Number(m[3]) * 12 + Number(m[4]) : now.getFullYear() * 12 + now.getMonth() + 1]] : [];
  }).sort((a, b) => a[0] - b[0]);
  let months = 0, last = 0;
  for (const [from, to] of spans) { months += Math.max(0, to - Math.max(from, last + 1) + 1); last = Math.max(last, to); }
  return Math.round((months / 12) * 100) / 100;
}

function addTag(list: Found<string>[], value: string, source: string, key: TagFact = "skills") {
  const v = value.trim();
  if (!v || v.length > (LONGEST[key] ?? 40)) return;
  const hit = list.find((f) => sameFact(key, f.value, v));
  if (hit) { if (!hit.sources.includes(source)) hit.sources.push(source); return; }
  list.push({ value: v, sources: [source] });
}

export function findProfileFacts(docs: CareerDocument[], projects: Project[], now = new Date(), history?: HistoryAi): ProfileFinds {
  // 자격증은 여러 자료를 견줘 기관과 날짜까지 찾은 것을 먼저 쓴다
  const out: ProfileFinds = { skills: [], languages: [], awards: [], strengths: [], ...(history ? historyLines(history) : { education: [], learned: [], work: [], certificates: [], activities: [], skillGroups: [] }), scanned: { docs: docs.length, withText: 0, projects: 0 } };
  const usable = projects.filter((p) => !p.archived);
  out.scanned.projects = usable.length;

  // 1. 자료 본문
  for (const doc of docs) {
    const t = doc.extractedText, from = doc.title ?? doc.name; // 링크는 긴 주소 대신 읽어 온 제목을 출처로 보여 준다
    if (doc.kind === "자격증") addTag(out.certificates, doc.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_\s-]*(합격증|자격증|증명서|사본)$/, "").replace(/_/g, " "), from, "certificates");
    if (!t) continue;
    out.scanned.withText += 1;
    const birth = doc.url && !doc.kindByMe && /github\.com/.test(doc.url) ? null : t.match(BIRTH_RE);
    if (birth && !out.resumeBirth) {
      out.resumeBirth = { value: `${birth[1]}-${birth[2].padStart(2, "0")}-${birth[3].padStart(2, "0")}`, sources: [from] };
      const gender = t.match(GENDER_RE);
      if (gender) out.gender = { value: /^(f|여)/i.test(gender[1]) ? "여성" : "남성", sources: [from] };
    }
    // AI가 읽은 자료는 AI의 답만 쓴다. 낱말만 보고 찾는 아래 규칙은 '대상: 담당자'를 수상으로, 'MVP 개발'을 MVP로 잘못 찾는다
    const ai = doc.aiFacts;
    if (ai) {
      if (ai.totalYears && !out.totalYears) out.totalYears = { value: ai.totalYears, sources: [from] };
      if (ai.currentCompany && !out.currentCompany) out.currentCompany = { value: ai.currentCompany, sources: [from] };
      if (ai.currentRole && !out.currentRole) out.currentRole = { value: ai.currentRole, sources: [from] };
      for (const key of READ_TAGS) for (const value of ai[key] ?? []) if (key !== "skills" || realTool(value)) addTag(out[key], value, from, key);
      continue;
    }
    const years = t.match(/(?:총\s*)?경력\s*[:：]?\s*(\d+(?:\.\d)?)\s*년/) ?? t.match(/(\d+(?:\.\d)?)\s*년\s*차/);
    if (years && !out.totalYears) out.totalYears = { value: Number(years[1]), sources: [from] };
    const company = t.match(/(?:현\s*직장|현재\s*회사|재직\s*중|소속)\s*[:：]\s*([^\n,|]{2,30})/);
    if (company && !out.currentCompany) out.currentCompany = { value: company[1].trim(), sources: [from] };
    const role = t.match(/(?:현재\s*직무|직무|직책|포지션)\s*[:：]\s*([^\n,|]{2,30})/);
    if (role && !out.currentRole) out.currentRole = { value: role[1].trim(), sources: [from] };
    for (const m of t.matchAll(CERT_RE)) addTag(out.certificates, m[1], from, "certificates");
    for (const m of t.matchAll(LANG_RE)) addTag(out.languages, m[1].replace(/\s+/g, " "), from);
    for (const w of SKILL_WORDS) if (new RegExp(`(^|[^A-Za-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z]|$)`).test(t)) addTag(out.skills, w, from);
    for (const line of t.split(/\n+/)) { const l = line.replace(/^[\s•\-*·]+/, "").trim(); if (isAward(l) && l.length <= 40) addTag(out.awards, l, from); }
  }

  // 2. 프로젝트 (자료에서 만든 것) — 도구, 회사 경력 기간, 최근 소속
  const pSrc = (n: number) => `프로젝트 ${n}개`;
  const toolCount = new Map<string, number>();
  for (const p of usable) for (const tool of p.tools) if (realTool(tool)) toolCount.set(tool, (toolCount.get(tool) ?? 0) + 1);
  for (const [tool, n] of [...toolCount.entries()].sort((a, b) => b[1] - a[1])) addTag(out.skills, tool, pSrc(n));

  // 다닌 회사를 적어 둔 자료가 있으면 그 기간으로 총 경력을 센다. 프로젝트 기간보다 정확하다
  const jobs = out.work.filter((x) => !x.ask), years = workYears(jobs.map((x) => x.value), now), present = jobs.find((x) => /현재|재직/.test(x.value));
  if (!out.totalYears && years > 0) out.totalYears = { value: years, sources: [...new Set(jobs.flatMap((x) => x.sources))], note: "회사 재직 기간으로 계산한 경력" };
  if (!out.currentCompany && present) out.currentCompany = { value: present.value.split(/\s*[(|]/)[0], sources: present.sources };
  const work = out.work.length ? [] : usable.filter((p) => p.org && !NOT_WORK.test(p.org) && ym(p.period.start) !== null);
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
    for (const c of cur) { const hit = list.find((x) => sameFact(key, x.value, c)); if (hit) confirmed[c] = hit.sources; }
    const extra = list.filter((x) => !cur.some((c) => sameFact(key, c, x.value)));
    return { key, state: !list.length ? "none" : !cur.length ? "found" : extra.length ? "differs" : "same", extra, confirmed };
  };
  return [single("resumeBirth"), single("gender"), single("segment"), single("totalYears"), single("currentCompany"), single("currentRole"), ...TAG_FACTS.map(tags)];
}

/** 목록에 있는 이름이면 정식 이름으로 (기술 'pandas' → 'Python (pandas)', 자격증 'ADsP' → 'ADsP(데이터분석 준전문가)'). 기관이나 딴 날이 적힌 자격증은 그대로 둔다 */
export const tidyFact = (k: TagFact, v: string) => (k === "skills" ? canonical(SKILLS, v) : k === "certificates" && certName(v) === v ? canonical(CERTIFICATES, v, certLabel) : null) ?? v;

/**
 * 비어 있는 칸을 자료에서 찾은 것으로 채운다. 확실하지 않은 것(ask)은 넣지 않는다.
 * done은 한 번이라도 차 있던 칸이다. 사용자가 일부러 지운 칸을 다시 채우지 않는다. 아무것도 찾지 못한 칸은 다음 자료를 기다린다
 */
export function fillEmpty(p: Pick<CareerProfile, FactKey>, finds: ProfileFinds, done: readonly FactKey[]): { patch: Partial<Pick<CareerProfile, FactKey>>; done: FactKey[] } {
  const patch: Record<string, unknown> = {}, seen = [...done];
  for (const c of checkFacts(p, finds)) {
    if (!FILL_FACTS.includes(c.key) || done.includes(c.key)) continue;
    const tag = (TAG_FACTS as readonly string[]).includes(c.key) ? (c.key as TagFact) : null, now = p[c.key];
    if (tag ? (now as string[] | undefined)?.length : now) { seen.push(c.key); continue; }
    const found = tag ? [...new Set((c.extra ?? []).filter((x) => !x.ask).map((x) => tidyFact(tag, x.value)))] : c.found?.value;
    if (Array.isArray(found) ? !found.length : !found) continue;
    patch[c.key] = !Array.isArray(found) ? found : tag === "strengths" ? found.slice(0, FILL_STRENGTHS) : tag === "education" || tag === "work" || tag === "learned" ? recentFirst(tag, found) : found;
    seen.push(c.key);
  }
  return { patch: patch as Partial<Pick<CareerProfile, FactKey>>, done: seen };
}
/** '학력 2개, 회사 3개, 강점 5개' */
export const factsText = (patch: Partial<Pick<CareerProfile, FactKey>>) =>
  RESUME_FACTS.flatMap((k) => { const v = patch[k]; return Array.isArray(v) ? (v.length ? [`${FACT_LABEL[k]} ${v.length}${k === "skillGroups" ? "묶음" : "개"}`] : []) : v ? [FACT_LABEL[k]] : []; }).join(", ");
