/**
 * 자기소개서 소제목 만들기 (예전 '소제목 생성' 화면의 생성 규칙 그대로).
 * 강조할 가치는 살리되, 제외할 단어(보통 그 가치어 자체)는 쓰지 않는다.
 * 명언은 출처를 검증할 수 있는 속담·고사성어만 쓴다.
 */
import type { Project } from "@/types";
import { hashString, seeded } from "@/lib/utils";

export type HeadlineStyle = "유머러스" | "진중함" | "명언 활용" | "은유적" | "스토리텔링" | "간결함" | "도전적";
export const HEADLINE_STYLES: HeadlineStyle[] = ["유머러스", "진중함", "명언 활용", "은유적", "스토리텔링", "간결함", "도전적"];

/** 가치 → 표현 소재 (가치어 자체는 쓰지 않도록 분리) */
const MOTIF: Record<string, { ko: string[]; en: string[] }> = {
  책임감: { ko: ["시작한 일의 마지막까지", "마지막 한 조각을 맞추는 사람", "모두가 끝났다고 생각한 그 순간", "끝을 만드는 힘", "결과가 나올 때까지"], en: ["Until the Last Piece Fits", "Finishing What I Start", "The Power to Close"] },
  성장: { ko: ["어제보다 한 칸 더", "배움이 쌓이는 속도", "작은 계단을 매일 오르는 법"], en: ["One Step Beyond Yesterday", "Learning in Compound Interest"] },
  신뢰: { ko: ["약속을 결과로 바꾸는 사람", "다시 찾게 되는 파트너", "숫자로 쌓은 믿음"], en: ["Promises, Delivered", "The Partner People Call Back"] },
  도전: { ko: ["처음 가는 길을 지도로", "아무도 시도하지 않은 첫 번째", "익숙함 밖의 한 걸음"], en: ["Mapping the Unmapped", "First to Try"] },
  협업: { ko: ["혼자보다 함께 멀리", "서로 다른 목표를 한 방향으로", "회의실의 번역가"], en: ["Translating Between Teams", "Many Goals, One Direction"] },
  데이터: { ko: ["감이 아닌 근거로", "숫자가 말하게 하는 법", "설득은 기준을 맞추는 데서"], en: ["Let the Numbers Speak", "From Hunch to Evidence"] },
  문제해결: { ko: ["막힌 곳을 구조로 푸는 법", "모두 다른 기준을 하나로", "문제를 쪼개면 길이 보인다"], en: ["Untangling the Knot", "One Standard for Everyone"] },
  포부: { ko: ["다음 무대에서 증명할 것", "경험을 다음 성과로", "입사 첫해에 만들 변화"], en: ["What I Will Prove Next", "From Experience to Impact"] },
};
const PROVERBS = [{ t: "천 리 길도 한 걸음부터", src: "한국 속담" }, { t: "티끌 모아 태산", src: "한국 속담" }, { t: "우공이산(愚公移山)", src: "고사성어 · 『열자』" }, { t: "유종의 미", src: "관용 표현" }];
const STYLE_WRAP: Record<HeadlineStyle, (s: string) => string> = {
  유머러스: (s) => `${s}? 네, 제가 그 귀찮은 사람입니다`,
  진중함: (s) => s,
  "명언 활용": (s) => s,
  은유적: (s) => `${s}, 그 빈칸을 채우는 사람`,
  스토리텔링: (s) => `그날, ${s}`,
  간결함: (s) => s.split(" ").slice(0, 4).join(" "),
  도전적: (s) => `${s} — 다음은 더 크게`,
};

export interface HeadlineOptions {
  value: string;
  exclude: string[];
  mood: string;
  count: number;
  lang: "ko" | "en";
  body: string;
  useQuote: boolean;
  styles: HeadlineStyle[];
  seed: number;
  projects?: Project[];
}
export interface Headline { text: string; style: HeadlineStyle; kind: "창작 문구" | "속담·고사성어"; src?: string; projectId?: string }

/** 가치·본문에서 소재 묶음을 고른다: 가치어가 있으면 그 묶음, 없으면 본문 낱말로 */
export function pickMotif(value: string, body: string): string {
  const byValue = Object.keys(MOTIF).find((k) => value.includes(k));
  if (byValue) return byValue;
  if (/(데이터|분석|숫자|지표|전환율)/.test(body)) return "데이터";
  if (/(협업|함께|조율|파트너)/.test(body)) return "협업";
  if (/(성장|배우|학습)/.test(body)) return "성장";
  if (/(처음|새로운|도전|신규)/.test(body)) return "도전";
  if (/(약속|신뢰|믿)/.test(body)) return "신뢰";
  return "책임감";
}

const EXPERIENCE_HEADLINES: Record<string, Record<HeadlineOptions["lang"], string>> = {
  "p-data": { ko: "구매 로그에서 찾은 전환의 단서", en: "Finding Signals in Purchase Logs" },
  "p-ott": { ko: "공동 프로모션을 성과로 연결하다", en: "Turning Joint Promotions into Results" },
  "p-sea": { ko: "시장 조사로 진출 순서를 정하다", en: "Prioritizing Markets Through Research" },
  "p-kaist": { ko: "재무 구조를 비교해 사업을 읽다", en: "Reading Businesses Through Their Financials" },
};

export function generateHeadlines(o: HeadlineOptions): Headline[] {
  const rnd = seeded(hashString(o.value + o.mood + o.styles.join() + o.lang + o.body.slice(0, 40)) + o.seed);
  const pool = MOTIF[pickMotif(o.value, o.body)][o.lang];
  const styles = o.styles.length ? o.styles : (["진중함"] as HeadlineStyle[]);
  const ex = o.exclude.map((e) => e.trim()).filter(Boolean);
  const res: Headline[] = [];
  const evidenceStyle = styles.find((style) => style !== "명언 활용");
  if (evidenceStyle) for (const project of o.projects ?? []) {
    const base = EXPERIENCE_HEADLINES[project.id]?.[o.lang];
    if (!base || !o.body.includes(project.name)) continue;
    const text = o.lang === "en" ? base : STYLE_WRAP[evidenceStyle](base);
    if (!ex.some((term) => text.includes(term)) && !res.some((item) => item.text === text) && res.length < o.count) {
      res.push({ text, style: evidenceStyle, kind: "창작 문구", projectId: project.id });
    }
  }
  let guard = 0;
  while (res.length < o.count && guard++ < 80) {
    const st = styles[Math.floor(rnd() * styles.length)] ?? "진중함";
    if (st === "명언 활용" && o.useQuote && o.lang === "ko") {
      const q = PROVERBS[Math.floor(rnd() * PROVERBS.length)];
      const text = `${q.t}, ${pool[Math.floor(rnd() * pool.length)]}`;
      if (!ex.some((term) => text.includes(term)) && !res.some((r) => r.text.startsWith(q.t))) res.push({ text, style: st, kind: "속담·고사성어", src: q.src });
      continue;
    }
    const base = pool[Math.floor(rnd() * pool.length)];
    const t = o.lang === "en" ? base : STYLE_WRAP[st](base);
    if (ex.some((e) => t.includes(e))) continue;
    if (!res.some((r) => r.text === t)) res.push({ text: t, style: st, kind: "창작 문구" });
  }
  return res;
}

const HEAD_RE = /^\s*\[([^\]\n]{1,80})\]\s*\n?/;

/** 본문 맨 위 [소제목]: 지금 붙어 있는 소제목 (없으면 빈 문자열) */
export function currentHeadline(text: string): string {
  return text.match(HEAD_RE)?.[1] ?? "";
}

/** 본문 맨 위에 [소제목]을 넣는다. 이미 있으면 바꿔 끼운다. */
export function applyHeadline(text: string, headline: string): string {
  const rest = text.replace(HEAD_RE, "").replace(/^\s+/, "");
  return rest ? `[${headline}]\n${rest}` : `[${headline}]\n`;
}

/* ── 문단마다 소제목 ── */

/** 문단 하나: 맨 위 [소제목](없으면 빈 문자열)과 본문 */
export interface Paragraph { headline: string; body: string }

/** 빈 줄로 문단을 나누고, 문단마다 맨 위 [소제목]을 떼어 낸다 */
export function splitParagraphs(text: string): Paragraph[] {
  return text.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((para) => ({ headline: currentHeadline(para), body: para.replace(HEAD_RE, "").trim() }));
}

export function joinParagraphs(ps: Paragraph[]): string {
  return ps.map((p) => (p.headline ? `[${p.headline}]\n${p.body}` : p.body)).join("\n\n");
}

/** n번째 문단의 소제목을 넣거나 바꾼다 */
export function applyHeadlineAt(text: string, index: number, headline: string): string {
  return joinParagraphs(splitParagraphs(text).map((p, i) => (i === index ? { ...p, headline } : p)));
}

/** 문단 내용으로 소재를 고른다: 입사 후 → 포부, 문제·협상 → 문제해결, 결과 수치 → 데이터 … */
export function paragraphMotif(body: string): string {
  if (/(입사 후|기여하겠|포부|앞으로)/.test(body)) return "포부";
  if (/(그 결과|\d%|만 명)/.test(body)) return "데이터";
  if (/(문제|협상|설계|해결|반복)/.test(body)) return "문제해결";
  return pickMotif("", body);
}

/** 스타일로 감싼 말을 뗀 핵심 문구 (겹침 확인용) */
const core = (t: string) => t.replace(/^그날, /, "").split(/[,?—]/)[0].trim();

/** 한 소재의 후보가 다 쓰였을 때 이어서 쓸 소재 순서 */
const FALLBACK = ["문제해결", "데이터", "협업", "신뢰", "성장", "도전", "책임감", "포부"];

/**
 * 문단마다 소제목 후보를 만든다. 추천(첫 번째) 문구는 문단끼리 겹치지 않고, 한 문단 안의 후보끼리도 겹치지 않게,
 * 문단 하나에 후보 perParagraph개(첫 번째가 추천).
 */
export function paragraphHeadlines(text: string, o: Omit<HeadlineOptions, "body" | "count" | "value"> & { perParagraph?: number }): Headline[][] {
  const used = new Set<string>(); // 문단끼리: 추천(첫 번째) 문구만 겹치지 않게
  const per = o.perParagraph ?? 3;
  return splitParagraphs(text).map((p, i) => {
    const first = paragraphMotif(p.body);
    const fresh: Headline[] = [];
    const mine = new Set<string>(); // 한 문단 안: 후보끼리 겹치지 않게
    // 그 문단 소재에서 먼저 고르고, 모자라면 다른 소재로 채운다
    for (const motif of [first, ...FALLBACK.filter((m) => m !== first)]) {
      if (fresh.length >= per) break;
      const all = generateHeadlines({ ...o, value: motif, body: p.body, count: 8, seed: o.seed + i * 7 });
      for (const h of all) {
        if (fresh.length >= per) break;
        const c = core(h.text);
        if (mine.has(c) || (fresh.length === 0 && used.has(c))) continue;
        fresh.push(h); mine.add(c);
      }
    }
    if (fresh[0]) used.add(core(fresh[0].text));
    return fresh;
  });
}
