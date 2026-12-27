import { describe, expect, it } from "vitest";
import { approve, makeEvent, processEvent } from "@/features/agent/engine";
import { buildSeedState } from "@/features/agent/seed";
import { analyzeConsistency, applySignalEffect, extractValues, moveProjectFirst, projectOrder, toSnapshots } from "@/features/agent/signals";
import { buildBaseResumeHtml } from "@/features/resume";
import { PROFILES, PROJECTS } from "@/mocks/users";
import { DISCLOSURES } from "@/mocks/disclosures";
import { JOBS } from "@/mocks/jobs";
import type { Resume } from "@/types";

const dara = () => buildSeedState("dara");
const jobV = (id: string) => JOBS.find((j) => j.id === id)!.currentVersion;
const resumesFor = (userId: string): Resume[] => {
  const html = buildBaseResumeHtml(PROFILES[userId], "정다라", PROJECTS.filter((p) => p.userId === userId));
  const now = new Date().toISOString();
  const mk = (id: string, title: string, h: string, jobId?: string): Resume => ({ id, userId, title, kind: "경력기술서", jobId, html: h, updatedAt: now, versions: [] });
  return [mk(`resume-${userId}-master`, "마스터 경력기술서", html), mk(`resume-${userId}-lg`, "LG전자 경력기술서", html, "lg-tvod"), mk(`resume-${userId}-toss`, "토스 PM 경력기술서", html.replace("TVOD 매출 +38%", "TVOD 매출 +45%"), "toss-pm")];
};

describe("사건 2 · 재도전", () => {
  it("불합격한 회사의 다른 직무 → ACTION, 승인하면 관심 공고로 등록", () => {
    const s = dara();
    const r = processEvent(s, makeEvent("dara", "JOB_CREATED", "coupang-customer-insight", jobV("coupang-customer-insight")));
    expect(r.decision).toBe("ACTION");
    expect(r.reasonCode).toBe("RETRY_NEW_ROLE");
    expect(r.approval?.kind).toBe("재도전 전략서");
    expect(r.approval?.signal?.type).toBe("retry");
    const a = approve(r.state, r.approval!.id);
    expect(a.ok).toBe(true);
    const eff = applySignalEffect({ approval: a.state.approvals.find((x) => x.id === r.approval!.id)!, applications: r.state.applications, resumes: [], projects: r.state.projects, userId: "dara", nowIso: new Date().toISOString() });
    expect(eff?.applications?.some((x) => x.jobId === "coupang-customer-insight" && x.retryOf?.prevJobId === "coupang-crm-mkt")).toBe(true);
  });
  it("철회 사유 기록이 없으면 HOLD", () => {
    const r = processEvent(dara(), makeEvent("dara", "JOB_CREATED", "hyundai-data-analyst", jobV("hyundai-data-analyst")));
    expect(r.decision).toBe("HOLD");
    expect(r.reasonCode).toBe("RETRY_REASON_MISSING");
  });
  it("같은 유형의 직무면 SILENT, 다른 유형이면 ACTION", () => {
    const base = dara();
    const closed = (jobId: string) => ({ ...base, processedKeys: [], applications: [...base.applications.filter((a) => a.companyId !== "skhynix"), { ...base.applications[0], id: "app-x", jobId, companyId: "skhynix", stage: "불합격" as const, outcome: { reason: "직무 경험 근거 부족" } }] });
    // 지난번: SK하이닉스 시장 데이터 분석(data-analyst) → 새 공고: AI 솔루션 사업기획(ai-strategy)
    expect(processEvent(closed("skhynix-data-analyst"), makeEvent("dara", "JOB_CREATED", "skhynix-ai-strategy", jobV("skhynix-ai-strategy"))).reasonCode).toBe("RETRY_NEW_ROLE");
    // 지난번: (같은 회사) data-analyst 유형 → 새 공고: 같은 data-analyst 유형
    expect(processEvent(closed("toss-data-analyst"), makeEvent("dara", "JOB_CREATED", "skhynix-data-analyst", jobV("skhynix-data-analyst"))).reasonCode).toBe("RETRY_SAME_ROLE");
  });
});

describe("사건 4 · 새 공시", () => {
  it("지원 직무와 관련된 공시 → ACTION, 정정 공시 → HOLD, 무관 → SILENT, 같은 공시 재전송 → SILENT", () => {
    const s = dara();
    const rel = DISCLOSURES.find((d) => d.id === "dis-lg-x0")!;
    const r1 = processEvent(s, makeEvent("dara", "DISCLOSURE_FILED", "", 0, { disclosureId: rel.id }));
    expect(r1.decision).toBe("ACTION");
    expect(r1.approval?.kind).toBe("면접 포인트");
    const r2 = processEvent(r1.state, makeEvent("dara", "DISCLOSURE_FILED", "", 0, { disclosureId: rel.id }));
    expect(r2.reasonCode).toBe("SIGNAL_DUPLICATE");
    expect(r2.state.approvals.length).toBe(r1.state.approvals.length);
    expect(r2.state.notifications.length).toBe(r1.state.notifications.length);
    const r3 = processEvent(s, makeEvent("dara", "DISCLOSURE_FILED", "", 0, { disclosureId: "dis-lg-x1" }));
    expect(r3.decision).toBe("HOLD");
    const r4 = processEvent(s, makeEvent("dara", "DISCLOSURE_FILED", "", 0, { disclosureId: "dis-samsung-x0" }));
    expect(r4.decision).toBe("SILENT");
    expect(r4.state.notifications.length).toBe(s.notifications.length);
  });
});

describe("사건 6 · 일관성 경보", () => {
  it("수치 추출", () => {
    expect(extractValues("TVOD 매출 +38% (전년 동기 대비), 신규 구매자 2.1만 명")).toEqual(["+38%", "2.1만명"]);
  });
  it("지원서끼리 수치가 다르면 원본 기준 문장을 추천", () => {
    const rs = resumesFor("dara");
    const items = analyzeConsistency(toSnapshots(rs), "resume-dara-lg", PROJECTS.filter((p) => p.userId === "dara"));
    expect(items.length).toBe(1);
    expect(items[0].recommendedLine).toContain("+38%");
    expect(items[0].entries.map((e) => e.values.join())).toEqual(expect.arrayContaining(["+38%", "+45%"]));
  });
  it("ACTION → 승인하면 모든 지원서가 같은 수치가 되고, 다시 저장하면 SILENT", () => {
    const s = dara();
    const rs = resumesFor("dara");
    const r = processEvent(s, makeEvent("dara", "RESUME_SAVED", "lg-tvod", 0, { resumeId: "resume-dara-lg", resumes: toSnapshots(rs) }));
    expect(r.decision).toBe("ACTION");
    const a = approve(r.state, r.approval!.id);
    const eff = applySignalEffect({ approval: a.state.approvals.find((x) => x.id === r.approval!.id)!, applications: [], resumes: rs, projects: s.projects, userId: "dara", nowIso: new Date().toISOString() });
    expect(eff?.resumes?.every((x) => !x.html.includes("+45%"))).toBe(true);
    const r2 = processEvent(r.state, makeEvent("dara", "RESUME_SAVED", "lg-tvod", 0, { resumeId: "resume-dara-lg", resumes: toSnapshots(eff!.resumes!) }));
    expect(r2.reasonCode).toBe("CONSISTENCY_OK");
  });
  it("핵심성과를 여러 줄로 적은 문서도 비교하고, 문서마다 쓰던 모양대로 고친다", () => {
    const s = dara(), rs = resumesFor("dara"), ott = s.projects.find((p) => p.id === "p-ott")!;
    const rows = (metric: string) => `<p>2. 핵심성과</p><ul><li><p>제휴 구조를 바꿔 TVOD 매출 ${metric} (전년 동기 대비)</p></li><li><p>신규 구매자 2.1만 명</p></li></ul><p>3. 담당 역할</p><ul><li><p>제휴 구조 설계</p></li></ul>`;
    const written = (r: (typeof rs)[number], metric: string) => ({ ...r, html: `<h1>가상인</h1><h2>Project Experience</h2><h3>${ott.name}</h3><p>1. 기간: 2024.01</p>${rows(metric)}` });
    const docs = [written(rs[0], "+45%"), written(rs[1], "+38%"), rs[2]];
    const projects = [ott], items = analyzeConsistency(toSnapshots(docs), docs[0].id, projects);
    expect(items[0].entries.map((e) => e.line.split("\n").length)).toEqual([2, 2, 1]);
    const signal = { type: "consistency", items: [{ ...items[0], chosenLine: items[0].entries[1].line }] };
    const eff = applySignalEffect({ approval: { ...s.approvals[0], signal } as never, applications: [], resumes: docs, projects, userId: "dara", nowIso: new Date().toISOString() });
    const [first, , last] = eff!.resumes!.map((r) => r.html);
    expect(first).toBe(docs[0].html.replace("+45%", "+38%"));
    expect(last).toMatch(/핵심성과: 제휴 구조를 바꿔 TVOD 매출 \+38% \(전년 동기 대비\) \/ 신규 구매자 2\.1만 명/);
  });
  it("원본에도 없는 수치끼리 다르면 HOLD", () => {
    const s = dara();
    const rs = resumesFor("dara").map((r) => (r.id === "resume-dara-lg" ? { ...r, html: r.html.replace("TVOD 매출 +38%", "TVOD 매출 +41%") } : r.id === "resume-dara-master" ? { ...r, html: r.html.replace("TVOD 매출 +38%", "TVOD 매출 +45%") } : r));
    const r = processEvent(s, makeEvent("dara", "RESUME_SAVED", "lg-tvod", 0, { resumeId: "resume-dara-lg", resumes: toSnapshots(rs) }));
    expect(r.decision).toBe("HOLD");
    expect(r.state.approvals.length).toBe(s.approvals.length);
  });
});

describe("사건 3 · 숨은 강점", () => {
  it("자주 나오는 요건의 경험이 뒤쪽에 있으면 ACTION, 앞으로 옮긴 뒤에는 SILENT", () => {
    const s = dara();
    const rs = resumesFor("dara");
    const r = processEvent(s, makeEvent("dara", "MARKET_SIGNAL", JOBS[0].id, 0, { resumeId: "resume-dara-master", resumes: toSnapshots(rs) }));
    expect(r.decision).toBe("ACTION");
    const sig = r.approval!.signal!;
    expect(sig.type).toBe("market");
    if (sig.type !== "market") return;
    expect(sig.hits).toBeGreaterThanOrEqual(3);
    const project = s.projects.find((p) => p.id === sig.projectId)!;
    const moved = moveProjectFirst(rs[0].html, project);
    expect(projectOrder(moved)[0].startsWith(project.name)).toBe(true);
    expect(projectOrder(moved).length).toBe(projectOrder(rs[0].html).length + (sig.fromIndex < 0 ? 1 : 0));
    const r2 = processEvent(r.state, makeEvent("dara", "MARKET_SIGNAL", JOBS[0].id, 0, { resumeId: "resume-dara-master", resumes: toSnapshots([{ ...rs[0], html: moved }]) }));
    expect(r2.decision).toBe("SILENT");
    const r3 = processEvent(r.state, makeEvent("dara", "MARKET_SIGNAL", JOBS[0].id, 0, { resumeId: "resume-dara-master", resumes: toSnapshots(rs) }));
    expect(r3.reasonCode).toBe("SIGNAL_DUPLICATE");
  });
});
