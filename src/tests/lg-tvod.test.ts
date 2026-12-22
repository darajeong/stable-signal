import { describe, expect, it } from "vitest";
import { makeEvent, processEvent } from "@/features/agent/engine";
import { emptyEngineState } from "@/features/agent/seed";
import { matchJob } from "@/features/analysis";
import { buildBaseResumeHtml, generateChanges, htmlToBlocks } from "@/features/resume";
import { correctLgPosting, JOBS, LG_ANALYSIS_ID } from "@/mocks/jobs";
import { DOCUMENTS } from "@/mocks/users";

const job = JOBS.find(j => j.id === "lg-tvod")!;
const [v1, v2] = job.versions;
const updated = () => makeEvent("dara", "JOB_UPDATED", job.id, 2);

describe("LG전자 TVOD 시연", () => {
  it("기존 지원 건에서 SQL 관련 우대 요건이 필수로 이동하고 수정안과 출처가 일치한다", () => {
    const initial = emptyEngineState("dara");
    const app = initial.applications.find(a => a.jobId === job.id)!;
    expect(app).toMatchObject({ stage: "지원 준비", jobVersion: 1 });
    expect(v1.preferred.some(r => r.text.includes("SQL"))).toBe(true);
    expect(v2.preferred.some(r => r.text.includes("SQL"))).toBe(false);
    const req = v2.required.find(r => r.id === LG_ANALYSIS_ID)!;
    expect(v2.changeNote).toContain(req.text);
    const { state, approval, run } = processEvent(initial, updated());
    expect(approval).toMatchObject({ applicationId: app.id, jobVersion: 2, kind: "경력기술서 수정안", status: "대기" });
    const artifact = run.steps.find(s => s.artifact?.name === "matching.json")!.artifact!;
    const proof = JSON.parse(artifact.content).lgEvidence;
    expect(proof).toMatchObject({ versionId: v2.id, requirement: req, projectId: "p-data" });
    expect(proof.documentIds).toEqual(["doc-resume", "doc-portfolio"]);
    for (const id of proof.documentIds) expect(DOCUMENTS.some(d => d.id === id && d.userId === "dara")).toBe(true);
    const { projects, profile, userId } = state;
    const match = matchJob({ userId, projects, profile, jobId: job.id, roleKey: job.roleKey, version: v2 });
    const blocks = htmlToBlocks(buildBaseResumeHtml(profile, "정다라", projects));
    const changes = generateChanges({ blocks, job, projects, match });
    expect(changes).toContainEqual(expect.objectContaining({
      after: approval!.diff![0].after, jdQuote: req.text, evidence: { projectId: proof.projectId, text: proof.quote },
    }));
    expect(approval!.outbox!.body).toContain(proof.quote);
    expect(processEvent(state, updated()).decision).toBe("SILENT");
  });

  it("정정 시 이전 요청을 무효화하고 2년 경력 확인을 명시한다", () => {
    const first = processEvent(emptyEngineState("dara"), updated());
    const version = correctLgPosting(v2);
    expect(version.deadline).toBe(v2.deadline);
    const event = makeEvent("dara", "JOB_UPDATED", job.id, 3, { version });
    const result = processEvent(first.state, event);
    expect(result.invalidated).toContain(first.approval!.id);
    expect(result.approval?.outbox?.body).toContain("2년 충족 여부는 별도 확인");
    expect(result.state.outbox).toHaveLength(0);
    expect(v2.required.find(r => r.id === LG_ANALYSIS_ID)?.text).not.toContain("2년");
  });

  it("직접 분석한 프로젝트가 보관 처리되면 다른 프로젝트의 SQL 태그만으로는 수정안을 만들지 않는다", () => {
    const state = emptyEngineState("dara");
    state.projects.find(p => p.id === "p-data")!.archived = true;
    const result = processEvent(state, updated());
    expect(result.decision).toBe("HOLD");
    expect(result.state.approvals).toHaveLength(0);
  });
});
