/**
 * 학력·다닌 회사·교육 과정·자격증·활동·기술 찾기 (backend/app/career_history.py).
 * 자료를 하나씩 읽을 때 찾으면 같은 학교가 자료 수만큼 나오고 고객사가 회사로 섞인다. 그래서 이력이 적힌 자료를 한꺼번에 보내 한 번씩만 정리한다.
 * 결과는 이 브라우저에 두고, 자료가 바뀌었을 때만 다시 찾는다.
 */
import type { CareerDocument, CareerProfile, DocKind } from "@/types";
import { hidePersonal, type HistoryAi } from "@/features/site-ai/client";
import { historyLines, recentFirst, sameRow, type RowKey } from "@/features/career-rows";
import { sameFact } from "@/features/profile-facts";
import { hashString } from "@/lib/utils";

export interface SavedHistory extends HistoryAi { /** 어떤 자료로 찾았는지 */ from: string; at: string; /** 자료마다 다른 값을 사용자가 보고 저장한 칸 */ checked?: RowKey[]; /** 비어 있던 자격증·활동·기술을 찾은 것으로 한 번 채웠는지 */ filled?: boolean }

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

type Tail = Pick<CareerProfile, "certificates" | "activities" | "skillGroups">;
/** 비어 있는 자격증·활동·기술을 자료에서 찾은 것으로 채운다. 이미 적은 칸은 건드리지 않는다. 채울 것이 없으면 null */
export function fillTail(profile: Tail, h: HistoryAi): Partial<Tail> | null {
  const lines = historyLines(h);
  const patch = Object.fromEntries((["certificates", "activities", "skillGroups"] as const).flatMap((key) => { const found = lines[key].filter((x) => !x.ask).map((x) => x.value); return profile[key]?.length || !found.length ? [] : [[key, found]]; }));
  return Object.keys(patch).length ? patch : null;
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
