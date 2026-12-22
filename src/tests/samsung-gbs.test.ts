import { describe, expect, it } from "vitest";
import { approve, makeEvent, processEvent } from "@/features/agent/engine";
import { samsungInitialState } from "@/features/agent/scenarios";
import { buildSeedState } from "@/features/agent/seed";
import { SAMSUNG_GBS, samsungStrategy } from "@/features/samsung-gbs";
import { JOBS, extendSamsungDeadline } from "@/mocks/jobs";
import { CALENDAR, DOCUMENTS } from "@/mocks/users";
import { useData } from "@/stores/data";

const [v1, v2] = JOBS.find(j => j.id === SAMSUNG_GBS)!.versions;
const first = () => processEvent(samsungInitialState(), makeEvent("dara", "JOB_CREATED", SAMSUNG_GBS, 1));

describe("삼성전자 글로벌 사업 전략", () => {
  it("신규 공고에서는 연장 전 마감만 사용하고 같은 버전의 재게시를 무시한다", () => {
    const { state, approval, reasonCode } = first();
    expect(reasonCode).toBe("NEW_RELEVANT_POSTING");
    expect(approval?.outbox?.body).toContain(v1.deadline.slice(0, 10));
    expect(approval?.outbox?.body).not.toContain(v2.deadline.slice(0, 10));
    for (const type of ["JOB_CREATED", "JOB_UPDATED"] as const) {
      const duplicate = processEvent(state, makeEvent("dara", type, SAMSUNG_GBS, 1));
      expect(duplicate.decision).toBe("SILENT");
      expect(duplicate.state.approvals).toEqual(state.approvals);
      expect(duplicate.state.notifications).toEqual(state.notifications);
    }
  });

  it("7일 연장 후 기존 요청은 무효화하고 새 전략서와 근거만 모의 발송한다", () => {
    const old = first();
    const { state, approval, run, reasonCode } = processEvent(old.state,
      makeEvent("dara", "JOB_UPDATED", SAMSUNG_GBS, 2, { version: v2 }));
    expect(Date.parse(v2.deadline) - Date.parse(v1.deadline)).toBe(7 * 86400000);
    expect(reasonCode).toBe("DEADLINE_EXTENDED");
    expect(approval?.kind).toBe("지원 전략서");
    expect(approval?.diff?.[0]).toEqual({ field: "지원 마감", before: v1.deadline.slice(0, 10), after: v2.deadline.slice(0, 10) });
    expect(approval?.diff?.[1].after).toContain(v1.deadline.slice(0, 10));
    expect(approve(state, old.approval!.id).ok).toBe(false);
    expect(state.outbox).toHaveLength(0);
    const result = approve(state, approval!.id);
    expect(result.state.outbox).toHaveLength(1);
    const body = result.state.outbox[0].body;
    const file = (name: string) => run.steps.find(s => s.artifact?.name === name)!.artifact!.content;
    const sources = JSON.parse(file("matching.json")).strategyEvidence.sources;
    expect(sources.map((s: {projectId: string}) => s.projectId)).toEqual(["p-sea", "p-kaist"]);
    for (const source of sources) {
      expect(body).toContain(source.quote);
      expect(file("strategy.md")).toContain(source.quote);
      expect(DOCUMENTS.some(d => d.userId === "dara" && source.documentIds.includes(d.id))).toBe(true);
    }
  });

  it("다른 사용자의 프로젝트를 인용하지 않는다", () => {
    const s = samsungStrategy(v2, v1, first().state.projects, "seoyun");
    expect(s.sources).toHaveLength(0);
    expect(s.body).not.toContain("동남아 OTT");
  });

  it("홈의 마감과 전략서, 추가 정정 뒤의 캘린더가 일치한다", () => {
    const seed = buildSeedState("dara");
    const app = seed.applications.find(a => a.jobId === SAMSUNG_GBS)!;
    expect(CALENDAR.find(c => c.applicationId === app.id)?.date).toBe(v2.deadline.slice(0, 10));
    expect(seed.approvals.find(a => a.applicationId === app.id)?.kind).toBe("지원 전략서");
    useData.getState().login("dara", true);
    const version = extendSamsungDeadline({ ...v2, id: "samsung-gbs-v3", version: 3 });
    useData.getState().ingest(makeEvent("dara", "JOB_UPDATED", SAMSUNG_GBS, 3, { version }));
    const data = useData.getState().byUser.dara;
    expect(data.applications.find(a => a.id === app.id)?.deadline).toBe(version.deadline);
    expect(data.calendar.filter(c => c.applicationId === app.id).map(c => c.date)).toEqual([version.deadline.slice(0, 10)]);
  });
});
