import { expect, it } from "vitest";
import { approve } from "@/features/agent/engine";
import { buildSeedState } from "@/features/agent/seed";
import { readReviewEvidence, reviseReviewDraft } from "@/features/agent/review";
import { FIXTURE_CLOCK } from "@/lib/schedule";

it.each(["lg-tvod", "samsung-gbs"])("검토에서 고친 %s 초안만 모의 발송 기록에 반영한다", jobId => {
  const state = buildSeedState("dara");
  const approval = state.approvals.find(item => item.jobId === jobId)!;
  const evidence = readReviewEvidence(state.runs.find(run => run.id === approval.runId));
  expect(evidence.lgEvidence?.projectId ?? evidence.strategyEvidence?.sources[0].projectId)
    .toBe(jobId === "lg-tvod" ? "p-data" : "p-sea");
  const lines = approval.diff!.map((row, index) => index === 0 ? "사용자가 검토한 문구" : row.after);
  const revised = reviseReviewDraft(approval, lines);
  expect(revised.diff?.[0]).toEqual({ ...approval.diff![0], after: lines[0] });
  expect(approval.diff?.[0].after).not.toBe(lines[0]);
  const result = approve({ ...state, approvals: state.approvals.map(item => item.id === approval.id ? revised : item) }, approval.id, FIXTURE_CLOCK);
  expect(result.ok).toBe(true);
  expect(result.state.outbox[0].body).toContain(lines[0]);
  expect(result.state.outbox[0].body).not.toContain(approval.diff![0].after);
});
