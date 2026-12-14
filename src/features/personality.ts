import type { Project } from "@/types";

type Trait = { key: string; patterns: RegExp[]; kind: "강점" | "약점"; work: string; risk?: string; improve?: string; letter: string; interview: string; comps: string[]; question: string };

const TRAITS: Trait[] = [
  { key: "끈기·책임감", kind: "강점", patterns: [/끝까지/, /마무리/, /포기하지/, /책임/], work: "장기 제휴 협상, 다단계 프로젝트 완수", letter: "시작한 일은 결과가 나올 때까지 끌고 가는 사람입니다.", interview: "맡은 프로젝트를 끝까지 완수한 경험을 수치와 함께 말할 수 있습니다.", comps: ["partnership", "leadership"], question: "끝까지 해낸 일 중 가장 어려웠던 순간은 언제였나요?" },
  { key: "관계 형성·친화력", kind: "강점", patterns: [/친해/, /사람들/, /관계/, /어울/, /소통/], work: "파트너사 관계 관리, 유관부서 협업", letter: "처음 만난 파트너와도 빠르게 신뢰를 쌓아 협업을 이끕니다.", interview: "CP·카드사 등 외부 파트너와 신뢰를 만든 구체 사례를 제시합니다.", comps: ["partnership", "communication", "negotiation"], question: "관계가 틀어진 파트너를 다시 설득한 경험이 있나요?" },
  { key: "호기심·실행력", kind: "강점", patterns: [/관심/, /새로운/, /궁금/, /시도/, /벌이/], work: "신규 사업 아이디어 발굴, 사이드 프로젝트", letter: "관심이 생기면 직접 만들어 보며 배웁니다.", interview: "개인 프로젝트로 새로운 기술을 익힌 경험을 연결합니다.", comps: ["newbiz", "ai"], question: "최근 스스로 시작한 새로운 시도는 무엇인가요?" },
  { key: "꼼꼼함·완벽주의", kind: "약점", patterns: [/완벽/, /꼼꼼/, /오래 걸/, /시간이 오래/], work: "정산·계약 검토처럼 정확도가 중요한 업무", risk: "마감이 촉박한 업무에서 속도가 늦어질 수 있음", improve: "작업 전에 '완료 기준'과 타임박스를 먼저 정하고, 80% 시점에 중간 공유하기 (앞으로 실천할 계획)", letter: "정확도를 지키되, 중간 공유로 속도를 맞추는 방식을 연습하고 있습니다.", interview: "완벽주의로 늦어졌던 경험 → 타임박스 도입 계획을 솔직하게 말합니다.", comps: ["finance"], question: "완벽주의 때문에 일정이 밀렸던 구체 사례가 있나요? 그때 결과는 어땠나요?" },
  { key: "멀티태스킹 과부하", kind: "약점", patterns: [/여러 개/, /한꺼번에/, /동시에/, /벌이는/], work: "다수 파트너·캠페인 병행 운영", risk: "우선순위가 흐려지고 일부 과제의 완성도가 떨어질 수 있음", improve: "주간 우선순위 3개만 공개 선언하고, 나머지는 백로그로 관리하기 (앞으로 실천할 계획)", letter: "관심사가 넓은 만큼, 주간 우선순위를 명확히 정해 집중하는 습관을 만들고 있습니다.", interview: "동시에 벌인 일 중 정리했던 경험과 기준을 말합니다.", comps: ["pm"], question: "동시에 진행하던 일 중 포기하거나 미룬 일은 무엇이었나요?" },
  { key: "신중함", kind: "약점", patterns: [/신중/, /걱정/, /망설/], work: "리스크 검토", risk: "결정이 늦어질 수 있음", improve: "결정 기한을 미리 정하기 (앞으로 실천할 계획)", letter: "신중하게 검토하되 결정 기한을 지킵니다.", interview: "리스크를 미리 발견했던 사례를 연결합니다.", comps: ["research"], question: "빠르게 결정해야 했던 상황에서 어떻게 했나요?" },
];

export interface PersonalityResult {
  strengths: Trait[];
  weaknesses: Trait[];
  projects: Record<string, Project[]>;
  questions: string[];
}

export function analyzePersonality(text: string, projects: Project[]): PersonalityResult {
  const hit = TRAITS.filter((t) => t.patterns.some((p) => p.test(text)));
  const proj: Record<string, Project[]> = {};
  for (const t of hit) proj[t.key] = projects.filter((p) => !p.archived && p.competencies.some((c) => t.comps.includes(c))).slice(0, 2);
  return {
    strengths: hit.filter((t) => t.kind === "강점"),
    weaknesses: hit.filter((t) => t.kind === "약점"),
    projects: proj,
    questions: hit.map((t) => t.question).concat(hit.length ? [] : ["최근 칭찬을 받았던 일과 아쉬웠던 일을 하나씩 적어 주실래요?"]),
  };
}
