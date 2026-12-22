import { describe, expect, it } from "vitest";
import { compareDemoUsers } from "@/features/agent/user-comparison";
import { seoulDaysBetween } from "@/lib/schedule";

describe("동일 공고 데모 사용자 비교", () => {
  it.each([
    ["lg-tvod", "MATERIAL_CHANGE", "경력기술서 수정안", ["p-data"]],
    ["samsung-gbs", "DEADLINE_EXTENDED", "지원 전략서", ["p-sea", "p-kaist"]],
  ] as const)("%s 변경과 마감 알림을 독립적으로 비교한다", (jobId, reason, kind, projects) => {
    const { before, after, deadlineDay, rows } = compareDemoUsers(jobId);
    expect([before.version, after.version]).toEqual([1, 2]);
    expect(seoulDaysBetween(deadlineDay, after.deadline)).toBe(3);
    expect(rows.map(({ user }) => user.backendId)).toEqual(["U1", "U2", "U3", "U4"]);
    expect(rows.map(({ run }) => run.decision)).toEqual(["ACTION", "SILENT", "SILENT", "HOLD"]);
    expect(rows.map(({ run }) => run.reasonCode)).toEqual([reason, "ALREADY_APPLIED", "APPLICATION_WITHDRAWN", "INSUFFICIENT_EVIDENCE"]);
    expect(rows.map(({ deadlineRun }) => deadlineRun.notified)).toEqual([true, false, false, true]);
    expect(rows.map(({ approval }) => approval?.kind)).toEqual([kind, undefined, undefined, undefined]);
    expect(rows[0].evidence.map(({ projectId }) => projectId)).toEqual(projects);
    expect(rows[0].evidence.every(({ documents }) => documents.length > 0)).toBe(true);
    expect(rows.slice(1).every(({ evidence }) => evidence.length === 0)).toBe(true);
  });
});
