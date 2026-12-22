/**
 * 자기소개서 문항 여러 개 다루기.
 * - splitQuestions: 붙여넣은 글을 문항으로 나눈다 ("~십시오.", "~바랍니다.", 줄바꿈, 번호 기준)
 * - classifyQuestion: 문항 종류를 판단한다 (지원 동기·포부, 성격 장단점, 영향을 준 책 …)
 * - QUESTION_KINDS: 종류별 이름, 프로젝트가 필요한지, 등록된 데이터에 없어서 사용자에게 물어볼 것
 * - crossOverlaps: 문항끼리 같은 경험·수치·문장이 겹치는지
 */

import type { RoleKey } from "@/types";
import { ROLES } from "@/mocks/roles";

export type QuestionKind =
  | "motivation" | "contribution" | "competency" | "achievement" | "hardship"
  | "personality" | "growth" | "book" | "issue" | "general";

export interface Ask { key: string; label: string; placeholder: string }

export const QUESTION_KINDS: Record<QuestionKind, { label: string; usesProject: boolean; asks: Ask[]; hint: string }> = {
  motivation: { label: "지원 동기·포부", usesProject: true, asks: [], hint: "강점과 대표 경험 → 회사 이해 → 입사 후 꿈" },
  contribution: { label: "입사 후 기여", usesProject: true, asks: [], hint: "강점과 대표 경험 → 회사가 필요한 것 → 입사 후 계획" },
  competency: { label: "직무 역량·열정", usesProject: true, asks: [], hint: "핵심 역량 → 근거 사례(수치) → 쓰는 도구·지식 → 앞으로" },
  achievement: {
    label: "성취·실패 경험", usesProject: true, hint: "성취 사례 → 실패 사례 → 배운 점",
    asks: [
      { key: "failure", label: "실패했던 경험", placeholder: "예: 첫 제휴 제안이 조건을 못 맞춰 무산됐어요" },
      { key: "lesson", label: "거기서 배운 점", placeholder: "예: 상대의 숫자 기준을 먼저 묻게 됐어요" },
    ],
  },
  hardship: { label: "어려움 극복", usesProject: true, asks: [], hint: "가장 어려웠던 상황 → 극복 과정 → 결과와 배운 점" },
  personality: {
    label: "성격 장단점", usesProject: true, hint: "장점과 사례 → 아직 극복 중인 단점 → 지금 하는 노력",
    asks: [
      { key: "weakness", label: "아직 극복 중인 단점", placeholder: "예: 완벽하게 준비하려다 시작이 늦어져요" },
      { key: "effort", label: "고치려고 하는 노력", placeholder: "예: 마감 전 중간 공유 날짜를 먼저 정해요" },
    ],
  },
  growth: {
    label: "성장 과정", usesProject: false, hint: "자란 환경 → 가장 큰 영향을 준 사건·인물 → 지금의 나",
    asks: [
      { key: "background", label: "어떤 환경에서 자랐나요", placeholder: "예: 맞벌이 부모님 아래에서 동생을 챙기며 자랐어요" },
      { key: "event", label: "가장 큰 영향을 준 사건·인물", placeholder: "예: 고등학교 때 동아리 선배" },
      { key: "change", label: "그 뒤 달라진 점", placeholder: "예: 먼저 묻고 정리하는 습관이 생겼어요" },
    ],
  },
  book: {
    label: "영향을 준 책", usesProject: false, hint: "책 소개 → 기억에 남는 내용 → 나에게 준 변화",
    asks: [
      { key: "title", label: "책 제목·저자", placeholder: "예: 『데이터 읽기의 기술』, 차현나" },
      { key: "point", label: "기억에 남는 내용", placeholder: "예: 숫자보다 질문이 먼저라는 말" },
      { key: "change", label: "나에게 준 변화", placeholder: "예: 리포트를 쓰기 전에 질문부터 적어요" },
    ],
  },
  issue: {
    label: "사회 이슈", usesProject: false, hint: "고른 이슈 → 나의 견해와 이유 → 직무·회사와 연결",
    asks: [
      { key: "issue", label: "고른 사회 이슈", placeholder: "예: 생성형 AI와 저작권" },
      { key: "view", label: "나의 견해", placeholder: "예: 출처 표시와 보상 기준이 먼저 정해져야 해요" },
      { key: "reason", label: "그렇게 생각하는 이유", placeholder: "예: 창작자가 빠지면 콘텐츠 생태계가 줄어들어요" },
    ],
  },
  general: { label: "기타", usesProject: true, asks: [], hint: "핵심 답 → 근거 사례 → 회사와 연결" },
};

/** 문항 종류 판단. 앞 규칙이 먼저 (예: '성취와 실패 … 극복과정'은 어려움 극복이 아니라 성취·실패) */
export function classifyQuestion(q: string): QuestionKind {
  const t = q.replace(/\s+/g, "");
  if (/책(?!임)|도서/.test(t)) return "book";
  if (/사회이슈|시사|사회문제|사회적이슈/.test(t)) return "issue";
  if (/성장과정|성장배경|성장환경/.test(t)) return "growth";
  if (/장단점|장점과단점|성격/.test(t)) return "personality";
  if (/성취|실패|성공경험/.test(t)) return "achievement";
  if (/어려(운|움|웠)|극복|갈등|위기|힘들었/.test(t)) return "hardship";
  if (/입사후.{0,12}기여|기여할수있/.test(t)) return "contribution";
  if (/지원(한|하게된)?(이유|동기)|지원동기|꿈|포부/.test(t)) return "motivation";
  if (/핵심역량|직무.{0,15}(지식|역량|경험)|열정|강점/.test(t)) return "competency";
  return "general";
}

/** 문항 안의 글자 수 (예: '(800자)', '500자 이내') */
export function limitIn(q: string): number | undefined {
  const m = q.match(/(\d{2,4})\s*자/);
  const n = m ? Number(m[1]) : NaN;
  return n >= 100 && n <= 5000 ? n : undefined;
}

/** 앞 문항에 이어 붙일 말 (단서·보충 설명) */
const CONTINUES = /^(\(|\[|※|\*|단[,\s]|단점의\s*경우|다만|또한|특히|이때|이 때|예[):]|구체적|근거)/;
const END = /(십시오|바랍니다|주세요|하시오|하세요|서술하라|기술하라|쓰시오)\s*[.)]?\s*|\?\s*/g;

/** 붙여넣은 글을 문항 목록으로 나눈다. 번호(1. ① Q1 문항1)와 글자 수 표시는 떼고, 글자 수는 limit으로 돌려준다 */
export function splitQuestions(raw: string): { question: string; limit?: number }[] {
  const text = raw.replace(/\r/g, "").trim();
  if (!text) return [];
  // 1) 줄 단위 → 2) 줄 안에서 문항 끝말 단위
  const chunks: { t: string; line: number }[] = [];
  text.split(/\n+/).forEach((line, li) => {
    const l = line.trim();
    if (!l) return;
    let last = 0;
    for (const m of l.matchAll(END)) {
      const end = (m.index ?? 0) + m[0].length;
      chunks.push({ t: l.slice(last, end), line: li });
      last = end;
    }
    if (last < l.length) chunks.push({ t: l.slice(last), line: li });
  });
  const clean = (s: string) => s
    .replace(/^\s*(Q\s*\d+[.):]?|문항\s*\d+[.):]?|\d+\s*[.)]|[①-⑳])\s*/i, "")
    .replace(/[(\[]?\s*\d{2,4}\s*자(\s*(이내|내외|이하))?\s*[)\]]?/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const out: { question: string; limit?: number }[] = [];
  let prevLine = -1;
  for (const { t: c, line } of chunks) {
    const q = clean(c);
    const limit = limitIn(c);
    const sameLine = line === prevLine;
    prevLine = line;
    if (!q) { if (limit && out.length && !out[out.length - 1].limit) out[out.length - 1].limit = limit; continue; }
    // 보충 설명(단, ※, 괄호 …)이나 같은 줄의 짧은 꼬리는 앞 문항에 붙인다. 새 줄은 새 문항
    if (out.length && (CONTINUES.test(q) || (sameLine && q.length < 8))) {
      const prev = out[out.length - 1];
      prev.question = `${prev.question} ${q}`;
      prev.limit ??= limit;
    } else out.push({ question: q, limit });
  }
  return out;
}

/** 빈칸 표시 〔…〕 */
export const BLANK_RE = /〔[^〕]+〕/g;
export const blanksIn = (text: string) => text.match(BLANK_RE) ?? [];

export interface QuestionItemLike { id: string; text: string; projectId?: string; projectIds?: string[] }
/** 문항에 고른 프로젝트들 (예전 데이터는 projectId 하나) */
export const projectIdsOf = (it: QuestionItemLike): string[] => it.projectIds?.length ? it.projectIds : it.projectId ? [it.projectId] : [];
export interface Overlap { kind: "경험" | "수치" | "문장"; value: string; with: string[] }

const numbersIn = (t: string) => [...new Set(t.match(/[+-]?\d[\d,.]*\s?(%|%p|명|만 명|억|만|배|곳|건|개월|주)/g) ?? [])].map((x) => x.replace(/\s/g, ""));
const sentencesIn = (t: string) => t.split(/(?<=[.!?다])\s+/).map((s) => ({ raw: s.trim(), key: s.replace(/\s/g, "") })).filter((s) => s.key.length >= 20);

/** 한 문항(target)이 다른 문항과 겹치는 것: 같은 경험, 같은 수치, 거의 같은 문장 */
export function crossOverlaps(target: QuestionItemLike, others: QuestionItemLike[], projectName: (id: string) => string | undefined): Overlap[] {
  const out: Overlap[] = [];
  const rest = others.filter((o) => o.id !== target.id && o.text.trim());
  for (const pid of projectIdsOf(target)) {
    const same = others.filter((o) => o.id !== target.id && projectIdsOf(o).includes(pid)).map((o) => o.id);
    if (same.length) out.push({ kind: "경험", value: projectName(pid) ?? pid, with: same });
  }
  for (const n of numbersIn(target.text)) {
    const w = rest.filter((o) => numbersIn(o.text).includes(n)).map((o) => o.id);
    if (w.length) out.push({ kind: "수치", value: n, with: w });
  }
  for (const s of sentencesIn(target.text)) {
    const key = s.key.slice(0, 18);
    const w = rest.filter((o) => sentencesIn(o.text).some((x) => x.key.includes(key))).map((o) => o.id);
    if (w.length) { out.push({ kind: "문장", value: `${s.raw.slice(0, 28)}…`, with: w }); break; }
  }
  return out;
}

/** 직접 입력한 직무 이름으로 직무 유형을 짐작한다 (경험 추천·점검 키워드에 쓴다) */
export function guessRoleKey(title: string): RoleKey {
  const t = title.replace(/\s+/g, "").toLowerCase();
  let best: RoleKey = "partner-mkt";
  let top = -1;
  for (const r of Object.values(ROLES)) {
    const words = [r.name, ...r.titles, ...r.keywords].map((w) => w.replace(/\s+/g, "").toLowerCase());
    const score = words.reduce((n, w) => n + (w && (t.includes(w) || (w.includes(t) && t.length >= 2)) ? (w === r.name.replace(/\s+/g, "").toLowerCase() ? 3 : 2) : 0), 0);
    if (score > top) { top = score; best = r.key; }
  }
  return best;
}
