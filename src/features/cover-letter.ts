import type { Company, Project } from "@/types";
import { findHype } from "./resume";
import { applyHeadlineAt, paragraphHeadlines, splitParagraphs, joinParagraphs } from "./headlines";

export type Basis = "withSpace" | "withoutSpace";
/** 글자 수 (공백 포함 / 공백 제외) */
export const lengthOf = (text: string, basis: Basis = "withSpace") => (basis === "withSpace" ? text.length : text.replace(/\s/g, "").length);

export type Tone = "진정성 있는" | "논리적인" | "열정적인" | "간결한";

const OPENERS: Record<Tone, (v: string) => string> = {
  "진정성 있는": (v) => `제가 일하며 가장 소중히 여겨 온 것은 ${v}입니다.`,
  "논리적인": (v) => `${v}은(는) 문제를 정의하고 근거로 설득하는 과정에서 증명된다고 생각합니다.`,
  "열정적인": (v) => `${v}을(를) 증명할 수 있는 순간을 늘 기다려 왔습니다.`,
  "간결한": (v) => `저의 강점은 ${v}입니다.`,
};

/**
 * 자기소개서 초안. 등록된 프로젝트 사실만 쓴다.
 * 내용 덩어리(강점·대표 경험 / 문제와 내가 한 일 / 결과와 의미 / 회사 이해와 입사 후)로 쓰고,
 * 글자 수에 맞춘 뒤 너무 짧은 덩어리는 옆 문단에 붙인다. 그래서 문단 수는 글 길이와 내용에 따라 2~4개로 달라진다(대표 경험이 없으면 2개).
 */
export function draftCoverLetter(args: { company: Company; jobTitle: string; question: string; limit: number; emphasis: string; project?: Project; tone: Tone; basis?: Basis; headlines?: boolean; seed?: number }) {
  const basis = args.basis ?? "withSpace";
  const { company, jobTitle, emphasis, project: p, tone } = args;
  const theme = company.hiringThemes[0];
  const sentence = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}했습니다.`);
  const paragraphs = [
    [OPENERS[tone](emphasis || "끝까지 해내는 실행력"), p ? `${p.org}에서 진행한 '${p.name}' 프로젝트가 대표적입니다.` : "아직 연결된 프로젝트가 없어 구체 경험을 보완해야 합니다."],
    p ? [`당시 ${p.problem}는 문제가 있었습니다.`, `저는 ${p.role}을(를) 맡아 ${sentence(p.process)}`] : [],
    p ? [`그 결과 ${p.quantitative.join(", ") || p.outcome}라는 성과를 만들었습니다.`, p.qualitative[0] ? `무엇보다 ${p.qualitative[0]}는 점에서 의미가 컸습니다.` : ""] : [],
    [`${company.name}은(는) 지금 ${theme.change}에 집중하고 있고, ${jobTitle} 직무는 ${theme.need} 역량을 필요로 한다고 이해했습니다.`, `입사 후에는 이 경험을 바탕으로 ${theme.strategy.replace(/강조$/, "")}에 기여하겠습니다.`],
  ].map((ss) => ss.filter(Boolean).join(" ")).filter(Boolean);
  // 문체 → 중복 문장 빼기 → 글자 수에 맞추기 → 문단 나누기 → (원하면) 문단마다 소제목, 그래도 넘치면 다시 맞추기
  const toned = changeTone(paragraphs.join("\n\n"), tone);
  const clean = removeSentences(toned, reviewCoverLetter(toned, []).duplicates);
  const fitted = fitLength(clean, args.limit, basis);
  const body = regroup(paragraphsOf(fitted), Boolean(p));
  return args.headlines ? setParagraphHeadlines(body, true, { limit: args.limit, basis, seed: args.seed }) : body;
}

/** 소제목 기본 조건: 문단 내용으로 소재를 고르고, 진중하고 은유적인 문구 */
export const HEADLINE_DEFAULTS = { exclude: [] as string[], mood: "담백하고 단단한", lang: "ko" as const, useQuote: false, styles: ["진중함", "은유적"] as ("진중함" | "은유적")[] };

/**
 * 문단마다 소제목을 넣거나(on) 모두 뺀다(off). 넣을 때는 소제목이 없는 문단에만 추천 문구를 넣고,
 * 소제목 줄까지 세어 글자 수를 넘으면 본문 문장을 줄인다.
 */
export function setParagraphHeadlines(text: string, on: boolean, o: { limit: number; basis?: Basis; seed?: number }) {
  if (!on) return joinParagraphs(splitParagraphs(text).map((x) => ({ ...x, headline: "" })));
  const cands = paragraphHeadlines(text, { ...HEADLINE_DEFAULTS, seed: o.seed ?? 1 });
  let out = text;
  splitParagraphs(text).forEach((x, i) => { if (!x.headline && cands[i]?.[0]) out = applyHeadlineAt(out, i, cands[i][0].text); });
  return fitLength(out, o.limit, o.basis);
}

/**
 * 짧은 덩어리를 합쳐 문단을 정한다(앞에서부터 차례로).
 * - 지금 문단이 150자보다 짧거나, 다음 덩어리가 90자보다 짧으면(한 줄짜리 문단 방지) 이어 붙이고, 아니면 새 문단을 연다.
 * - 마지막 덩어리(회사 이해·입사 후)는 늘 따로 둔다. 그래서 최소 2문단.
 */
function regroup(ps: string[], hasExperience: boolean): string {
  if (!hasExperience || ps.length < 3) return ps.join("\n\n");
  const future = ps[ps.length - 1];
  const out: string[] = [];
  for (const unit of ps.slice(0, -1)) {
    const cur = out[out.length - 1];
    if (cur !== undefined && (cur.length < 150 || unit.length < 90)) out[out.length - 1] = `${cur} ${unit}`;
    else out.push(unit);
  }
  return [...out, future].join("\n\n");
}

const SENT_SPLIT = /(?<=[.!?다])\s+/;
/** 문단(빈 줄로 나눈 덩어리) 목록 */
export function paragraphsOf(text: string) {
  return text.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
}

/** 글자 수에 맞게 문장을 뺀다. 문단 나눔과 문단 맨 위 [소제목] 줄은 그대로 둔다 */
export function fitLength(text: string, limit: number, basis: Basis = "withSpace") {
  if (lengthOf(text, basis) <= limit) return text;
  const paras = paragraphsOf(text).map((para) => {
    const head = para.match(/^\[[^\]\n]{1,80}\]\n/)?.[0] ?? "";
    return { head, sents: para.slice(head.length).split(SENT_SPLIT).filter(Boolean) };
  });
  const render = (ps: typeof paras) => ps.filter((x) => x.sents.length).map((x) => x.head + x.sents.join(" ")).join("\n\n");
  // 빼는 순서: 가운데 문단(문장이 많은 문단의 마지막 문장) → 첫 문단 → 마지막 문단은 마무리 문장을 남기고 앞 문장부터.
  // 문단마다 한 문장은 남긴다. 그래도 넘으면 뒤 문단부터 통째로 뺀다.
  while (lengthOf(render(paras), basis) > limit) {
    const n = paras.length;
    const middle = paras.slice(1, -1).reduce<(typeof paras)[number] | undefined>((a, x) => (x.sents.length > 1 && (!a || x.sents.length >= a.sents.length) ? x : a), undefined);
    if (middle) { middle.sents.pop(); continue; }
    if (n > 1 && paras[0].sents.length > 1) { paras[0].sents.pop(); continue; }
    if (paras[n - 1].sents.length > 1) { paras[n - 1].sents.shift(); continue; }
    const last = [...paras].reverse().find((x) => x.sents.length);
    if (!last) break;
    last.sents.pop();
  }
  return render(paras) || text.slice(0, limit);
}

/** 중복 문장을 지우고, 문단 나눔은 남긴다 */
export function removeSentences(text: string, sentences: string[]) {
  let t = text;
  sentences.forEach((s) => (t = t.replace(s, "")));
  return paragraphsOf(t.replace(/[ \t]{2,}/g, " ").split("\n").map((l) => l.trim()).join("\n")).join("\n\n");
}

export function reviewCoverLetter(text: string, keywords: string[]) {
  const sents = text.split(SENT_SPLIT).filter(Boolean);
  const dup: string[] = [];
  sents.forEach((s, i) => sents.slice(i + 1).forEach((t) => { const a = s.replace(/\s/g, "").slice(0, 14); if (a.length > 8 && t.replace(/\s/g, "").includes(a)) dup.push(s); }));
  const leaps = sents.filter((s) => /(따라서|그러므로|결국|당연히)/.test(s) && !/(결과|때문|근거|수치|%)/.test(s));
  const hype = findHype(text);
  const hits = keywords.filter((k) => text.includes(k));
  return {
    duplicates: [...new Set(dup)],
    leaps,
    hype,
    relevance: { hits, missing: keywords.filter((k) => !hits.includes(k)), score: keywords.length ? Math.round((hits.length / keywords.length) * 100) : 0 },
  };
}

export function changeTone(text: string, tone: Tone) {
  if (tone === "간결한") return text.replace(/무엇보다 /g, "").replace(/\s*라는 성과를 만들었습니다/g, "의 성과를 냈습니다").replace(/늘 기다려 왔습니다/g, "준비했습니다");
  if (tone === "논리적인") return text.replace(/소중히 여겨 온 것은/g, "핵심 원칙은").replace(/의미가 컸습니다/g, "재현 가능한 방법을 남겼습니다");
  if (tone === "열정적인") return text.replace(/기여하겠습니다/g, "가장 먼저 움직이며 기여하겠습니다");
  return text;
}
