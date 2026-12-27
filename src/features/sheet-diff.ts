/** AI가 다듬기 전후를 나란히 보일 때 쓰는 계산: 달라진 말 표시, 성과에 적힌 숫자 세기 */
import { linesOf, type SheetText } from "@/features/project-format";

const flat = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, "");
const UNIT: Record<string, number> = { 백: 1e2, 천: 1e3, 만: 1e4, 억: 1e8, 조: 1e12 };
/** 글에 적힌 숫자의 값. '9천 명'과 '9,000명'은 같은 숫자로 본다 */
const digits = (text: string) => [...text.matchAll(/(\d[\d,]*(?:\.\d+)?)(?:\s?([백천])(?=[만억조\s원건명개곳회]|$))?(?:\s?([만억조]))?/g)].map((m) => +(+m[1].replace(/,/g, "") * (UNIT[m[2]] ?? 1) * (UNIT[m[3]] ?? 1)).toPrecision(12));

/** 글을 '전에 있던 말'과 '새로 들어간 말'로 나눈다. 조사만 바뀐 말은 새 말로 보지 않는다 */
export function markNew(text: string, before: string): { text: string; fresh: boolean }[] {
  const had = flat(before), numbers = new Set(digits(before)), out: { text: string; fresh: boolean }[] = [];
  for (const piece of text.match(/\S+\s*/g) ?? []) {
    const word = flat(piece), mine = digits(piece);
    const stem = word.length >= 4 ? word.slice(0, -2) : word.length === 3 ? word.slice(0, 2) : word;
    const fresh = mine.length ? mine.some((n) => !numbers.has(n)) : word.length > 1 && !had.includes(stem);
    const last = out.at(-1);
    if (last && last.fresh === fresh) last.text += piece; else out.push({ text: piece, fresh });
  }
  return out;
}

/** 성과를 보여 주는 숫자. 2024년, 3월, 2024.05 같은 날짜와 'B2B', 'GA4' 같은 이름은 세지 않는다 */
export function figuresIn(text: string): string[] {
  const plain = text.replace(/(?:19|20)\d{2}\s?(?:년(?:\s?\d{1,2}월)?|[.\-/]\s?\d{1,2}(?!\d)(?:[.\-/]\s?\d{1,2})?)/g, " ").replace(/\d{1,2}월(?:\s?\d{1,2}일)?/g, " ");
  return (plain.match(/(?<![A-Za-z\d.])[+\-]?\d[\d,]*(?:\.\d+)?\s?(?:%p|%|배|[만천백억]*\s?[원건명개곳회위점시분초일주호달여]|[A-Za-z]{1,3}(?![A-Za-z]))?/g) ?? [])
    .map((x) => x.trim()).filter((x) => !/^(?:19|20)\d{2}$/.test(x));
}

/** 전 글의 성과에 있었는데 다듬은 글 어디에도 없는 숫자 */
export function lostFigures(before: SheetText, after: SheetText): string[] {
  const has = new Set(digits([after.name, after.outcome, ...after.roles.map((r) => r.text)].join("\n")));
  return [...new Set(figuresIn(before.outcome))].filter((x) => digits(x).some((n) => !has.has(n)));
}

/** 한눈에 볼 달라진 점. 예: 핵심성과 1개 → 3개 */
export function changesOf(before: SheetText, after: SheetText): string[] {
  const count = (name: string, a: number, b: number, unit = "개") => (a === b ? null : `${name} ${a}${unit} → ${b}${unit}`);
  return [
    count("핵심성과", linesOf(before.outcome).length, linesOf(after.outcome).length),
    count("성과 속 숫자", figuresIn(before.outcome).length, figuresIn(after.outcome).length),
    count("담당 역할", before.roles.length, after.roles.length),
    count("기술", before.tools.length + before.knowledge.length, after.tools.length + after.knowledge.length),
  ].filter((x): x is string => !!x);
}
