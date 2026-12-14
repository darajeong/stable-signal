import type { AgentRun, AgentStep } from "@/types";

/** 화면 표시용 분석 실행 기록 생성 (시뮬레이션) */
export function makeAnalysisRun(args: { title: string; projectCount: number; companyName: string; hasJob: boolean; parsedReq: number; userName: string }): AgentRun {
  const id = `run_${Date.now().toString(36)}`;
  const s = (agent: AgentStep["agent"], label: string, doneLabel: string, durationMs: number, sources: string[], tools: AgentStep["tools"], artifact?: AgentStep["artifact"]): AgentStep => ({ id: `${id}-${agent}-${label}`, agent, label, doneLabel, status: "대기", durationMs, sources, tools, artifact });
  return {
    id, userId: "", title: args.title, decision: "ACTION", reasonCode: "ANALYSIS_COMPLETE", reason: "직무 분석과 적합도 비교를 완료했어요.", status: "완료",
    createdAt: new Date().toISOString(), evidenceRetries: 0, notified: false, simulated: true, outputs: [],
    steps: [
      s("Career Manager", "분석 계획 수립", "분석 계획을 세웠어요.", 900, ["입력한 공고"], [{ name: "plan.create", input: "jd_analysis", output: "5단계" }], { name: "plan.md", content: "1. 공고 구조화\n2. 직무 해석\n3. 기업 맥락 확인\n4. 경력 비교\n5. 결과 정리" }),
      s("Job Analyst", "채용공고 원문 확인", "채용공고 원문을 확인했어요.", 1500, [args.hasJob ? "채용공고 원문(Mock Adapter)" : "사용자 입력 JD"], [{ name: "jd.parse", input: "text", output: `필수 ${args.parsedReq}개 추출` }], { name: "job_diff.md", content: `필수요건 ${args.parsedReq}개 · 주요 업무 구조화` }),
      s("Company Researcher", "기업 자료 확인", "기업 사업보고서 자료를 확인했어요.", 1800, [`${args.companyName} 사업보고서(가상)`], [{ name: "dart.list_disclosures", input: args.companyName, output: "Mock" }], { name: "company.md", content: `${args.companyName} 사업 방향 요약` }),
      s("Career Matcher", `${args.userName}님의 프로젝트 ${args.projectCount}건 비교`, `프로젝트 ${args.projectCount}건을 비교했어요.`, 2200, ["프로젝트 보관함"], [{ name: "career.match", input: "requirements", output: "TOP5·제외 목록" }], { name: "matching.json", content: "{ ... }" }),
      s("Career Manager", "결과 정리", "결과를 정리했어요.", 700, ["중간 결과물"], [{ name: "report.compose", input: "all", output: "11개 탭" }]),
    ],
  };
}
