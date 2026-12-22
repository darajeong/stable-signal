import type { CareerDocument, JobRequirement } from "@/types";
import { latestVersion, type EngineState } from "@/features/agent/engine";
import { lgRevision } from "@/features/lg-tvod";
import { SAMSUNG_GBS } from "@/features/samsung-gbs";
import { JOBS } from "@/mocks/jobs";

type CareerState = Pick<EngineState, "userId" | "projects" | "knownVersions" | "jobVersions"> & { documents: CareerDocument[] };

export function careerComparison(state: CareerState) {
  const documents = state.documents.filter(doc => doc.userId === state.userId && doc.inUse);
  const projects = state.projects.filter(project => project.userId === state.userId && !project.archived);
  const usable = projects.map(project => ({ ...project, evidence: project.evidence.filter(id => documents.some(doc => doc.id === id)) }));

  return ["lg-tvod", SAMSUNG_GBS].flatMap(jobId => {
    const job = JOBS.find(item => item.id === jobId);
    const version = latestVersion(state, jobId);
    if (!job || !version) return [];
    const lg = lgRevision(version, usable, state.userId);
    const sql = version.required.find(row => row.competencies.includes("sql"));
    const research = version.required.find(row => row.competencies.includes("research"));
    const finance = version.required.find(row => row.competencies.includes("finance"));
    const strategy = version.required.find(row => row.competencies.includes("strategy"));
    const row = (requirement: JobRequirement | undefined, preferred: string | undefined, context: string, gap?: string) => {
      if (!requirement) return [];
      const eligible = usable.filter(project => project.role.trim() && project.evidence.length &&
        requirement.competencies.every(key => project.competencies.includes(key)));
      const project = eligible.find(item => item.id === preferred) ?? eligible[0];
      return [{ requirement, project, context,
        sources: documents.filter(doc => project?.evidence.includes(doc.id)),
        gap: gap ?? (project ? undefined : "이 요건을 직접 수행한 역할과 연결할 자료를 등록해 주세요."),
      }];
    };

    const rows = jobId === "lg-tvod" ? [
      ...row(sql, lg?.project.id, "구매 로그 추출, 세그먼트 정의, 실험 설계 경험을 SQL·데이터 분석 요건에 연결해요.",
        lg?.needsDuration ? "로그 집계 기간과 실무 경력 기간은 달라요. 데이터 분석 실무 2년을 입증할 다른 프로젝트와 기간을 확인해 주세요."
          : lg ? "18개월은 분석한 로그의 범위예요. 데이터 분석을 담당한 기간과 반복 수행 사례는 별도로 정리해 주세요." : undefined),
    ] : [
      ...row(research, "p-sea", "국가별 시장을 조사하고 진출 우선순위를 제안한 경험이에요."),
      ...row(finance, "p-kaist", "매출 구조와 단위경제를 비교한 분석 경험이에요.",
        "교육 과제는 분석 방법의 근거예요. 실제 사업 예산·손익 검토에 기여한 사례와 역할을 추가로 확인해 주세요."),
      ...row(strategy, undefined, "사업 기획 프로젝트는 전략 업무의 일부를 설명할 수 있어요.",
        "제휴·마케팅 경력 전체를 전략 경력으로 합산하지 않아요. 전략·신사업에 직접 참여한 기간과 의사결정 역할을 확인해 주세요."),
    ];
    return [{ job, version, rows }];
  });
}
