/** 올린 자료에서 이 프로젝트가 나오는 부분을 찾는다. 자료를 읽을 때 빠뜨린 숫자를 경력기술서를 쓸 때 다시 찾아 쓰게 하려는 것이라, 숫자가 있는 부분만 고른다 */
import { splitText } from "@/features/ingest";
import { rolesOf } from "@/features/project-format";
import { figuresIn } from "@/features/sheet-diff";
import type { CareerDocument, Project } from "@/types";

const PIECE = 1200;
/** 조사가 붙어도 찾게 긴 낱말은 끝을 조금 자른다 */
const wordsOf = (text: string) => [...new Set((text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []).map((w) => (w.length >= 4 ? w.slice(0, -1) : w)))];

export function passagesOf(p: Project, docs: CareerDocument[], most = 5000): string {
  const name = wordsOf(`${p.name} ${p.originalName}`), rest = wordsOf([...rolesOf(p).map((r) => r.text), p.outcome, p.process, ...p.quantitative].join(" ")).filter((w) => !name.includes(w));
  const total = name.length * 3 + rest.length;
  if (!total) return "";
  // 깃허브의 숫자는 코드에서 온 것이 많아 성과로 쓰지 않는다
  const mine = docs.filter((x) => x.inUse && x.kind !== "GitHub 링크" && x.extractedText && (p.evidence.includes(x.id) || p.evidence.includes(x.name)));
  const pieces = mine.flatMap((x) => splitText(x.extractedText!, PIECE, 100)).filter((text) => figuresIn(text).length > 0).map((text) => {
    const low = text.toLowerCase(), hits = (words: string[]) => words.filter((w) => low.includes(w)).length;
    return { text, score: (hits(name) * 3 + hits(rest)) / total };
  }).filter((x) => x.score >= 0.35).sort((a, b) => b.score - a.score);
  let out = "";
  for (const { text, score } of pieces.slice(0, 4)) {
    if (score < pieces[0].score * 0.6 || out.length + text.length > most) break;
    out += `${out ? "\n\n" : ""}${text}`;
  }
  return out;
}
