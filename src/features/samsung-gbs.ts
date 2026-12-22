import type { ApprovalRequest, JobVersion, Project } from "@/types";

export const SAMSUNG_GBS = "samsung-gbs";

function schedule(version: JobVersion) {
  const due = new Date(version.deadline);
  const day = (offset: number) => new Date(due.getTime() - offset * 86400000).toISOString().slice(0, 10);
  return [day(7), day(3), day(0)];
}

/** 공고 원문과 사용자 프로젝트를 바탕으로 만드는 시연용 지원 전략서. */
export function samsungStrategy(current: JobVersion, previous: JobVersion | undefined, projects: Project[], userId: string) {
  const [draft, review, deadline] = schedule(current);
  const before = previous ? schedule(previous) : [];
  const diff: NonNullable<ApprovalRequest["diff"]> = [
    { field: "지원 마감", before: before[2] ?? "신규 공고", after: deadline },
    { field: "D-7 · 초안", before: before[0] ?? "—", after: `${draft} · 해외 시장 선정 기준과 진출 우선순위 정리` },
    { field: "D-3 · 검토", before: before[1] ?? "—", after: `${review} · 사업성 비교 수치와 제출 서류 점검` },
  ];
  const sources = [];
  for (const [key, id] of [["research", "p-sea"], ["finance", "p-kaist"]] as const) {
    const req = current.required.find(r => r.competencies.includes(key));
    if (!req) continue;
    const project = projects.find(p => p.userId === userId && p.id === id && !p.archived &&
      p.competencies.includes(key) && p.evidence.length && p.process && p.role);
    if (!project) {
      diff.push({ field: req.text, before: "—", after: "직접 수행한 프로젝트와 근거 자료를 확인해 주세요." });
      continue;
    }
    sources.push({ requirement: req.text, projectId: project.id, documentIds: project.evidence, quote: project.process });
    diff.push({ field: req.text, before: project.name, after: `${project.process} · ${project.outcome}` });
  }
  const years = current.required.find(r => r.competencies.includes("strategy"));
  if (years) diff.push({ field: "경력 확인", before: years.text, after: "전체 경력 중 전략·신사업 업무를 직접 맡은 기간을 확인해 주세요." });
  const body = diff.map(d => `${d.field}: ${d.before} → ${d.after}`).join("\n");
  return { diff, sources, body };
}
