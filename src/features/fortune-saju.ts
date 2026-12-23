/**
 * 오늘의 면접 운세 (재미로 보는 콘텐츠) 계산.
 * - 사주로 보는 오늘의 면접 기운: 태어난 해의 천간 오행(입춘 기준)과 오늘 일진의 천간 오행을 견줘 한 줄 해석을 만든다.
 * - 오늘의 예상 질문: 고른 카드의 주제와 내 프로젝트를 엮어 면접 질문 하나를 뽑는다.
 * 모두 기기 안에서 계산하고 서버로 보내지 않는다. 합격 여부나 추천에는 쓰지 않는다.
 */
import type { Project } from "@/types";

export type Element = "목" | "화" | "토" | "금" | "수";
export const ELEMENT_HANJA: Record<Element, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
/** 천간 10개(갑을병정무기경신임계) → 오행 */
const STEM_ELEMENT: Element[] = ["목", "목", "화", "화", "토", "토", "금", "금", "수", "수"];
const STEM_NAME = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];

/** 사주에서 보는 태어난 해. 1월 1일이 아니라 입춘(대략 2월 4일)에 바뀐다 */
export function sajuYear(birthDate: string): number {
  const [y, m, d] = birthDate.split("-").map(Number);
  return m < 2 || (m === 2 && d < 4) ? y - 1 : y;
}
/** 태어난 해의 천간. 갑자년인 1984년이 갑(0) */
export const yearStem = (birthDate: string) => (((sajuYear(birthDate) - 1984) % 10) + 10) % 10;
const ZODIAC = ["원숭이", "닭", "개", "돼지", "쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양"];
export const zodiacOf = (birthDate: string) => `${ZODIAC[sajuYear(birthDate) % 12]}띠`;
/** 오늘 일진의 천간. 2000-01-01은 무오일(무=4) */
export function dayStem(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2000, 0, 1)) / 86400000);
  return (((4 + days) % 10) + 10) % 10;
}
export const elementOfYear = (birthDate: string) => STEM_ELEMENT[yearStem(birthDate)];
export const elementOfDay = (date: string) => STEM_ELEMENT[dayStem(date)];
export const stemLabel = (stem: number) => `${STEM_NAME[stem]}(${ELEMENT_HANJA[STEM_ELEMENT[stem]]})`;

const ORDER: Element[] = ["목", "화", "토", "금", "수"];
/** 상생: 목→화→토→금→수→목, 상극: 목→토→수→화→금→목 */
const generates = (a: Element, b: Element) => ORDER[(ORDER.indexOf(a) + 1) % 5] === b;
const controls = (a: Element, b: Element) => ORDER[(ORDER.indexOf(a) + 2) % 5] === b;

export type Relation = "같은 기운" | "도와주는 기운" | "내가 쏟는 기운" | "누르는 기운" | "내가 이끄는 기운";
export function relationOf(me: Element, today: Element): Relation {
  if (me === today) return "같은 기운";
  if (generates(today, me)) return "도와주는 기운";
  if (generates(me, today)) return "내가 쏟는 기운";
  if (controls(today, me)) return "누르는 기운";
  return "내가 이끄는 기운";
}

/** 내 오행이 면접에서 빛나는 모습 */
const STRENGTH: Record<Element, { trait: string; shine: string }> = {
  목: { trait: "성장·기획", shine: "앞으로의 계획을 그림처럼 보여 줄 때" },
  화: { trait: "표현·열정", shine: "첫 1분 자기소개에서 에너지를 보여 줄 때" },
  토: { trait: "신뢰·꾸준함", shine: "오래 맡아 끝까지 해낸 일을 이야기할 때" },
  금: { trait: "결단·논리", shine: "숫자와 근거로 결론부터 말할 때" },
  수: { trait: "유연·경청", shine: "질문의 의도를 짚고 상대에 맞춰 답할 때" },
};
const RELATION_TEXT: Record<Relation, { title: string; line: string; tip: string; score: number }> = {
  "같은 기운": { title: "내 기운이 두 배가 되는 날", line: "오늘의 기운이 나와 같아 자신감이 크게 올라와요.", tip: "자신감이 넘쳐 말이 빨라질 수 있어요. 한 박자 쉬고 답하세요.", score: 88 },
  "도와주는 기운": { title: "오늘의 기운이 나를 밀어주는 날", line: "하늘이 등을 밀어주는 흐름이에요. 준비한 만큼 잘 풀려요.", tip: "평소보다 한 걸음 더 나가 보세요. 준비한 사례를 하나 더 꺼내도 좋아요.", score: 95 },
  "내가 쏟는 기운": { title: "가진 것을 아낌없이 보여 주는 날", line: "내 기운이 밖으로 흘러나가 표현력이 좋아지는 날이에요.", tip: "다 말하려다 길어지기 쉬워요. 답변은 1분 안에, 결론부터.", score: 82 },
  "누르는 기운": { title: "긴장을 이겨 내면 더 단단해지는 날", line: "오늘의 기운이 나를 살짝 누르는 흐름이라 긴장하기 쉬워요.", tip: "외워 둔 대표 숫자 하나가 버팀목이 돼요. 막히면 숫자부터 말하세요.", score: 74 },
  "내가 이끄는 기운": { title: "대화의 주도권을 잡는 날", line: "내가 오늘의 기운을 다스리는 흐름이라 분위기를 이끌기 좋아요.", tip: "역질문을 미리 준비해 마지막에 대화를 내 쪽으로 가져오세요.", score: 90 },
};

export interface SajuReading {
  me: Element; today: Element; relation: Relation;
  myStem: string; todayStem: string;
  title: string; line: string; tip: string; shine: string; trait: string; score: number;
}
export function sajuReading(birthDate: string, today: string): SajuReading {
  const me = elementOfYear(birthDate);
  const day = elementOfDay(today);
  const relation = relationOf(me, day);
  const r = RELATION_TEXT[relation];
  return { me, today: day, relation, myStem: stemLabel(yearStem(birthDate)), todayStem: stemLabel(dayStem(today)), ...r, shine: STRENGTH[me].shine, trait: STRENGTH[me].trait };
}

/* ── 오늘의 예상 질문 ── */
const CARD_QUESTION: Record<string, { q: (p?: string) => string; why: string }> = {
  signal: { q: (p) => (p ? `'${p}'에서 이해관계자가 진짜 원하는 것을 어떻게 알아냈나요?` : "상대가 진짜 원하는 것을 알아낸 경험이 있나요?"), why: "신호 카드는 '경청'의 날이에요." },
  compass: { q: () => "왜 지금 이직하려고 하고, 왜 우리 회사인가요?", why: "나침반 카드는 '방향'을 묻는 날이에요." },
  bridge: { q: (p) => (p ? `'${p}' 경험을 우리 회사 업무에 어떻게 연결할 수 있나요?` : "지금까지의 경험을 우리 회사 업무에 어떻게 연결할 수 있나요?"), why: "다리 카드는 경험과 회사를 '연결'하는 날이에요." },
  lantern: { q: (p) => (p ? `'${p}'의 성과는 어떤 기준으로 측정했나요?` : "가장 자신 있는 성과는 어떤 기준으로 측정했나요?"), why: "등불 카드는 '준비한 숫자'가 빛나는 날이에요." },
  orbit: { q: () => "가장 압박을 받았던 순간은 언제였고, 어떻게 페이스를 되찾았나요?", why: "궤도 카드는 '안정'을 보여 주는 날이에요." },
  key: { q: () => "마지막으로 궁금한 점이나 하고 싶은 말이 있나요?", why: "열쇠 카드는 마지막 '역질문'이 문을 여는 날이에요." },
  seed: { q: () => "입사 후 첫 3개월 동안 무엇부터 하겠어요?", why: "씨앗 카드는 '시작'을 그려 보는 날이에요." },
  mirror: { q: () => "본인의 단점은 무엇이고, 고치려고 어떤 노력을 하고 있나요?", why: "거울 카드는 나를 '객관적으로' 보는 날이에요." },
  wave: { q: (p) => (p ? `'${p}'에서 계획대로 안 된 일은 무엇이었고, 어떻게 바꿨나요?` : "계획대로 안 된 일을 바로잡은 경험이 있나요?"), why: "파도 카드는 예상 못 한 '흐름'을 타는 날이에요." },
  star: { q: () => "지금까지의 경력을 한 문장으로 정리한다면?", why: "별자리 카드는 흩어진 경험을 '하나로' 잇는 날이에요." },
  tower: { q: () => "동료와 의견이 부딪혔을 때 어떻게 설득했나요?", why: "등대 카드는 흔들림 없이 '중심'을 지키는 날이에요." },
  sunrise: { q: () => "새로운 업무나 산업에 빠르게 적응했던 경험이 있나요?", why: "새벽 카드는 '새로운 시작'의 날이에요." },
};

/** 질문에 엮을 프로젝트: 성과 수치가 있는 프로젝트 중 날짜마다 바뀌게 고른다 (즐겨찾기한 것이 먼저) */
export function pickProject(projects: Project[], seed: number): Project | undefined {
  const pool = projects.filter((p) => !p.archived && p.quantitative.length);
  const starred = pool.filter((p) => p.starred);
  const list = starred.length ? starred : pool;
  return list.length ? list[seed % list.length] : undefined;
}

export interface ExpectedQuestion { question: string; why: string; project?: Project; tip: string }
export function expectedQuestion(cardId: string, projects: Project[], seed: number): ExpectedQuestion {
  const c = CARD_QUESTION[cardId] ?? CARD_QUESTION.signal;
  const project = pickProject(projects, seed);
  const question = c.q(project?.name);
  const usesProject = !!project && question.includes(project.name);
  return {
    question,
    why: c.why,
    project: usesProject ? project : undefined,
    tip: usesProject && project ? `결론 → 근거 수치(${project.quantitative[0]}) → 배운 점 순서로, 1분 안에 답해 보세요.` : "결론 → 구체적인 사례 → 배운 점 순서로, 1분 안에 답해 보세요.",
  };
}
