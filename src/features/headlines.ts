/**
 * 자기소개서 소제목 만들기 (예전 '소제목 생성' 화면의 생성 규칙 그대로).
 * 강조할 가치는 살리되, 제외할 단어(보통 그 가치어 자체)는 쓰지 않는다.
 * 명언은 출처를 검증할 수 있는 속담·고사성어만 쓴다.
 */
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
  데이터: { ko: ["감이 아닌 근거로", "숫자가 말하게 하는 법", "3.1%가 5.5%가 되기까지"], en: ["Let the Numbers Speak", "From Hunch to Evidence"] },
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
}
export interface Headline { text: string; style: HeadlineStyle; kind: "창작 문구" | "속담·고사성어"; src?: string }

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

export function generateHeadlines(o: HeadlineOptions): Headline[] {
  const rnd = seeded(hashString(o.value + o.mood + o.styles.join() + o.lang + o.body.slice(0, 40)) + o.seed);
  const pool = MOTIF[pickMotif(o.value, o.body)][o.lang];
  const styles = o.styles.length ? o.styles : (["진중함"] as HeadlineStyle[]);
  const ex = o.exclude.map((e) => e.trim()).filter(Boolean);
  const res: Headline[] = [];
  let guard = 0;
  while (res.length < o.count && guard++ < 80) {
    const st = styles[Math.floor(rnd() * styles.length)] ?? "진중함";
    if (st === "명언 활용" && o.useQuote && o.lang === "ko") {
      const q = PROVERBS[Math.floor(rnd() * PROVERBS.length)];
      if (!res.some((r) => r.text.startsWith(q.t))) res.push({ text: `${q.t}, ${pool[Math.floor(rnd() * pool.length)]}`, style: st, kind: "속담·고사성어", src: q.src });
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
