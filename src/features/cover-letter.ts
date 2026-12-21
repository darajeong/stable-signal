import type { Company, Project } from "@/types";
import { findHype } from "./resume";
import { applyHeadlineAt, paragraphHeadlines, splitParagraphs, joinParagraphs } from "./headlines";
import { QUESTION_KINDS, type QuestionKind } from "./cover-letter-questions";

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
    p ? [`당시에는 ${p.problem} 문제가 있었습니다.`, `저는 ${p.role}을(를) 맡아 ${sentence(p.process)}`] : [],
    p ? [`그 결과 ${p.quantitative.join(", ") || p.outcome}라는 성과를 만들었습니다.`, p.qualitative[0] ? `무엇보다 ${p.qualitative[0]}까지 이뤄 냈다는 점에서 의미가 컸습니다.` : ""] : [],
    [`${company.name}은(는) 지금 ${theme.change}에 집중하고 있고, ${jobTitle} 직무는 ${theme.need} 역량을 필요로 한다고 이해했습니다.`, `입사 후에는 이 경험을 바탕으로 ${theme.strategy.replace(/강조$/, "")}에 기여하겠습니다.`],
  ].map((ss) => ss.filter(Boolean).join(" ")).filter(Boolean);
  return finish(paragraphs, { limit: args.limit, basis, tone, headlines: args.headlines, seed: args.seed, hasExperience: Boolean(p) });
}

/** 문체 → 중복 문장 빼기 → 글자 수에 맞추기 → 문단 나누기 → (원하면) 문단마다 소제목, 그래도 넘치면 다시 맞추기 */
function finish(paragraphs: string[], o: { limit: number; basis: Basis; tone: Tone; headlines?: boolean; seed?: number; hasExperience: boolean }) {
  const toned = changeTone(paragraphs.join("\n\n"), o.tone);
  const clean = removeSentences(toned, reviewCoverLetter(toned, []).duplicates);
  const fitted = fitLength(clean, o.limit, o.basis);
  const body = regroup(paragraphsOf(fitted), o.hasExperience);
  return o.headlines ? setParagraphHeadlines(body, true, { limit: o.limit, basis: o.basis, seed: o.seed }) : body;
}

/* ── 문항 종류별 초안 ── */

/**
 * 문항 종류에 맞는 구조로 답변 초안을 쓴다. 등록된 프로젝트·공고 사실과 사용자가 직접 적은 답(notes)만 쓰고,
 * 데이터에 없는 내용(책, 성장 과정, 사회 이슈, 단점 …)은 지어내지 않고 〔빈칸〕으로 남긴다.
 */
export function draftAnswer(args: {
  kind: QuestionKind; company: Company; jobTitle: string; question: string; limit: number; emphasis: string;
  project?: Project; tone: Tone; basis?: Basis; headlines?: boolean; seed?: number; notes?: Record<string, string>;
}) {
  const { kind, company, jobTitle, emphasis, tone } = args;
  const p = QUESTION_KINDS[kind].usesProject ? args.project : undefined;
  if (kind === "motivation") return draftCoverLetter({ ...args, project: p });
  const basis = args.basis ?? "withSpace";
  const theme = company.hiringThemes[0];
  const strategy = theme.strategy.replace(/강조$/, "");
  const strength = emphasis || "끝까지 해내는 실행력";
  const sentence = (x: string) => (/[.!?]$/.test(x.trim()) ? x.trim() : `${x.trim()}했습니다.`);
  const results = p ? p.quantitative.join(", ") || p.outcome : "";
  const notes = args.notes ?? {};
  /** 사용자가 적은 답: 없으면 〔빈칸〕, 문장으로 적었으면 그대로, 짧은 말이면 틀에 넣는다 */
  const fill = (key: string, label: string, wrap: (x: string) => string, lead?: string) => {
    const v = (notes[key] ?? "").trim();
    if (!v) return wrap(`〔${label}〕`).replace(/'(〔[^〕]+〕)'/g, "$1");
    if (/[.!?]$|(다|요)$/.test(v)) return `${lead ? `${lead} ` : ""}${/[.!?]$/.test(v) ? v : `${v}.`}`;
    return wrap(v);
  };
  const noProject = "〔대표 경험: 어떤 상황에서 무엇을 했고 결과가 어땠는지〕";
  let groups: string[][];
  switch (kind) {
    case "contribution":
      groups = [
        [OPENERS[tone](strength), p ? `${p.org}에서 '${p.name}'을(를) 진행하며 이 역량을 길렀습니다.` : noProject],
        p ? [`당시에는 ${p.problem} 문제가 있었고, 저는 ${p.role}을(를) 맡아 ${sentence(p.process)}`, `그 결과 ${results}라는 성과를 냈습니다.`] : [],
        [`${company.name}의 ${jobTitle} 직무는 ${theme.change} 속에서 ${theme.need} 역량이 필요하다고 봅니다.`, `입사 후에는 이 경험을 바탕으로 빠르게 업무 기준을 익히고, ${strategy}에 기여하겠습니다.`],
      ];
      break;
    case "achievement":
      groups = [
        p ? [`가장 큰 성취는 ${p.org}에서 진행한 '${p.name}'입니다.`, `${p.problem} 문제를 풀기 위해 ${p.role}을(를) 맡아 ${sentence(p.process)}`, `그 결과 ${results}라는 성과를 만들었습니다.`] : [noProject],
        [fill("failure", "실패했던 경험: 무엇이 잘 안 됐는지", (x) => `반면 아쉬웠던 경험도 있습니다. ${x}`, "반면 아쉬웠던 경험도 있습니다.")],
        [fill("lesson", "거기서 배운 점", (x) => `이 경험을 통해 '${x}'을(를) 배웠습니다.`, "이 경험에서 배운 점이 있습니다."), `${company.name}에서도 성취와 실패에서 얻은 기준으로 ${jobTitle} 업무에 임하겠습니다.`],
      ];
      break;
    case "hardship":
      groups = p
        ? [
            [`가장 어려웠던 일은 ${p.org}에서 '${p.name}'을(를) 진행할 때였습니다.`, `당시에는 ${p.problem} 문제가 있었습니다.`],
            [`저는 ${p.role}을(를) 맡아 ${sentence(p.process)}`],
            [`그 결과 ${results}라는 성과를 만들었습니다.`, p.qualitative[0] ? `무엇보다 ${p.qualitative[0]}까지 이뤄 내며 문제를 구조로 푸는 법을 배웠습니다.` : ""],
            [`${company.name}에서도 어려운 문제를 만나면 ${strength}(으)로 끝까지 풀어 가겠습니다.`],
          ]
        : [["〔가장 어려웠던 상황〕"], ["〔그 상황을 어떻게 극복했는지〕"], [`${company.name}에서도 어려운 문제를 만나면 ${strength}(으)로 끝까지 풀어 가겠습니다.`]];
      break;
    case "personality":
      groups = [
        [`저의 장점은 ${strength}입니다.`, p ? `${p.org}에서 '${p.name}'을(를) 진행하며 ${p.role}을(를) 맡아 ${results}라는 성과를 낸 것이 그 예입니다.` : "〔장점이 드러난 사례〕"],
        [fill("weakness", "아직 극복 중인 단점", (x) => `반면 저의 단점은 '${x}'입니다.`, "반면 저에게는 아직 극복 중인 단점이 있습니다."), "아직 완전히 고쳤다고 말하기는 어렵습니다."],
        [fill("effort", "고치려고 하는 노력", (x) => `그래서 지금은 '${x}'(으)로 조금씩 고쳐 가고 있습니다.`, "그래서 지금은 이렇게 고쳐 가고 있습니다."), `${company.name}에서도 장점은 살리고 단점은 꾸준히 줄여 가겠습니다.`],
      ];
      break;
    case "growth":
      groups = [
        [fill("background", "자란 환경", (x) => `저는 '${x}' 환경에서 자랐습니다.`, "저의 성장 과정을 먼저 말씀드리겠습니다.")],
        [fill("event", "가장 큰 영향을 준 사건·인물", (x) => `지금의 저에게 가장 큰 영향을 준 것은 ${x}입니다.`, "지금의 저에게 가장 큰 영향을 준 일이 있습니다."), fill("change", "그 뒤 달라진 점", (x) => `그 뒤 달라진 점은 '${x}'입니다.`)],
        [`이 경험은 지금 제가 가장 자신 있는 ${strength}의 바탕이 되었습니다.`, `${company.name}에서도 이 태도로 일하겠습니다.`],
      ];
      break;
    case "book":
      groups = [
        [fill("title", "책 제목·저자", (x) => `제 삶에 가장 큰 영향을 준 책은 ${x}입니다.`)],
        [fill("point", "기억에 남는 내용", (x) => `가장 기억에 남는 내용은 '${x}'입니다.`, "가장 기억에 남는 내용은 이렇습니다.")],
        [fill("change", "나에게 준 변화", (x) => `이 책을 읽은 뒤 달라진 점은 '${x}'입니다.`, "이 책을 읽은 뒤 저는 달라졌습니다."), `${company.name} ${jobTitle} 업무에서도 이 태도를 이어 가겠습니다.`],
      ];
      break;
    case "issue":
      groups = [
        [fill("issue", "고른 사회 이슈", (x) => `최근 사회 이슈 중 가장 중요하다고 생각하는 것은 ${x}입니다.`)],
        [fill("view", "나의 견해", (x) => `저는 이 문제에 대해 '${x}'라고 생각합니다.`, "이 문제에 대한 저의 견해는 이렇습니다."), fill("reason", "그렇게 생각하는 이유", (x) => `그 이유는 '${x}'이기 때문입니다.`)],
        [`이 문제는 ${company.name}이(가) 집중하는 ${theme.change}과도 맞닿아 있다고 봅니다.`, `${jobTitle} 직무에서도 이 관점을 잊지 않겠습니다.`],
      ];
      break;
    default: // competency, general
      groups = [
        [`${jobTitle} 직무에서 제가 가장 자신 있는 역량은 ${strength}입니다.`, `이 직무는 ${theme.need} 역량이 중요하다고 이해했고, 저는 이를 실제 성과로 증명해 왔습니다.`],
        p ? [`${p.org}의 '${p.name}' 프로젝트에서 ${p.role}을(를) 맡아 ${sentence(p.process)}`, `그 결과 ${results}라는 성과를 만들었습니다.`] : [noProject],
        p && p.tools.length ? [`이 과정에서 ${p.tools.slice(0, 4).join(", ")}을(를) 직접 다루며 실무 감각을 쌓았습니다.`] : [],
        [`앞으로도 ${theme.need} 역량을 꾸준히 키워 ${company.name}에서 ${strategy}에 힘을 보태겠습니다.`],
      ];
  }
  const paragraphs = groups.map((ss) => ss.filter(Boolean).join(" ")).filter(Boolean);
  return finish(paragraphs, { limit: args.limit, basis, tone, headlines: args.headlines, seed: args.seed, hasExperience: true });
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
