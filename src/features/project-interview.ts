/**
 * AI 모의 면접 · 내 프로젝트로 질문 만들기.
 * MY 커리어 > 자료 등록 → 프로젝트 보관함에 '적용'한 프로젝트의 실제 칸(역할·문제·과정·성과·도구·근거 자료)으로 질문을 만든다.
 * 비어 있는 칸(예: 수행 역할)은 면접관이 가장 먼저 파고드는 곳이라 오히려 먼저 묻는다.
 * 없는 경력이나 수치를 질문에 넣지 않는다.
 */
import type { CareerDocument, InterviewQuestion, InterviewType, Project } from "@/types";
import { compLabel } from "@/mocks/competencies";

export type Angle = "역할" | "성과 검증" | "문제 정의" | "의사결정" | "도구 선택" | "근거 자료" | "직무 연결" | "회고";
export type ProjectQuestion = InterviewQuestion & { source: "프로젝트 기반"; angle: Angle; projectName: string };

export const ANGLE_HINT: Record<Angle, string> = {
  역할: "팀에서 '내가' 한 일을 분명히 말할 수 있는지",
  "성과 검증": "성과 수치를 어떻게 측정했고 내 기여가 어디까지인지",
  "문제 정의": "문제를 어떻게 정의하고 가설을 세웠는지",
  의사결정: "어려운 선택에서 무엇을 기준으로 판단했는지",
  "도구 선택": "도구를 왜 그걸로 골랐는지, 다른 방법은 없었는지",
  "근거 자료": "제출한 자료를 직접 설명할 수 있는지",
  "직무 연결": "이 경험을 지원 직무로 옮길 수 있는지",
  회고: "실패와 개선을 솔직하게 돌아볼 수 있는지",
};

const cut = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim().replace(/[.。]+$/, "");
  return t.length > n ? `${t.slice(0, n).trimEnd()}…` : t;
};
const nums = (s: string) => s.match(/\d[\d,.]*\s?(%p|%|배|건|명|원|만|억|시간|일|개월|개|곳)?/g) ?? [];

export interface ProjectQuestionOptions {
  /** 질문 개수 */
  count: number;
  difficulty: "쉬움" | "보통" | "어려움";
  /** 희망 직무 (직무 연결 질문에 쓴다) */
  targetRole?: string;
  docs?: CareerDocument[];
}

/** 프로젝트 하나에서 나올 수 있는 질문들 (우선순위 순) */
export function questionsForProject(p: Project, o: Pick<ProjectQuestionOptions, "targetRole" | "docs"> = {}): ProjectQuestion[] {
  const base = (angle: Angle, type: InterviewType, difficulty: 1 | 2 | 3, question: string, followUps: string[], keywords: string[], basisText: string): ProjectQuestion => ({
    id: `pq-${p.id}-${angle}`,
    source: "프로젝트 기반",
    angle,
    projectName: p.name,
    projectId: p.id,
    type,
    interviewer: "실무 담당자",
    question,
    intent: ANGLE_HINT[angle],
    basis: [{ kind: "개인 경력기술서", text: basisText }],
    followUps,
    avoid: ["팀 성과를 내 성과처럼 말하기", "근거 없는 수치"],
    keywords: [...new Set(keywords.filter(Boolean))].slice(0, 6),
    difficulty,
  });
  const where = `프로젝트 보관함 · ${p.name}`;
  const comps = p.competencies.slice(0, 2).map(compLabel);
  const out: ProjectQuestion[] = [];

  // 역할: 비어 있으면 가장 먼저 (면접관이 제일 먼저 확인하는 칸)
  out.push(base("역할", "경력", p.role ? 1 : 2,
    p.role ? `'${p.name}'에서 '${cut(p.role, 30)}'를 맡으셨는데, 그중 본인이 직접 결정한 일은 무엇이었나요?` : `'${p.name}'에서 본인이 맡은 역할은 정확히 무엇이었나요? 팀이 한 일과 나눠서 말씀해 주세요.`,
    ["그 역할에서 가장 많은 시간을 쓴 일은 무엇인가요?", "다른 팀원이었다면 결과가 달라졌을까요?"],
    ["역할", "직접", ...(p.role ? [cut(p.role, 12)] : [])],
    p.role ? `${where} · 수행 역할` : `${where} · 수행 역할 비어 있음`));

  // 성과 검증: 실제 수치가 있을 때만 그 수치로
  const metric = p.quantitative[0];
  if (metric) out.push(base("성과 검증", "압박", 3,
    `'${metric}'는 어떻게 측정했고, 그중 본인 기여는 어디까지라고 볼 수 있나요?`,
    ["비교 기준(기간·대조군)은 무엇이었나요?", "그 수치가 우연이 아니라는 근거는요?"],
    ["측정", "기여", ...nums(metric)], `${where} · 정량 성과`));
  else if (p.outcome) out.push(base("성과 검증", "경력", 2,
    `'${cut(p.outcome, 40)}'라고 하셨는데, 이 결과를 숫자로 보여 줄 수 있는 지표가 있었나요?`,
    ["숫자가 없다면 무엇으로 성공을 판단했나요?", "다음에 같은 일을 하면 무엇을 측정하시겠어요?"],
    ["지표", "결과"], `${where} · 핵심 성과 (숫자 없음)`));

  if (p.problem && p.problem.length > 4) out.push(base("문제 정의", "직무", 2,
    `'${cut(p.problem, 40)}' 문제를 처음 봤을 때 세운 가설은 무엇이었고, 어떻게 확인했나요?`,
    ["가설이 틀렸다면 어떻게 바꾸셨나요?", "그 문제가 왜 중요했나요?"],
    ["가설", "원인", ...comps], `${where} · 문제 상황`));

  if (p.process && p.process.length > 4) out.push(base("의사결정", "경력", 2,
    `${cut(p.process, 40)} 과정에서 가장 어려웠던 선택은 무엇이었고, 무엇을 기준으로 결정했나요?`,
    ["반대 의견은 어떻게 설득하셨나요?", "그 선택의 대가는 무엇이었나요?"],
    ["기준", "결정", "설득"], `${where} · 해결 과정`));

  if (p.tools.length) out.push(base("도구 선택", "직무", 1,
    `${p.tools.slice(0, 3).join("·")}를 쓰셨는데, 왜 그 도구를 골랐고 다른 방법은 없었나요?`,
    ["그 도구로 하기 어려웠던 부분은요?", "지금 다시 한다면 무엇을 쓰시겠어요?"],
    [...p.tools.slice(0, 3), "이유"], `${where} · 활용 기술`));

  const doc = o.docs?.find((d) => p.evidence.includes(d.id));
  if (doc) out.push(base("근거 자료", "경력", 2,
    `제출하신 '${cut(doc.name, 32)}'에서 이 프로젝트를 가장 잘 보여 주는 부분을 설명해 주세요.`,
    ["그 자료에서 본인이 직접 만든 부분은 어디인가요?", "자료에 없는 뒷이야기가 있다면요?"],
    ["자료", "직접", "설명"], `${where} · 근거 자료 ${doc.kind}`));

  if (o.targetRole) out.push(base("직무 연결", "직무", 2,
    `이 경험을 ${o.targetRole} 직무에서 그대로 쓸 수 있는 부분과, 새로 배워야 할 부분은 무엇인가요?`,
    ["입사 첫 3개월에 바로 쓸 수 있는 건요?", "부족한 부분은 어떻게 채우고 있나요?"],
    [o.targetRole, ...comps], `${where} · 희망 직무 ${o.targetRole}`));

  out.push(base("회고", "인성", 2,
    `'${p.name}'를 다시 한다면 무엇을 다르게 하시겠어요?`,
    ["그때 그렇게 하지 못한 이유는요?", "그 경험 뒤로 실제로 바꾼 습관이 있나요?"],
    ["다르게", "배운 점"], `${where} · 회고`));

  return out;
}

/**
 * 고른 프로젝트들로 면접 질문 세트를 만든다.
 * 프로젝트를 돌아가며 한 개씩 뽑아 한 프로젝트에 쏠리지 않게 하고, 난이도에 맞춰 거른다.
 */
export function buildProjectQuestions(projects: Project[], o: ProjectQuestionOptions): ProjectQuestion[] {
  const allow = (q: ProjectQuestion) => (o.difficulty === "쉬움" ? q.difficulty <= 2 && q.type !== "압박" : true);
  const prefer = (list: ProjectQuestion[]) => (o.difficulty === "어려움" ? [...list].sort((a, b) => b.difficulty - a.difficulty) : list);
  // 프로젝트마다 시작하는 질문 각도를 한 칸씩 밀어서, 앞쪽 질문들이 같은 각도(예: 역할)로만 몰리지 않게 한다
  const pools = projects.map((p, pi) => {
    const list = prefer(questionsForProject(p, o).filter(allow));
    const k = list.length ? pi % list.length : 0;
    return [...list.slice(k), ...list.slice(0, k)];
  });
  const out: ProjectQuestion[] = [];
  let round = 0;
  while (out.length < o.count && pools.some((pl) => pl.length > round)) {
    for (const pl of pools) {
      if (out.length >= o.count) break;
      if (pl[round]) out.push(pl[round]);
    }
    round++;
  }
  return out;
}

/** 처음 고를 프로젝트: 즐겨찾기 → 숫자 성과 많은 순 → 최근 (적용한 프로젝트만) */
export function defaultProjectPicks(projects: Project[], n = 3): string[] {
  return [...projects]
    .filter((p) => !p.archived)
    .sort((a, b) => Number(!!b.starred) - Number(!!a.starred) || b.quantitative.length - a.quantitative.length || (b.period.end || "").localeCompare(a.period.end || ""))
    .slice(0, n)
    .map((p) => p.id);
}


/**
 * 내 프로필 › 희망 조건의 '이직 이유'로 만드는 단골 질문. 경력자이고 이직 이유를 적었을 때만 만든다.
 * 답변 힌트(hint)는 사용자가 적은 이유를 그대로 보여 주고, '불만'이 아니라 '하고 싶은 일'로 말하게 이끈다.
 */
export type MoveReasonQuestion = InterviewQuestion & { source: "내 프로필 · 이직 이유"; hint: string };
export function moveReasonQuestion(p: { segment: string; moveReason: string; desiredRoles: string[] }): MoveReasonQuestion | null {
  const reason = p.moveReason.trim();
  if (p.segment !== "경력" || !reason) return null;
  return {
    id: "q-profile-move-reason", type: "인성", interviewer: "실무 담당자", difficulty: 2,
    question: "지금 회사를 떠나려는 이유가 무엇인가요? 지금 회사에서는 그 일을 할 수 없나요?",
    intent: "불만보다 다음에 하고 싶은 일로 설명하는지, 우리 회사에서 그게 가능한지 알고 왔는지",
    basis: [{ kind: "내 프로필", text: `이직 이유: ${reason}` }],
    followUps: ["지금 회사에서 그걸 해 보려고 시도한 적이 있나요?", `${p.desiredRoles[0] ?? "지원 직무"}에서 첫 1년에 하고 싶은 일은요?`],
    avoid: ["전 회사·상사에 대한 불만", "연봉만 이유로 말하기"],
    keywords: ["성장", "하고 싶은 일", "기여"],
    source: "내 프로필 · 이직 이유",
    hint: `내 프로필에 적은 이유: "${reason}" — 불만 대신 '그래서 여기서 무엇을 하고 싶은지'로 끝내 보세요.`,
  };
}
