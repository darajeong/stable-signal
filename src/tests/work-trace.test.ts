import { expect, it } from "vitest";
import { buildSeedState } from "@/features/agent/seed";

it.each([
  ["lg-tvod", "resume_diff.md", "p-data"],
  ["samsung-gbs", "strategy.md", "p-sea"],
])("%s에서 근거, 초안과 검증 결과가 같은 실행에 기록된다", (jobId, resultFile, projectId) => {
  const state = buildSeedState("dara");
  const approval = state.approvals.find(item => item.jobId === jobId)!;
  const run = state.runs.find(item => item.id === approval.runId)!;
  const files = run.steps.flatMap(step => step.artifact ? [step.artifact] : []);
  expect(run.simulated).toBe(true);
  expect(run.approvalId).toBe(approval.id);
  expect(files.map(file => file.name)).toEqual(expect.arrayContaining(
    ["plan.md", "job_diff.md", "matching.json", resultFile, "validation.md"],
  ));
  expect(files.find(file => file.name === "matching.json")?.content).toContain(projectId);
  expect(files.find(file => file.name === "validation.md")?.content).toContain(`${projectId} 자료 참조 일치`);
  expect(files.find(file => file.name === resultFile)?.content).toContain(approval.diff?.[0].after);
});
