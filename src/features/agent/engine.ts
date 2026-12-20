import type {
  ActivityLog, AgentRun, AgentStep, Application, ApprovalRequest, CareerProfile, Decision, JobEvent, JobPosting, JobVersion, Notification, OutboxMessage, Project,
} from "@/types";
import { JOBS } from "@/mocks/jobs";
import { COMPANIES } from "@/mocks/companies";
import { judgePosting } from "@/features/preferences";
import { matchJob } from "@/features/analysis";
import { DECISION_COPY, hash, rid } from "./record";
import { SIGNAL_REASONS, findRetryTarget, handleDisclosure, handleMarket, handleResumeSaved, handleRetry } from "./signals";

export { DECISION_COPY } from "./record";

/* ─────────────────────────────────────────────
   이벤트 기반 판단 엔진 (순수 함수)
   ACTION / SILENT / HOLD
   - LangGraph 노드로 이식할 수 있도록 상태 → 상태 변환으로 작성
   ───────────────────────────────────────────── */

export interface EngineState {
  userId: string;
  profile: CareerProfile;
  projects: Project[];
  applications: Application[];
  approvals: ApprovalRequest[];
  outbox: OutboxMessage[];
  runs: AgentRun[];
  activities: ActivityLog[];
  notifications: Notification[];
  processedKeys: string[];
  knownVersions: Record<string, number>;
  jobVersions: Record<string, JobVersion[]>;
  /** 공고 검색에서 🔔 변경 알림을 켠 공고: 희망 조건과 달라도 알림 대상 */
  monitoredJobs?: string[];
}

export const REASONS: Record<string, { decision: Decision; text: string }> = {
  NEW_RELEVANT_POSTING: { decision: "ACTION", text: "관심 직무의 신규 공고로 지원 전략서를 준비했어요." },
  MATERIAL_CHANGE: { decision: "ACTION", text: "공고 요건이 변경되어 경력기술서 수정안을 준비했어요." },
  STAGE_DOC_PASSED: { decision: "ACTION", text: "서류 합격으로 면접 준비 자료를 준비했어요." },
  STAGE_OFFER: { decision: "ACTION", text: "처우 협의 단계로 오퍼 비교 자료를 준비했어요." },
  DUPLICATE_EVENT: { decision: "SILENT", text: "이미 처리한 공고 버전이라 추가 작업이 없어요." },
  STALE_VERSION: { decision: "SILENT", text: "현재보다 오래된 공고 버전이라 상태를 덮어쓰지 않았어요." },
  NOT_RELEVANT: { decision: "SILENT", text: "희망 직무와 관련이 없어 조용히 종료했어요." },
  PREF_LOCATION: { decision: "SILENT", text: "희망 근무 지역과 달라 조용히 종료했어요." },
  PREF_WORKSTYLE: { decision: "SILENT", text: "희망 근무 형태와 달라 조용히 종료했어요." },
  PREF_COMPANY_SIZE: { decision: "SILENT", text: "희망 기업 규모와 달라 조용히 종료했어요." },
  PREF_SALARY: { decision: "HOLD", text: "공고 연봉이 희망 연봉보다 낮아 지원할지 확인이 필요해요." },
  ALREADY_APPLIED: { decision: "SILENT", text: "이미 같은 버전의 공고에 지원을 완료해 추가 작업이 없어요." },
  NO_STATE_CHANGE: { decision: "SILENT", text: "지원 상태가 동일해 추가 작업이 없어요." },
  NO_ACTION_NEEDED: { decision: "SILENT", text: "상태만 기록하고 추가 작업은 필요하지 않아요." },
  POSTING_CLOSED: { decision: "SILENT", text: "접수가 끝난 공고라 기록만 남기고 승인 대기 중인 수정안은 무효로 했어요." },
  INTERVIEW_PACKAGE_READY: { decision: "SILENT", text: "이미 만든 면접 패키지가 있어 다시 만들지 않았어요." },
  MISSING_REQUIRED_INFO: { decision: "HOLD", text: "공고에 필수 제출 서류 정보가 없어 확인이 필요해요." },
  INSUFFICIENT_EVIDENCE: { decision: "HOLD", text: "관련 경력의 근거 자료가 부족해 판단을 보류했어요." },
  INTERVIEW_INFO_MISSING: { decision: "HOLD", text: "면접 일정이나 형식이 비어 있어 확인이 필요해요." },
};

/** 화면에서 사유 코드를 설명할 때 쓰는 전체 목록 (공고 사건 + 사건 2·3·4·6) */
export const ALL_REASONS: Record<string, { decision: Decision; text: string }> = { ...REASONS, ...SIGNAL_REASONS };

export const MAX_EVIDENCE_RETRIES = 2;
const APPROVAL_TTL_DAYS = 7;


export function eventKey(e: JobEvent) {
  return `${e.userId}:${e.jobId}:v${e.version}:${e.type}${e.payload?.toStage ? `:${e.payload.toStage}` : ""}`;
}

export function baseJob(jobId: string): JobPosting | undefined {
  return JOBS.find((j) => j.id === jobId);
}

export function initialJobState() {
  const knownVersions: Record<string, number> = {};
  const jobVersions: Record<string, JobVersion[]> = {};
  for (const j of JOBS) { knownVersions[j.id] = j.currentVersion; jobVersions[j.id] = j.versions; }
  return { knownVersions, jobVersions };
}

export function latestVersion(state: Pick<EngineState, "jobVersions" | "knownVersions">, jobId: string) {
  const vs = state.jobVersions[jobId] ?? [];
  const n = state.knownVersions[jobId];
  return vs.find((v) => v.version === n) ?? vs[vs.length - 1];
}


function steps(decision: Decision, ctx: { co: string; title: string; projectCount: number; change?: string; reason: string; kind: string; reasonCode?: string; artifacts: Record<string, string> }): AgentStep[] {
  const s = (agent: AgentStep["agent"], label: string, doneLabel: string, ms: number, sources: string[], tools: AgentStep["tools"], artifact?: AgentStep["artifact"], status: AgentStep["status"] = "완료"): AgentStep => ({ id: rid("st"), agent, label, doneLabel, status, durationMs: ms, sources, tools, artifact });
  const plan = s("Career Manager", "전체 작업 계획 수립", "작업 계획을 세웠어요.", 820, ["이벤트 페이로드", "사용자 설정"], [{ name: "event.dedupe_check", input: "eventKey", output: decision === "SILENT" ? "중복/무관 판정" : "신규 처리 대상" }], { name: "plan.md", content: ctx.artifacts.plan });
  // 희망 조건(내 프로필)으로 거르거나 보류한 경우: 공고와 희망 조건을 비교한 단계 하나로 끝난다
  if (ctx.reasonCode?.startsWith("PREF_") || ctx.reasonCode === "NOT_RELEVANT") {
    return [plan, s("Job Analyst", "희망 조건과 공고 비교", decision === "HOLD" ? "희망 조건과 맞지 않는 부분이 있어 확인을 요청했어요." : "희망 조건과 달라 추가 작업 없이 끝냈어요.", 280, ["내 프로필 · 희망 조건", `${ctx.co} 채용공고`], [{ name: "profile.match_preferences", input: "희망 직무·지역·근무 형태·규모·연봉", output: ctx.reason }])];
  }
  if (decision === "SILENT") return [plan, s("Job Analyst", "판정 근거 기록", "추가 작업이 필요 없다고 판단했어요.", 310, ["처리 이력"], [{ name: "history.lookup", input: "user+job+version", output: ctx.reason }])];
  const job = s("Job Analyst", "채용공고 원문과 변경사항 비교", "채용공고 원문과 이전 버전을 비교했어요.", 1650, [`${ctx.co} 채용공고 원문(Mock Adapter)`, "이전 공고 버전"], [{ name: "jobs.fetch_posting", input: ctx.title, output: "원문 확보" }, { name: "jobs.diff_versions", input: "prev → current", output: ctx.change ?? "신규 공고" }], { name: "job_diff.md", content: ctx.artifacts.jobDiff });
  if (decision === "HOLD") {
    return [plan, job,
      s("Career Matcher", "근거 재검색 (1/2)", "근거 자료를 다시 찾아봤어요 (1/2).", 1200, ["내 경험", "올린 자료"], [{ name: "evidence.search", input: "필수요건별 근거", output: "부족" }]),
      s("Career Matcher", "근거 재검색 (2/2)", "근거 자료를 한 번 더 찾아봤어요 (2/2). 재검색 한도에 도달했어요.", 1180, ["내 경험"], [{ name: "evidence.search", input: "확장 검색", output: "부족 — 재검색 한도 도달(최대 2회)" }], { name: "hold_reason.md", content: ctx.artifacts.hold }),
    ];
  }
  return [plan, job,
    s("Company Researcher", "기업 사업보고서·공시 확인", "기업 사업보고서 자료를 확인했어요.", 2100, ["사업보고서(가상)", "분기보고서(가상)"], [{ name: "dart.list_disclosures", input: ctx.co, output: "3건" }], { name: "company.md", content: ctx.artifacts.company }),
    s("Career Matcher", `프로젝트 ${ctx.projectCount}건 비교`, `프로젝트 ${ctx.projectCount}건을 비교했어요.`, 2400, ["내 경험", "경력기술서"], [{ name: "career.match", input: "필수·우대 요건", output: "TOP5 / 제외 목록" }], { name: "matching.json", content: ctx.artifacts.matching }),
    s("Resume Editor", ctx.kind === "면접 준비 자료" ? "면접 패키지 작성" : ctx.kind === "처우 비교" ? "처우 비교표 작성" : "경력기술서 수정안 작성", ctx.kind === "면접 준비 자료" ? "면접 패키지를 작성했어요." : "수정안을 작성했어요.", 2800, ["경력기술서 최신 버전"], [{ name: "resume.generate_diff", input: "matching.json", output: "문장 단위 변경안" }], { name: ctx.kind === "면접 준비 자료" ? "interview.md" : ctx.kind === "처우 비교" ? "offer.md" : "resume_diff.md", content: ctx.artifacts.resume }),
    s("Career Manager", "최종 검토 및 승인 요청 생성", "최종 검토 후 승인 요청을 만들었어요.", 640, ["전체 중간 결과물"], [{ name: "approval.create", input: "ttl=7d", output: "대기" }]),
  ];
}

export interface ProcessResult { state: EngineState; decision: Decision; reasonCode: string; run: AgentRun; approval?: ApprovalRequest; invalidated: string[] }

export function processEvent(prev: EngineState, event: JobEvent, nowIso = new Date().toISOString()): ProcessResult {
  const state: EngineState = {
    ...prev,
    approvals: prev.approvals.map((a) => ({ ...a })),
    applications: prev.applications.map((a) => ({ ...a })),
    processedKeys: [...prev.processedKeys],
    knownVersions: { ...prev.knownVersions },
    jobVersions: { ...prev.jobVersions },
    runs: [...prev.runs],
    activities: [...prev.activities],
    notifications: [...prev.notifications],
  };
  // 사건 2·3·4·6 — 공고가 아닌 사건은 별도 처리 (signals.ts)
  if (event.type === "DISCLOSURE_FILED" || event.type === "RESUME_SAVED" || event.type === "MARKET_SIGNAL") {
    if (event.type === "MARKET_SIGNAL") return handleMarket(state, event, nowIso);
    const sigKey = event.type === "DISCLOSURE_FILED"
      ? `${state.userId}:disclosure:${event.payload?.disclosureId ?? "-"}`
      : `${state.userId}:resume:${hash((event.payload?.resumes ?? []).map((r) => `${r.id}=${r.html}`).sort().join("§"))}`;
    if (state.processedKeys.includes(sigKey)) {
      const handled = event.type === "DISCLOSURE_FILED" ? handleDisclosure : handleResumeSaved;
      const r = handled(state, event, nowIso);
      // 중복이면 결과를 버리고 SILENT 기록만 남긴다
      const dupRun = { ...r.run, decision: "SILENT" as const, reasonCode: "SIGNAL_DUPLICATE", reason: SIGNAL_REASONS.SIGNAL_DUPLICATE.text, status: "종료(무알림)" as const, notified: false, approvalId: undefined, outputs: [], steps: r.run.steps.slice(0, 1) };
      const activity: ActivityLog = { id: rid("act"), userId: state.userId, at: nowIso, decision: "SILENT", title: r.run.title, detail: dupRun.reason, code: "SIGNAL_DUPLICATE", runId: dupRun.id, jobId: r.run.jobId, notified: false };
      const st: EngineState = { ...state, runs: [dupRun, ...state.runs], activities: [activity, ...state.activities] };
      return { state: st, decision: "SILENT", reasonCode: "SIGNAL_DUPLICATE", run: dupRun, invalidated: [] };
    }
    state.processedKeys.push(sigKey);
    return event.type === "DISCLOSURE_FILED" ? handleDisclosure(state, event, nowIso) : handleResumeSaved(state, event, nowIso);
  }

  const job = baseJob(event.jobId);
  const co = COMPANIES.find((c) => c.id === job?.companyId);
  const key = eventKey(event);
  let reasonCode = "";
  let kind: ApprovalRequest["kind"] = "지원 전략서";
  let change: string | undefined;
  /** 희망 조건 판단의 구체적 이유 (예: 근무지 제주 제주시 · 희망 지역(서울·경기)과 달라요) */
  let detail: string | undefined;
  const invalidated: string[] = [];

  const finish = (decision: Decision, extra?: { approval?: ApprovalRequest; artifacts?: Partial<Record<string, string>> }): ProcessResult => {
    const base = REASONS[reasonCode];
    const rs = detail ? { ...base, text: `${base.text} (${detail})` } : base;
    const v = latestVersion(state, event.jobId);
    const app = state.applications.find((a) => a.jobId === event.jobId);
    const run: AgentRun = {
      id: rid("run"), userId: state.userId, eventId: event.id, jobId: event.jobId, applicationId: app?.id,
      title: `${co?.name ?? ""} · ${v?.title ?? job?.title ?? event.jobId}`, decision, reasonCode, reason: rs.text,
      status: decision === "ACTION" ? "완료" : decision === "HOLD" ? "보류" : "종료(무알림)",
      createdAt: nowIso, finishedAt: nowIso, evidenceRetries: decision === "HOLD" && reasonCode === "INSUFFICIENT_EVIDENCE" ? MAX_EVIDENCE_RETRIES : decision === "HOLD" && reasonCode !== "PREF_SALARY" ? 1 : 0,
      notified: decision !== "SILENT", simulated: true, approvalId: extra?.approval?.id,
      steps: steps(decision, {
        co: co?.name ?? "", title: v?.title ?? "", projectCount: state.projects.filter((p) => !p.archived).length, change, reason: rs.text, kind, reasonCode,
        artifacts: {
          plan: `# plan.md\n- 이벤트: ${event.type} (${event.jobId} v${event.version})\n- 판정: ${decision} / ${reasonCode}\n- 다음 단계: ${decision === "ACTION" ? "공고 분석 → 기업 확인 → 경력 비교 → 수정안" : decision === "HOLD" ? "근거 재검색 최대 2회 후 보류" : "알림 없이 종료"}`,
          jobDiff: `# job_diff.md\n${change ?? "신규 공고 — 이전 버전 없음"}`,
          company: `# company.md\n- ${co?.name}: ${co?.summary}\n- 채용 배경: ${co?.hiringThemes.map((h) => h.change).join(", ")}`,
          matching: extra?.artifacts?.matching ?? "{}",
          resume: extra?.artifacts?.resume ?? "",
          hold: `# hold_reason.md\n${rs.text}\n\n필요한 정보:\n${reasonCode === "PREF_SALARY" ? "- 연봉 협의 여지가 있는지, 그래도 지원할지 (희망 연봉은 내 프로필에서 바꿀 수 있어요)" : reasonCode === "MISSING_REQUIRED_INFO" ? "- 필수 제출 서류 목록(공고 원문 확인)" : "- 필수요건과 연결되는 프로젝트의 역할·성과·결과물"}`,
        },
      }),
      outputs: extra?.approval ? [{ name: extra.approval.output, kind: extra.approval.kind, href: `/inbox?tab=approvals&focus=${extra.approval.id}` }] : [],
    };
    if (extra?.approval) extra.approval.runId = run.id;
    state.runs = [run, ...state.runs];
    const activity: ActivityLog = { id: rid("act"), userId: state.userId, at: nowIso, decision, title: run.title, detail: rs.text, code: reasonCode, runId: run.id, jobId: event.jobId, notified: decision !== "SILENT" };
    state.activities = [activity, ...state.activities];
    if (decision !== "SILENT") {
      state.notifications = [{ id: rid("ntf"), userId: state.userId, at: nowIso, title: decision === "ACTION" ? `${co?.name} · ${DECISION_COPY.ACTION}` : `${co?.name} · ${DECISION_COPY.HOLD}`, body: rs.text, href: decision === "ACTION" ? "/inbox?tab=approvals" : `/inbox?tab=activity&run=${run.id}`, read: false, kind: decision }, ...state.notifications];
    }
    return { state, decision, reasonCode, run, approval: extra?.approval, invalidated };
  };

  if (!job) { reasonCode = "NOT_RELEVANT"; return finish("SILENT"); }

  // 1. 중복 실행 방지
  if (state.processedKeys.includes(key)) { reasonCode = "DUPLICATE_EVENT"; return finish("SILENT"); }
  state.processedKeys.push(key);

  if (event.type === "APPLICATION_STATUS_CHANGED") {
    const app = state.applications.find((a) => a.jobId === event.jobId && a.userId === state.userId);
    const to = event.payload?.toStage;
    if (!app || !to || app.stage === to) { reasonCode = "NO_STATE_CHANGE"; return finish("SILENT"); }
    app.history = [...app.history, { at: nowIso, from: app.stage, to }];
    app.stage = to;
    app.updatedAt = nowIso;
    if (to !== "서류 합격" && to !== "처우 협의") { reasonCode = "NO_ACTION_NEEDED"; return finish("SILENT"); }
    reasonCode = to === "서류 합격" ? "STAGE_DOC_PASSED" : "STAGE_OFFER";
    kind = to === "서류 합격" ? "면접 준비 자료" : "지원 전략서";
    app.aiStatus = "검토 대기";
    const v = latestVersion(state, job.id);
    const approval = makeApproval(state, job, v.version, kind, nowIso, app.id, to === "서류 합격" ? "서류 합격 상태 등록" : "처우 협의 단계 진입", to === "서류 합격" ? "면접 준비 패키지 (예상 질문 18개 · 꼬리 질문 · 역질문)" : "처우 비교표 · HR 확인 질문 · 협상 메일 초안");
    state.approvals = [approval, ...state.approvals];
    return finish("ACTION", { approval, artifacts: { resume: `# ${to === "서류 합격" ? "interview.md" : "offer.md"}\n- 생성 항목: ${approval.output}` } });
  }

  // 2. 과거 버전 이벤트는 현재 상태를 덮어쓰지 않음
  const known = state.knownVersions[job.id] ?? 0;
  if (event.version < known) { reasonCode = "STALE_VERSION"; return finish("SILENT"); }

  // 버전 반영
  const incoming = event.payload?.version;
  const prevVersion = latestVersion(state, job.id);
  if (incoming && event.version > known) {
    state.jobVersions[job.id] = [...(state.jobVersions[job.id] ?? []), incoming];
    state.knownVersions[job.id] = event.version;
  } else if (event.version > known) {
    state.knownVersions[job.id] = event.version;
  }
  const v = latestVersion(state, job.id);
  change = v.changeNote ?? (prevVersion && prevVersion.version !== v.version ? `v${prevVersion.version} → v${v.version} 변경` : undefined);

  // 2-1. 재도전: 지난번 불합격·철회한 회사의 다른 자리 (관련성과 무관하게 먼저 확인)
  if (event.type === "JOB_CREATED") {
    const prevApp = findRetryTarget(state, job);
    if (prevApp) return handleRetry(state, event, job, prevApp, nowIso);
  }

  // 3. 관련성
  const pref = judgePosting(state.profile, job, { appliedJobIds: state.applications.filter((a) => a.userId === state.userId && a.stage !== "지원 철회").map((a) => a.jobId), watchedJobIds: state.monitoredJobs });
  if (pref.code && pref.decision === "조용히 제외") { reasonCode = pref.code; detail = pref.detail; return finish("SILENT"); }

  // 4. 이미 지원 완료한 동일 버전
  const app = state.applications.find((a) => a.jobId === job.id && a.userId === state.userId);
  const submitted = app && ["지원 완료", "서류 합격", "면접 진행", "최종 합격", "처우 협의", "입사 확정"].includes(app.stage);
  if (submitted && app.jobVersion >= v.version) { reasonCode = "ALREADY_APPLIED"; return finish("SILENT"); }

  // 새 버전 도착 → 이전 승인 요청 무효화 (HOLD 여부와 무관하게 먼저 수행)
  const toInvalidate = state.approvals.filter((a) => a.jobId === job.id && a.status === "대기" && a.jobVersion < v.version);

  // 5. 필수 정보 누락
  if (!v.documents || v.documents.length === 0) {
    toInvalidate.forEach((a) => { a.status = "무효화"; a.decidedAt = nowIso; invalidated.push(a.id); });
    if (app) app.aiStatus = "확인 필요";
    reasonCode = "MISSING_REQUIRED_INFO";
    return finish("HOLD");
  }

  // 5-1. 희망 연봉보다 낮은 공고: 지원할지 먼저 물어본다
  if (pref.code === "PREF_SALARY") {
    toInvalidate.forEach((a) => { a.status = "무효화"; a.decidedAt = nowIso; invalidated.push(a.id); });
    if (app) app.aiStatus = "확인 필요";
    reasonCode = "PREF_SALARY"; detail = pref.detail;
    return finish("HOLD");
  }

  // 6. 근거 충분성
  const match = matchJob({ jobId: job.id, userId: state.userId, roleKey: job.roleKey, version: v, projects: state.projects, profile: state.profile });
  const withProof = match.required.filter((r) => r.evidence.some((e) => state.projects.find((p) => p.id === e.projectId)?.evidence.length));
  if (withProof.length / Math.max(1, match.requiredTotal) < 0.5) {
    if (app) app.aiStatus = "확인 필요";
    reasonCode = "INSUFFICIENT_EVIDENCE";
    return finish("HOLD", { artifacts: { matching: JSON.stringify({ requiredMet: match.requiredMet, requiredTotal: match.requiredTotal, withProof: withProof.length }, null, 2) } });
  }

  // 7. ACTION
  const isChange = event.type === "JOB_UPDATED" && v.version > 1 && !!change;
  reasonCode = isChange && app ? "MATERIAL_CHANGE" : "NEW_RELEVANT_POSTING";
  detail = pref.detail;
  kind = reasonCode === "MATERIAL_CHANGE" ? "경력기술서 수정안" : "지원 전략서";
  const approval = makeApproval(state, job, v.version, kind, nowIso, app?.id, change ?? "신규 관심 공고", kind === "경력기술서 수정안" ? "경력기술서 수정안 (문장 단위 비교 포함)" : "근거가 포함된 지원 전략서");
  approval.diff = kind === "경력기술서 수정안" && /데이터/.test(change ?? "")
    ? [{ field: "첫 번째 프로젝트", before: "제휴 캠페인", after: "고객 데이터 분석" }, { field: "핵심 역량", before: "제휴마케팅", after: "데이터 기반 제휴마케팅" }, { field: "추가 자료", before: "없음", after: "분석 프로젝트 결과물" }]
    : [{ field: "지원 전략", before: "-", after: `TOP ${match.topProjects.length} 프로젝트 · 필수요건 ${match.requiredMet}/${match.requiredTotal} 충족` }];
  toInvalidate.forEach((a) => { a.status = "무효화"; a.decidedAt = nowIso; a.invalidatedBy = approval.id; invalidated.push(a.id); });
  state.approvals = [approval, ...state.approvals];
  if (app) { app.aiStatus = "검토 대기"; }
  return finish("ACTION", {
    approval,
    artifacts: {
      matching: JSON.stringify({ requiredMet: match.requiredMet, requiredTotal: match.requiredTotal, top: match.topProjects.map((t) => ({ rank: t.rank, id: t.project.id, score: t.score })), exclude: match.excludeProjects.map((e) => e.project.id) }, null, 2),
      resume: `# resume_diff.md\n${(approval.diff ?? []).map((d) => `- ${d.field}: ${d.before} → ${d.after}`).join("\n")}`,
    },
  });
}

function makeApproval(state: EngineState, job: JobPosting, version: number, kind: ApprovalRequest["kind"], nowIso: string, applicationId: string | undefined, change: string, output: string): ApprovalRequest {
  const co = COMPANIES.find((c) => c.id === job.companyId)!;
  const exp = new Date(nowIso);
  exp.setDate(exp.getDate() + APPROVAL_TTL_DAYS);
  return {
    id: rid("apr"), userId: state.userId, runId: "", jobId: job.id, jobVersion: version, applicationId, companyId: co.id,
    title: `${co.name} · ${job.title}`, change, output, kind, status: "대기", createdAt: nowIso, expiresAt: exp.toISOString(),
    outbox: { to: kind === "경력기술서 수정안" || kind === "지원 전략서" ? "Notion · Stable Signal / 지원 전략" : "본인 이메일 (모의)", subject: `[Stable Signal] ${co.name} ${kind}`, body: `${co.name} ${job.title} (공고 v${version}) — ${output}`, channel: kind === "면접 준비 자료" ? "이메일(모의)" : "Notion(모의)" },
  };
}

export interface ApproveResult { state: EngineState; ok: boolean; code: "APPROVED" | "ALREADY_DECIDED" | "REJECTED_FINAL" | "INVALIDATED_BY_NEW_VERSION" | "EXPIRED" | "NOT_FOUND" | "FORBIDDEN"; outboxCreated: boolean }

/** 승인 — 직전 최신 버전·권한·만료 재확인, 멱등성 보장 */
export function approve(prev: EngineState, approvalId: string, nowIso = new Date().toISOString(), actorUserId = prev.userId): ApproveResult {
  const state: EngineState = { ...prev, approvals: prev.approvals.map((a) => ({ ...a })), outbox: [...prev.outbox] };
  const a = state.approvals.find((x) => x.id === approvalId);
  if (!a) return { state: prev, ok: false, code: "NOT_FOUND", outboxCreated: false };
  if (a.userId !== actorUserId) return { state: prev, ok: false, code: "FORBIDDEN", outboxCreated: false };
  if (a.status === "거절") return { state: prev, ok: false, code: "REJECTED_FINAL", outboxCreated: false };
  if (a.status !== "대기" && a.status !== "나중에") return { state: prev, ok: a.status === "승인", code: "ALREADY_DECIDED", outboxCreated: false };
  const latest = state.knownVersions[a.jobId] ?? a.jobVersion;
  if (latest > a.jobVersion) { a.status = "무효화"; a.decidedAt = nowIso; return { state, ok: false, code: "INVALIDATED_BY_NEW_VERSION", outboxCreated: false }; }
  if (new Date(nowIso) > new Date(a.expiresAt)) { a.status = "만료"; a.decidedAt = nowIso; return { state, ok: false, code: "EXPIRED", outboxCreated: false }; }
  a.status = "승인";
  a.decidedAt = nowIso;
  let outboxCreated = false;
  if (a.outbox && !state.outbox.some((o) => o.idempotencyKey === a.id)) {
    state.outbox = [{ id: rid("out"), userId: a.userId, approvalId: a.id, channel: a.outbox.channel, to: a.outbox.to, subject: a.outbox.subject, body: a.outbox.body, createdAt: nowIso, idempotencyKey: a.id }, ...state.outbox];
    outboxCreated = true;
  }
  return { state, ok: true, code: "APPROVED", outboxCreated };
}

export function reject(prev: EngineState, approvalId: string, nowIso = new Date().toISOString()) {
  const state: EngineState = { ...prev, approvals: prev.approvals.map((a) => ({ ...a })) };
  const a = state.approvals.find((x) => x.id === approvalId);
  if (!a || (a.status !== "대기" && a.status !== "나중에")) return { state: prev, ok: false };
  a.status = "거절";
  a.decidedAt = nowIso;
  return { state, ok: true };
}

export function snooze(prev: EngineState, approvalId: string) {
  return { ...prev, approvals: prev.approvals.map((a) => (a.id === approvalId && a.status === "대기" ? { ...a, status: "나중에" as const } : a)) };
}

export function makeEvent(userId: string, type: JobEvent["type"], jobId: string, version: number, payload?: JobEvent["payload"], source = "Mock Adapter"): JobEvent {
  return { id: rid("evt"), userId, type, jobId, version, payload, receivedAt: new Date().toISOString(), source };
}
