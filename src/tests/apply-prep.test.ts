import { describe, expect, it } from "vitest";
import type { UserData } from "@/stores/data";
import { applicationFor, newApplication, prepFor, seenKey } from "@/features/apply-prep";
import { PROFILES, PROJECTS } from "@/mocks/users";
import { buildSeedState } from "@/features/agent/seed";
import { latestVersion } from "@/features/agent/engine";

const JOB = "samsung-gbs";
const base = (extra: Partial<UserData> = {}) => ({
  ...buildSeedState("dara"), userId: "dara", projects: PROJECTS.filter((p) => p.userId === "dara"), profile: PROFILES.dara,
  coverLetters: [], resumes: [], practice: [], favoriteCompanies: [], favoriteJobs: [], jobHistory: [], prepSeen: {}, applications: [], ...extra,
}) as unknown as UserData;
const letter = { id: "c", companyId: "samsung", question: "q", limit: 800, text: "시장을 숫자로 읽습니다.", updatedAt: "" };
const resume = { id: "r", userId: "dara", title: "t", kind: "경력기술서", jobId: JOB, html: "", updatedAt: "", versions: [] } as unknown as UserData["resumes"][number];

describe("지원 관리 ↔ 준비 흐름", () => {
  it("아무것도 안 했으면 0/4, 다음 할 일은 공고 분석, 지원 건·제안 없음", () => {
    const p = prepFor(base(), JOB)!;
    expect(p.doneCount).toBe(0);
    expect(p.next?.key).toBe("job");
    expect(p.app).toBeUndefined();
    expect(p.suggestion).toBeUndefined();
    expect(prepFor(base(), "nope")).toBeUndefined();
  });

  it("본 기록·지원서·모의 면접이 단계 완료로 이어진다 (모두 실제 값)", () => {
    const d = base({
      prepSeen: { [seenKey("job", JOB)]: "x", [seenKey("company", JOB)]: "x" },
      coverLetters: [letter], resumes: [resume],
      practice: [{ id: "p", at: "2026-12-20T00:00:00Z", jobId: JOB, type: "혼합", interviewer: "", difficulty: "", items: [], total: 74 }],
    });
    const p = prepFor(d, JOB)!;
    expect(p.steps.map((s) => s.state)).toEqual(["done", "done", "done", "done"]);
    expect(p.doneCount).toBe(4);
    expect(p.next).toBeUndefined();
    expect(p.steps[2].detail).toBe("자기소개서 1문항 · 경력기술서 있음");
    expect(p.steps[3].detail).toBe("모의 면접 1회 · 최근 74점");
    expect(p.steps.every((s) => s.href.includes(JOB) || s.href.includes("samsung"))).toBe(true);
  });

  it("자기소개서만 있으면 지원서는 '진행 중', 관심 기업 단계면 '지원 준비'로 바꾸자고 제안만 한다", () => {
    const d0 = base({ coverLetters: [letter] });
    const app = newApplication(base(), JOB)!; // 지원서 없을 때 추가 → 관심 기업
    expect(app.stage).toBe("관심 기업");
    const p = prepFor({ ...d0, applications: [app] } as UserData, JOB)!;
    expect(p.steps[2].state).toBe("partial");
    expect(p.suggestion).toEqual(expect.objectContaining({ kind: "stage", to: "지원 준비" }));
    expect(p.app?.stage).toBe("관심 기업"); // 자동으로 바꾸지 않는다
  });

  it("지원서를 이미 쓰고 있으면 '지원 준비'로 추가되고, 둘 다 있으면 '지원 완료'를 제안한다", () => {
    const d = base({ coverLetters: [letter], resumes: [resume] });
    const app = newApplication(d, JOB, "준비 흐름에서 추가")!;
    expect(app.stage).toBe("지원 준비");
    expect(app.history[0].note).toBe("준비 흐름에서 추가");
    expect(app.jobVersion).toBe(latestVersion(d, JOB).version);
    const p = prepFor({ ...d, applications: [app] } as UserData, JOB)!;
    expect(p.suggestion).toEqual(expect.objectContaining({ kind: "stage", to: "지원 완료" }));
  });

  it("공고가 지원 건보다 새 버전이면 공고 분석이 '진행 중'이 되고 바뀐 공고부터 보라고 한다", () => {
    const d = base({ prepSeen: { [seenKey("job", JOB)]: "x" } });
    const v = latestVersion(d, JOB).version;
    const app = { ...newApplication(d, JOB)!, jobVersion: v - 1, stage: "지원 준비" as const };
    const p = prepFor({ ...d, applications: [app] } as UserData, JOB)!;
    if (v > 1) {
      expect(p.steps[0].state).toBe("partial");
      expect(p.steps[0].warn).toContain(`v${v}`);
      expect(p.suggestion).toEqual(expect.objectContaining({ kind: "link" }));
    }
  });

  it("면접 단계인데 연습 기록이 없으면 맞춤 모의 면접을 권하고, 닫힌 지원 건에는 제안하지 않는다", () => {
    const app = { ...newApplication(base(), JOB)!, stage: "서류 합격" as const };
    const p = prepFor(base({ applications: [app] }), JOB)!;
    expect(p.suggestion).toEqual(expect.objectContaining({ kind: "link", label: "맞춤 모의 면접" }));
    const closed = { ...app, stage: "불합격" as const };
    expect(prepFor(base({ applications: [closed] }), JOB)!.suggestion).toBeUndefined();
  });

  it("같은 공고 지원 건이 여럿이면 진행 중인 건을 고른다", () => {
    const a = newApplication(base(), JOB)!;
    const old = { ...a, id: "old", stage: "불합격" as const };
    const now = { ...a, id: "now", stage: "지원 준비" as const };
    expect(applicationFor(base({ applications: [old, now] }), JOB)?.id).toBe("now");
  });
});

describe("관심 공고", () => {
  it("관심 공고로 저장만 해도 공고 분석은 된 것으로 본다", () => {
    const d = { ...buildSeedState("dara"), userId: "dara", coverLetters: [], resumes: [], practice: [], favoriteCompanies: [], favoriteJobs: [JOB], jobHistory: [], applications: [] } as unknown as UserData;
    const p = prepFor(d, JOB)!;
    expect(p.steps[0]).toEqual(expect.objectContaining({ state: "done", detail: "관심 공고로 저장함" }));
    expect(p.next?.key).toBe("company");
  });
});

describe("이미 제출한 지원 건", () => {
  it("지원 완료 이후 단계면 공고 분석·지원서는 끝난 것으로 보고, 다음 할 일은 기업 분석·면접에서 고른다", () => {
    const d = { ...buildSeedState("dara"), userId: "dara", coverLetters: [], resumes: [], practice: [], favoriteCompanies: [], favoriteJobs: [], jobHistory: [], prepSeen: {} } as unknown as UserData;
    const app = { ...newApplication({ ...d, applications: [] } as UserData, JOB)!, stage: "불합격" as const };
    app.history = [...app.history, { at: "x", from: "관심 기업", to: "지원 완료" }, { at: "y", from: "지원 완료", to: "불합격" }];
    const p = prepFor({ ...d, applications: [app] } as UserData, JOB)!;
    expect(p.steps[0].state).toBe("done");
    expect(p.steps[0].detail).toMatch(/공고로 지원함$/);
    expect(p.steps[2]).toEqual(expect.objectContaining({ state: "done", detail: "제출함" }));
    expect(p.next?.key).toBe("company");
  });
});
