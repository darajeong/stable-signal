/**
 * 추천 직무: 적용한 프로젝트의 역량으로 직무 후보별 적합도를 계산한다.
 * MY 커리어 › 추천 직무, 공고 검색의 '내 추천 직무만' 칩, 내 경험의 'AI가 방금 읽었어요' 카드가 같이 쓴다.
 */
import type { CompetencyKey, Project, RoleKey } from "@/types";
import { ROLES } from "@/mocks/roles";
import { JOBS } from "@/mocks/jobs";

export const CANDIDATES: { title: string; role: RoleKey; extra: Partial<Record<CompetencyKey, number>>; prep: string[] }[] = [
  { title: "AI 전략 컨설턴트", role: "ai-strategy", extra: { consulting: 0.6 }, prep: ["LLM·에이전트 아키텍처 기초 학습", "AI 도입 ROI 산정 사례 정리", "컨설팅 프레임워크(가설→검증) 연습"] },
  { title: "AX 기획자", role: "ax-consulting", extra: {}, prep: ["사내 업무 진단 사례 1건 작성", "PoC 결과 보고서 템플릿 익히기"] },
  { title: "Business Intelligence Analyst", role: "data-analyst", extra: { visualization: 1 }, prep: ["SQL 고급(윈도 함수) 연습", "대시보드 포트폴리오 공개"] },
  { title: "Customer Insight Analyst", role: "customer-insight", extra: {}, prep: ["VOC 텍스트 분석 프로젝트 확장", "리서치 설계 방법론 학습"] },
  { title: "AI Product Manager", role: "pm", extra: { ai: 0.8 }, prep: ["AI 에이전트 프로젝트의 지표 정의 보완", "PRD 작성 샘플 1건"] },
  { title: "플랫폼 사업개발", role: "platform-bd", extra: {}, prep: ["딜 구조·Term Sheet 사례 정리", "파트너 손익 시뮬레이션 시트 작성"] },
  { title: "데이터 기반 마케팅", role: "digital-mkt", extra: { data: 0.6 }, prep: ["GA4 어트리뷰션 실습", "퍼포먼스 캠페인 A/B 결과 정리"] },
];


export function recommendRoles(projects: Project[], primaryGoal?: string) {
  const d = { projects };
  return CANDIDATES.map((c) => {
    const w = { ...ROLES[c.role].weights, ...c.extra };
    const entries = Object.entries(w) as [CompetencyKey, number][];
    const total = entries.reduce((a, [, v]) => a + v, 0);
    let have = 0;
    const gaps: CompetencyKey[] = [];
    const related = new Map<string, number>();
    for (const [k, v] of entries) {
      const ps = d.projects.filter((p) => !p.archived && p.competencies.includes(k));
      if (ps.length) { const proof = ps.filter((p) => p.evidence.length && p.quantitative.length).length; have += v * Math.min(1, (proof + ps.length * 0.3) / 4); ps.forEach((p) => related.set(p.id, (related.get(p.id) ?? 0) + v)); } else gaps.push(k);
    }
    const projects = [...related.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => d.projects.find((p) => p.id === id)!);
    const jobs = JOBS.filter((j) => j.roleKey === c.role).slice(0, 3);
    const name = ROLES[c.role].name;
    const goal = primaryGoal?.trim();
    const goalAligned = !!goal && (goal.includes(name) || name.includes(goal));
    return { ...c, goalAligned, fit: Math.round((have / total) * 100), gaps, projects, jobs };
  }).sort((a, b) => Number(b.goalAligned && b.fit > 0) - Number(a.goalAligned && a.fit > 0) || b.fit - a.fit);
}
export type RoleRec = ReturnType<typeof recommendRoles>[number];

/** 추천 상위 n개 직무 (적합도 0보다 큰 것만) */
export function topRecommended(projects: Project[], n = 3, primaryGoal?: string) {
  return recommendRoles(projects, primaryGoal).filter((r) => r.fit > 0).slice(0, n);
}
