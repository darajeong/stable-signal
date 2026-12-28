/**
 * 학력·다닌 회사·교육 과정·자격증·활동·기술 찾기 (backend/app/career_history.py).
 * 자료를 하나씩 읽을 때 찾으면 같은 학교가 자료 수만큼 나오고 고객사가 회사로 섞인다. 그래서 이력이 적힌 자료를 한꺼번에 보내 한 번씩만 정리한다.
 * 결과는 이 브라우저에 두고, 자료가 바뀌었을 때만 다시 찾는다.
 */
import type { CareerDocument, CareerProfile, DocKind } from "@/types";
import { hidePersonal, type HistoryAi } from "@/features/site-ai/client";
import { historyLines, parseCompany, parseSchool, recentFirst, sameRow, type RowKey } from "@/features/career-rows";
import { sameFact, tidyFact } from "@/features/profile-facts";
import { hashString } from "@/lib/utils";

export interface SavedHistory extends HistoryAi { /** 어떤 자료로 찾았는지 */ from: string; at: string; /** 자료마다 다른 값을 사용자가 보고 저장한 칸 */ checked?: RowKey[]; /** 예전 표시: 자격증·활동·기술을 한 번 채웠는지. 지금은 filledFacts에 칸마다 적는다 */ filled?: boolean; /** 이름만 다른 같은 학교·회사를 하나로 모았는지 */ tidied?: boolean }

/** 이력이 적히는 자료. 앞에 있을수록 그 자료의 표현을 먼저 쓴다. 교육 자료·기획서·깃허브에는 이력이 없어서 보내지 않는다 */
const ORDER: DocKind[] = ["경력기술서", "이력서", "기타", "자기소개서", "포트폴리오", "자격증", "Notion 링크"];
const ONE = 80_000, ALL = 240_000;

export function historyDocs(docs: CareerDocument[]) {
  let left = ALL;
  return docs.filter((x) => x.inUse && ORDER.includes(x.kind) && !/github\.com/i.test(x.url ?? "") && (x.extractedText?.trim().length ?? 0) > 20)
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)).slice(0, 12)
    .flatMap((x) => { const text = hidePersonal(x.extractedText!).slice(0, Math.min(ONE, left)); left -= text.length; return text ? [{ id: x.id, title: (x.title ?? x.name).slice(0, 300), kind: x.kind, text }] : []; });
}
/** 찾는 것이 늘면 앞의 숫자를 올린다. 그러면 전에 찾아 둔 사람도 한 번 다시 찾는다 */
const FIND = "2.";
export const historyKey = (docs: ReturnType<typeof historyDocs>) => (docs.length ? FIND + hashString(JSON.stringify(docs)).toString(36) : "");
/** 자료는 그대로이고 찾는 방법만 바뀌었는지. 그러면 확인해 둔 칸을 다시 묻지 않는다 */
export const sameDocs = (a?: string, b?: string) => !!a && !!b && a.replace(/^\d+\./, "") === b.replace(/^\d+\./, "");

/** 프로필에 있는 줄 가운데 자료마다 값이 다르게 적힌 것과 그 설명 */
export function differing(key: RowKey, lines: string[], h?: HistoryAi): { line: string; note: string }[] {
  if (!h) return [];
  const rows = { education: h.schools, work: h.companies, learned: h.courses, certificates: h.certificates ?? [], activities: h.activities ?? [] }[key], found = historyLines(h)[key];
  return lines.flatMap((line) => { const i = found.findIndex((x) => sameRow(key, line, x.value)); return i >= 0 && rows[i].differs.length ? [{ line, note: found[i].note ?? "" }] : []; });
}

/** 프로필의 줄이 어느 자료에서 왔는지. 직접 적은 줄이면 빈 목록 */
export function sourcesOf(key: RowKey | "skillGroups", line: string, docs: Pick<CareerDocument, "aiFacts" | "title" | "name">[], h?: HistoryAi): string[] {
  const found = h && historyLines(h)[key].find((x) => sameFact(key, line, x.value))?.sources;
  if (found?.length || key === "activities" || key === "skillGroups") return [...new Set(found)];
  return [...new Set(docs.filter((x) => x.aiFacts?.[key]?.some((y) => sameFact(key, line, y))).map((x) => x.title ?? x.name))];
}

/** 찾기는 했지만 확실하지 않아서 저절로 넣지 않은 줄 수 */
export function unsure(part: string, h?: HistoryAi): number {
  const key = part === "skills" ? "skillGroups" : part;
  return h ? (historyLines(h) as Partial<Record<string, { ask?: boolean }[]>>)[key]?.filter((x) => x.ask).length ?? 0 : 0;
}

/* ── 자료가 바뀌면 프로필도 맞추기 (12/28 다라) ── */
export const NOTHING: HistoryAi = { schools: [], companies: [], courses: [], certificates: [], activities: [], skills: [] };
/** 이력이 적히는 자료가 하나라도 남아 있는지. 다른 기기에서 넣은 자료도 센다 */
export const hasHistoryDocs = (docs: CareerDocument[]) => docs.some((x) => ORDER.includes(x.kind) && !/github\.com/i.test(x.url ?? ""));

/** 기간과 전공(팀)이 똑같고 이름만 다른 두 줄. 자료에서 이름을 'OO대학교'로 가리거나 바꾸면 이렇게 된다. 기간이나 전공을 모르면 같다고 보지 않는다 */
function twins(key: Key, a: string, b: string): boolean {
  if (key !== "education" && key !== "work") return false;
  const [x, y] = [a, b].map((line) => { const r = key === "education" ? parseSchool(line) : parseCompany(line), what = "major" in r ? r.major : r.team; return r.start && r.end && what.trim() ? `${r.start}|${r.end}|${what.replace(/\s+/g, "").toLowerCase()}` : ""; });
  return !!x && x === y && !sameRow(key, a, b);
}
/** 이름만 다른 같은 학교·회사가 여러 자료에서 나왔으면 가장 나중에 넣은 자료에 적힌 이름만 남긴다. 어느 쪽이 나중인지 모르면 둘 다 둔다 */
export function dropTwins(h: HistoryAi, docs: Pick<CareerDocument, "extractedText" | "uploadedAt" | "inUse">[]): HistoryAi {
  const newest = (name: string) => docs.filter((x) => x.inUse && x.extractedText?.includes(name)).map((x) => x.uploadedAt).sort().at(-1) ?? "";
  const keep = <T extends { name: string }>(key: "education" | "work", rows: T[]): T[] => {
    const lines = historyLines(h)[key].map((x) => x.value);
    return rows.filter((row, i) => !rows.some((other, j) => i !== j && twins(key, lines[i], lines[j]) && newest(other.name) > newest(row.name)));
  };
  return { ...h, schools: keep("education", h.schools), companies: keep("work", h.companies) };
}

type Key = RowKey | "skillGroups";
type Facts = Pick<CareerProfile, Key>;
/**
 * 자료를 빼거나 고쳐서 이력을 다시 찾았을 때 프로필을 맞춘다. 바꿀 것이 없으면 null
 * - 전에 저절로 넣은 줄(prev에 있던 그대로인 줄)인데 이제 자료에 없으면 지우고, 표현이 바뀌었으면 새것으로 바꾼다
 * - 새로 생긴 줄은 넣는다. 전에도 있던 줄이 프로필에 없으면 일부러 지운 것이라 다시 넣지 않는다
 * - 직접 적거나 고친 줄은 그대로 둔다. 다만 이름만 다른 같은 학교가 나란히 있으면 자료에 없는 쪽을 지운다
 */
export function followHistory(profile: Facts, prev: HistoryAi, found: HistoryAi): Partial<Facts> | null {
  const before = historyLines(prev), after = historyLines(found), next: Partial<Facts> = {};
  for (const key of ["education", "work", "learned", "certificates", "activities", "skillGroups"] as const) {
    if ((key === "certificates" || key === "activities") && !(prev[key] && found[key]) || key === "skillGroups" && !(prev.skills && found.skills)) continue; // 아직 못 읽은 칸
    const tidy = (value: string) => tidyFact(key, value).trim(), now = profile[key] ?? [], old = before[key].map((x) => x.value);
    const auto = new Set(old.flatMap((x) => [x.trim(), tidy(x)])), rows = after[key].filter((x) => !x.ask).map((x) => tidy(x.value)), all = after[key].map((x) => x.value);
    const kept = now.flatMap((line) => {
      if (rows.includes(line.trim())) return [line];
      if (rows.some((r) => twins(key, line, r) && now.some((x) => sameFact(key, x, r)))) return [];
      if (!auto.has(line.trim())) return [line];
      const same = rows.find((r) => sameFact(key, line, r));
      return same ? [same] : all.some((r) => sameFact(key, line, r)) ? [line] : [];
    });
    const added = rows.filter((r) => !old.some((x) => sameFact(key, x, r)) && !kept.some((x) => sameFact(key, x, r) || twins(key, x, r)));
    const out = [...new Set([...kept, ...added])];
    if (out.length === now.length && out.every((x, i) => x === now[i])) continue;
    next[key] = key === "education" || key === "work" || key === "learned" ? recentFirst(key, out) : out;
  }
  return Object.keys(next).length ? next : null;
}

type Rows = Pick<CareerProfile, "education" | "work" | "learned">;
/**
 * 전에 자료마다 따로 찾아 넣은 줄을 새로 정리한 것으로 바꾼다. 직접 적거나 고친 줄은 그대로 둔다.
 * 바꿀 것이 없으면 null
 */
export function replaceOldImports(profile: Rows, docs: Pick<CareerDocument, "aiFacts">[], found: HistoryAi): Rows | null {
  const next: Rows = {}, lines = historyLines(found);
  for (const key of ["education", "work", "learned"] as const) {
    const now = profile[key] ?? [], old = new Set(docs.flatMap((x) => x.aiFacts?.[key] ?? []).map((x) => x.trim()));
    const mine = now.filter((x) => !old.has(x.trim()));
    // 학교나 회사를 하나도 못 찾았으면 있던 것을 지우지 않는다. 교육 과정은 수업 주제가 섞여 있던 칸이라 비워도 된다
    if (mine.length === now.length || (key !== "learned" && !lines[key].length)) continue;
    next[key] = recentFirst(key, [...mine, ...lines[key].filter((x) => !x.ask && !mine.some((m) => sameRow(key, m, x.value))).map((x) => x.value)]);
  }
  return Object.keys(next).length ? next : null;
}
