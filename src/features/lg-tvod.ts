import { LG_ANALYSIS_ID, LG_CORRECTED_TEXT } from "@/mocks/jobs";
import type { JobVersion, Project } from "@/types";

/** LG 시연의 지원서와 승인 요청에서 같은 원문·프로젝트를 인용한다. */
export function lgRevision(version: JobVersion, projects: Project[], userId: string) {
  const requirement = version.required.find(r => r.id === LG_ANALYSIS_ID);
  if (version.jobId !== "lg-tvod" || !requirement) return;
  const project = projects.find(p => p.userId === userId && p.id === "p-data" &&
    !p.archived && p.evidence.length && p.role && p.process.includes("SQL"));
  if (!project) return;

  const needsDuration = requirement.text === LG_CORRECTED_TEXT;
  const skill = "데이터 기반 제휴마케팅 (SQL·세그먼트 분석)";
  const evidence = [project.process, project.outcome].filter(Boolean).join(" · ");
  const reason = needsDuration
    ? "SQL 활용 사례를 앞에 배치했습니다. 구매 로그의 집계 기간은 근무 기간과 다르므로 실무 경력 2년 충족 여부는 별도 확인이 필요합니다."
    : "데이터 분석이 필수 요건으로 바뀌어 SQL로 구매 로그를 직접 분석한 경험을 앞에 배치했습니다.";
  return { requirement, project, skill, evidence, reason, needsDuration };
}
