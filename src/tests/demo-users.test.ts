import { describe, expect, it } from "vitest";
import { USERS } from "@/mocks/users";
import { useData } from "@/stores/data";
import { makeEvent } from "@/features/agent/engine";

const store = useData.getState;
const current = () => store().byUser[store().currentUserId];

describe("네 데모 사용자", () => {
  it.each([
    ["dara", "U1", "ACTION", ""],
    ["hyungjun", "U2", "SILENT", "ALREADY_APPLIED"],
    ["jihoon", "U3", "SILENT", "APPLICATION_WITHDRAWN"],
    ["seoyun", "U4", "HOLD", "INSUFFICIENT_EVIDENCE"],
  ])("%s의 자료와 두 공고 v2 판단을 연결한다", (id, backendId, decision, reasonCode) => {
    const user = USERS.find(u => u.id === id)!;
    expect(user).toMatchObject({ backendId, expectedDecision: decision });
    store().login(id, true);
    store().resetUser();
    const d = current();
    expect(d.projects.length).toBeGreaterThan(0);
    for (const item of [d.profile, ...d.projects, ...d.documents, ...d.applications, ...d.resumes, ...d.notifications, ...d.approvals, ...d.runs]) {
      expect(item.userId).toBe(id);
    }
    expect(d.resumes[0].html).toContain(user.name);
    if (id !== "dara") expect(d.resumes[0].html).not.toMatch(/KAIST|스트림온|6년 차 마케터/);
    for (const jobId of ["lg-tvod", "samsung-gbs"]) {
      const run = d.runs.find(r => r.jobId === jobId && r.reasonCode !== "DUPLICATE_EVENT" && r.decision === decision);
      expect(run, jobId).toBeDefined();
      if (reasonCode) expect(run?.reasonCode).toBe(reasonCode);
      if (decision === "SILENT") expect(run?.notified).toBe(false);
      expect(d.approvals.some(a => a.jobId === jobId)).toBe(decision === "ACTION");
    }
  });

  it("전환 후 늦은 응답과 개별 초기화가 다른 사용자의 자료를 바꾸지 않는다", () => {
    store().login("dara", true);
    const update = store().update;
    update(() => ({ personalityInput: "다라 메모" }));
    const dara = current();
    store().switchUser("jihoon");
    update(() => ({ personalityInput: "뒤늦은 응답" }));
    expect(current().personalityInput).toBe("");
    expect(store().ingest(makeEvent("jihoon", "JOB_CREATED", "lg-tvod", 2)).reasonCode).toBe("APPLICATION_WITHDRAWN");
    const beforeReset = store().update;
    beforeReset(() => ({ personalityInput: "지훈 메모" }));
    store().resetUser();
    beforeReset(() => ({ personalityInput: "초기화 전 응답" }));
    expect(current().personalityInput).toBe("");
    store().switchUser("dara");
    expect(current()).toEqual(dara);
    store().resetUser("jihoon");
    expect(current()).toEqual(dara);
  });
});
