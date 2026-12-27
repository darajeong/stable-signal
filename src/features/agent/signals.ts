import { fixJosa } from "@/lib/josa";
import type {
  Application, ApprovalRequest, CompetencyKey, ConsistencyItem, ConsistencySignal, Decision, DisclosureSignal, JobEvent, JobPosting, JobVersion,
  MarketSignal, Project, ResumeSnapshot, Resume, RetrySignal,
} from "@/types";
import type { EngineState, ProcessResult } from "./engine";
import { hash, recordOutcome, rid, step } from "./record";
import { JOBS } from "@/mocks/jobs";
import { COMPANIES } from "@/mocks/companies";
import { ROLES } from "@/mocks/roles";
import { isWatchExcluded } from "./watch-rules";
import { DISCLOSURES } from "@/mocks/disclosures";
import { compLabel } from "@/mocks/competencies";
import { matchJob } from "@/features/analysis";
import { appendResumeVersion } from "@/features/resume-versions";
import { hasTitle } from "@/features/project-format";
import { blocksToHtml, htmlToBlocks, isHeading, projectBlock, type Block } from "@/features/resume";

/* ─────────────────────────────────────────────
   사건 2·3·4·6 판단 (목업 엔진 · 순수 함수)
   2 재도전  ·  3 숨은 강점  ·  4 새 공시  ·  6 일관성 경보
   - 규칙(중복·관련성·사유 유무)은 조건문으로, 결과물 문장은 등록된 실제 자료로만 만든다
   - LangGraph 이식 시: handle* 함수 하나가 노드 묶음 하나가 된다
   ───────────────────────────────────────────── */

export const SIGNAL_REASONS: Record<string, { decision: Decision; text: string }> = {
  SIGNAL_DUPLICATE: { decision: "SILENT", text: "이미 같은 내용으로 처리한 사건이라 추가 작업이 없어요." },
  RETRY_NEW_ROLE: { decision: "ACTION", text: "지난번 아쉽게 끝난 회사에 다른 직무가 열려 재도전 전략을 준비했어요." },
  RETRY_SAME_ROLE: { decision: "SILENT", text: "지난번과 같은 유형의 직무라 추가 작업이 없어요." },
  RETRY_REASON_MISSING: { decision: "HOLD", text: "지난 지원의 탈락·철회 사유 기록이 없어 비교를 보류했어요." },
  DISCLOSURE_RELEVANT: { decision: "ACTION", text: "지원 중인 직무와 관련된 공시가 나와 면접 포인트를 준비했어요." },
  DISCLOSURE_UNRELATED: { decision: "SILENT", text: "지원 중인 직무와 관련 없는 공시라 조용히 종료했어요." },
  DISCLOSURE_WATCH_OFF: { decision: "SILENT", text: "공시 알림이 꺼져 있거나 제외 기업이라 알림 없이 종료했어요." },
  DISCLOSURE_NOT_APPLIED: { decision: "SILENT", text: "진행 중인 지원 건이 없는 회사의 공시라 조용히 종료했어요." },
  DISCLOSURE_CONFLICT: { decision: "HOLD", text: "정정 공시라 이전 공시와 내용이 달라 확정될 때까지 판단을 보류했어요." },
  DEADLINE_SOON: { decision: "ACTION", text: "접수 마감이 3일 안이라 남은 할 일 체크리스트를 준비했어요." },
  DEADLINE_SUBMITTED: { decision: "SILENT", text: "이미 지원서를 내서 마감 알림이 필요 없어요." },
  DEADLINE_NOT_YET: { decision: "SILENT", text: "마감까지 아직 여유가 있어요. 3일 전에 다시 알려 드릴게요." },
  DEADLINE_PASSED: { decision: "SILENT", text: "접수 마감이 이미 지났어요." },
  DEADLINE_UNCLEAR: { decision: "HOLD", text: "상시 채용이거나 마감일이 없어 언제 알릴지 정할 수 없어요. 마감일을 확인해 주세요." },
  CONSISTENCY_CONFLICT: { decision: "ACTION", text: "같은 프로젝트가 지원서마다 다르게 적혀 있어 원본 기준 수정안을 준비했어요." },
  CONSISTENCY_OK: { decision: "SILENT", text: "다른 지원서와 같은 프로젝트의 수치·내용이 모두 같아요." },
  CONSISTENCY_SOURCE_MISSING: { decision: "HOLD", text: "지원서끼리 수치가 다른데 원본 자료에서도 확인할 수 없어 확인이 필요해요." },
  MARKET_BURIED: { decision: "ACTION", text: "요즘 공고가 자주 찾는 경험이 경력기술서 뒤쪽에 있어 앞으로 올리는 수정안을 준비했어요." },
  MARKET_ALREADY_FRONT: { decision: "SILENT", text: "요즘 공고가 자주 찾는 경험이 이미 경력기술서 앞쪽에 있어요." },
  MARKET_NOT_IN_CAREER: { decision: "SILENT", text: "자주 나오는 요건이 등록된 경력에 없어요. (숨은 강점이 아니라 보완할 역량이에요)" },
  MARKET_NO_TREND: { decision: "SILENT", text: "최근 공고에서 두드러지게 반복되는 요건이 아직 없어요." },
  MARKET_PROOF_MISSING: { decision: "HOLD", text: "자주 찾는 경험은 있지만 성과 수치·역할이 비어 있어 확인이 필요해요." },
  INTERVIEW_EVE_BRIEFING: { decision: "ACTION", text: "내일 면접이 있어 1페이지 브리핑(기업 요약, 예상 질문 5개, 내 경력 근거, 오늘의 면접 운세)을 준비했어요." },
  INTERVIEW_BRIEFING_READY: { decision: "SILENT", text: "이 면접의 전날 브리핑을 이미 만들었어요." },
  INTERVIEW_TIME_PLACE_MISSING: { decision: "HOLD", text: "내일 면접인데 시간이나 장소가 비어 있어 확인이 필요해요." },
};

const CLOSED: Application["stage"][] = ["불합격", "지원 철회"];
const INACTIVE: Application["stage"][] = ["불합격", "지원 철회", "입사 확정"];
const MARKET_WINDOW = 5;
const MARKET_MIN_HITS = 3;

const jobOf = (id?: string) => JOBS.find((j) => j.id === id);
const coName = (id?: string) => COMPANIES.find((c) => c.id === id)?.name ?? "";
const latest = (s: Pick<EngineState, "jobVersions" | "knownVersions">, jobId: string): JobVersion | undefined => {
  const vs = s.jobVersions[jobId] ?? [];
  return vs.find((v) => v.version === s.knownVersions[jobId]) ?? vs[vs.length - 1];
};

function makeSignalApproval(state: EngineState, a: { job: JobPosting; version: number; kind: ApprovalRequest["kind"]; nowIso: string; applicationId?: string; change: string; output: string; signal: ApprovalRequest["signal"]; to: string; ttlDays?: number; title?: string }): ApprovalRequest {
  const exp = new Date(a.nowIso);
  exp.setUTCDate(exp.getUTCDate() + (a.ttlDays ?? 7));
  return {
    id: rid("apr"), userId: state.userId, runId: "", jobId: a.job.id, jobVersion: a.version, applicationId: a.applicationId, companyId: a.job.companyId,
    title: a.title ?? `${coName(a.job.companyId)} · ${a.job.title}`, change: a.change, output: a.output, kind: a.kind, status: "대기", createdAt: a.nowIso, expiresAt: exp.toISOString(),
    signal: a.signal,
    outbox: { to: a.to, subject: `[Stable Signal] ${a.kind}`, body: `${a.change}\n\n${a.output}`, channel: "앱 반영(모의)" },
  };
}

function finishSignal(prev: EngineState, event: JobEvent, nowIso: string, a: { code: string; title: string; job?: JobPosting; applicationId?: string; steps: ReturnType<typeof step>[]; approval?: ApprovalRequest; holdHref?: string; reason?: string; invalidated?: string[] }): ProcessResult {
  const r = SIGNAL_REASONS[a.code];
  const base = a.approval ? { ...prev, approvals: [a.approval, ...prev.approvals] } : prev;
  const { state, run } = recordOutcome(base, {
    event, decision: r.decision, reasonCode: a.code, reason: a.reason ?? r.text, title: a.title, jobId: a.job?.id, applicationId: a.applicationId,
    steps: a.steps, approval: a.approval, notifyTitle: a.title.split(" · ")[0], holdHref: a.holdHref, nowIso,
  });
  return { state, decision: r.decision, reasonCode: a.code, run, approval: a.approval, invalidated: a.invalidated ?? [] };
}

/* ═════════════ 2. 재도전 ═════════════ */

/** 새 공고가 '지난번 불합격·철회한 회사'의 다른 자리인지 찾는다 (없으면 undefined) */
export function findRetryTarget(state: EngineState, job: JobPosting): Application | undefined {
  if (state.applications.some((a) => a.jobId === job.id && a.userId === state.userId)) return undefined;
  return state.applications.find((a) => a.userId === state.userId && a.companyId === job.companyId && a.jobId !== job.id && CLOSED.includes(a.stage));
}

function reqLevel(v: JobVersion | undefined, comp: CompetencyKey): "필수" | "우대" | "요구 없음" {
  if (!v) return "요구 없음";
  if (v.required.some((r) => r.competencies.includes(comp))) return "필수";
  if (v.preferred.some((r) => r.competencies.includes(comp))) return "우대";
  return "요구 없음";
}
const LEVEL = { 필수: 2, 우대: 1, "요구 없음": 0 } as const;

export function buildRetrySignal(state: EngineState, prevApp: Application, job: JobPosting): RetrySignal {
  const prevJob = jobOf(prevApp.jobId)!;
  const pv = latest(state, prevJob.id);
  const nv = latest(state, job.id);
  const weak = prevApp.outcome?.weakComps ?? [];
  const rows: RetrySignal["rows"] = [
    { label: "직무", prev: ROLES[prevJob.roleKey].name, now: ROLES[job.roleKey].name, tone: "info" },
  ];
  const pm = pv ? matchJob({ jobId: prevJob.id, userId: state.userId, roleKey: prevJob.roleKey, version: pv, projects: state.projects, profile: state.profile }) : undefined;
  const nm = nv ? matchJob({ jobId: job.id, userId: state.userId, roleKey: job.roleKey, version: nv, projects: state.projects, profile: state.profile }) : undefined;
  if (pm && nm) {
    const pr = pm.requiredMet / Math.max(1, pm.requiredTotal);
    const nr = nm.requiredMet / Math.max(1, nm.requiredTotal);
    rows.push({ label: "필수요건 근거", prev: `${pm.requiredMet}/${pm.requiredTotal}`, now: `${nm.requiredMet}/${nm.requiredTotal}`, tone: nr > pr ? "better" : nr < pr ? "harder" : "same" });
  }
  for (const c of weak) {
    const a = reqLevel(pv, c);
    const b = reqLevel(nv, c);
    rows.push({ label: `지난 약점 · ${compLabel(c)}`, prev: a, now: b, tone: LEVEL[b] < LEVEL[a] ? "better" : LEVEL[b] > LEVEL[a] ? "harder" : "same" });
  }
  const proofOf = (c: CompetencyKey) => state.projects.filter((p) => !p.archived && p.competencies.includes(c) && p.quantitative.length).sort((x, y) => y.quantitative.length - x.quantitative.length)[0];
  const strategy: string[] = [];
  const evidence: RetrySignal["evidence"] = [];
  // 같은 프로젝트로 보완할 약점은 한 줄로 묶는다
  const byProject = new Map<string, { p: Project; items: { c: CompetencyKey; level: string }[] }>();
  for (const c of weak) {
    const b = reqLevel(nv, c);
    const p = proofOf(c);
    if (b === "요구 없음") strategy.push(`이번 직무는 지난번 약점이던 '${compLabel(c)}' 비중이 낮아요. 강점 경험 중심으로 지원서를 구성해요.`);
    else if (p) {
      const g = byProject.get(p.id) ?? { p, items: [] };
      g.items.push({ c, level: b });
      byProject.set(p.id, g);
    } else strategy.push(fixJosa(`'${compLabel(c)}'은(는) 이번에도 ${b}인데 근거 프로젝트가 없어요. 지원 전에 보완 자료가 필요해요.`));
  }
  for (const { p, items } of byProject.values()) {
    strategy.push(fixJosa(`${items.map((x) => `'${compLabel(x.c)}'(${x.level})`).join(", ")}은(는) 이번에도 요구돼요. ${p.name}의 수치(${p.quantitative[0]})와 실제 작업 과정을 먼저 보여줘요.`));
    evidence.push({ label: p.name, text: `${p.process} → ${p.quantitative.join(", ")}` });
  }
  const top = nm?.topProjects[0];
  if (top) {
    strategy.push(`대표 경험은 ${top.project.name}으로: "${top.jdQuote}" 요건과 바로 연결돼요.`);
    if (!evidence.some((e) => e.label === top.project.name)) evidence.push({ label: top.project.name, text: top.outcome });
  }
  strategy.push("지원 동기에는 지난 지원 이후 보완한 점을 한 문장으로 먼저 밝혀요.");
  return {
    type: "retry", prevApplicationId: prevApp.id, prevJobId: prevJob.id, prevTitle: `${coName(prevJob.companyId)} · ${prevJob.title}`, prevStage: prevApp.stage,
    prevReason: prevApp.outcome?.reason ?? "", rows, strategy, evidence,
  };
}

export function handleRetry(state: EngineState, event: JobEvent, job: JobPosting, prevApp: Application, nowIso: string): ProcessResult {
  const prevJob = jobOf(prevApp.jobId)!;
  const title = `${coName(job.companyId)} · ${job.title}`;
  const v = latest(state, job.id);
  const look = step("Career Manager", "지난 지원 이력 확인", "같은 회사의 지난 지원 이력을 찾았어요.", 640, ["지원 이력"], [{ name: "history.find_closed_application", input: coName(job.companyId), output: `${prevJob.title} · ${prevApp.stage}` }]);
  if (prevJob.roleKey === job.roleKey) {
    return finishSignal(state, event, nowIso, { code: "RETRY_SAME_ROLE", title, job, steps: [look, step("Job Analyst", "직무 유형 비교", "지난번과 같은 유형의 직무예요.", 380, ["직무 사전"], [{ name: "jobs.compare_role", input: `${prevJob.roleKey} vs ${job.roleKey}`, output: "같은 유형" }])] });
  }
  if (!prevApp.outcome?.reason) {
    return finishSignal(state, event, nowIso, {
      code: "RETRY_REASON_MISSING", title, job, holdHref: `/applications/${prevApp.id}?tab=history`,
      steps: [look, step("Career Matcher", "탈락·철회 사유 조회", "지난 지원의 사유 기록이 비어 있어요.", 520, ["지원 이력 메모", "면접 복기"], [{ name: "history.get_outcome", input: prevApp.id, output: "기록 없음" }], { name: "hold_reason.md", content: `# hold_reason.md\n${prevJob.title} 지원의 ${prevApp.stage} 사유가 기록되어 있지 않아요.\n\n필요한 정보:\n- 지원 이력 탭에서 탈락·철회 사유와 아쉬웠던 역량을 기록해 주세요.` })],
    });
  }
  const signal = buildRetrySignal(state, prevApp, job);
  const approval = makeSignalApproval(state, {
    job, version: v?.version ?? 1, kind: "재도전 전략서", nowIso, change: `지난 지원(${signal.prevTitle} · ${prevApp.stage}) 이후 같은 회사에 새 자리가 열렸어요.`,
    output: `지난 지원과 비교한 재도전 전략 ${signal.strategy.length}가지`, signal, to: "지원 관리 · 관심 공고로 등록",
  });
  return finishSignal(state, event, nowIso, {
    code: "RETRY_NEW_ROLE", title, job, approval,
    steps: [
      look,
      step("Job Analyst", "지난 직무와 새 직무 요건 비교", "두 직무의 필수·우대요건을 비교했어요.", 1400, [`${signal.prevTitle} 공고 원문`, `${title} 공고 원문`], [{ name: "jobs.diff_roles", input: `${prevJob.id} → ${job.id}`, output: signal.rows.map((r) => `${r.label}: ${r.prev} → ${r.now}`).join(" / ") }]),
      step("Career Matcher", "지난 약점과 내 경력 근거 연결", "지난 약점을 보완할 근거를 찾았어요.", 1700, ["지원 이력 메모", "내 경험"], [{ name: "career.search_evidence", input: (prevApp.outcome?.weakComps ?? []).map(compLabel).join(", ") || "-", output: `${signal.evidence.length}건` }], { name: "retry_compare.json", content: JSON.stringify({ prevReason: signal.prevReason, rows: signal.rows }, null, 2) }),
      step("Career Manager", "재도전 전략서 작성·승인 요청", "재도전 전략서를 만들고 승인 요청을 올렸어요.", 900, ["retry_compare.json"], [{ name: "approval.create", input: "ttl=7d", output: "대기" }], { name: "retry_strategy.md", content: `# retry_strategy.md\n${signal.strategy.map((s, i) => `${i + 1}. ${s}`).join("\n")}` }),
    ],
  });
}

/* ═════════════ 4. 새 공시 ═════════════ */

const STOP = new Set(["사업", "부문", "기타", "본부", "담당", "전략", "관리", "업무", "가상"]);
export function tokens(s: string) {
  return Array.from(new Set(s.split(/[^0-9A-Za-z가-힣]+/).map((t) => t.trim()).filter((t) => t.length >= 2 && !STOP.has(t))));
}

/** 공시와 지원 직무의 관련성: 공시의 사업부·연관 문구와 직무(부서·직무명·키워드)의 겹치는 단어 */
export function disclosureMatch(disclosure: { segment: string; title: string }, job: JobPosting) {
  const d = tokens(`${disclosure.segment}`);
  const j = tokens(`${job.department} ${job.title} ${ROLES[job.roleKey].name} ${job.keywords.join(" ")}`);
  return d.filter((t) => j.some((x) => x.includes(t) || t.includes(x)));
}

export function handleDisclosure(state: EngineState, event: JobEvent, nowIso: string): ProcessResult {
  const dis = DISCLOSURES.find((x) => x.id === event.payload?.disclosureId);
  const fallbackJob = jobOf(event.jobId) ?? JOBS[0];
  const cname = dis ? coName(dis.companyId) : coName(fallbackJob.companyId);
  const read = step("Company Researcher", "공시 원문 확인", "공시 원문을 확인했어요.", 900, [dis ? `${cname} ${dis.title}(가상)` : "공시"], [{ name: "dart.get_disclosure", input: event.payload?.disclosureId ?? "-", output: dis ? dis.type : "없음" }]);
  if (!dis) return finishSignal(state, event, nowIso, { code: "DISCLOSURE_UNRELATED", title: `${cname} · 공시`, job: fallbackJob, steps: [read], reason: "공시를 찾을 수 없어 조용히 종료했어요." });
  if (state.watchRules?.disclosures === false || isWatchExcluded(state.watchRules, dis.companyId)) {
    return finishSignal(state, event, nowIso, { code: "DISCLOSURE_WATCH_OFF", title: `${cname} · 공시`, job: jobOf(event.jobId) ?? JOBS.find(j => j.companyId === dis.companyId), steps: [] });
  }
  const apps = state.applications.filter((a) => a.userId === state.userId && a.companyId === dis.companyId && !INACTIVE.includes(a.stage));
  const shortTitle = `${cname} · ${dis.title.length > 26 ? `${dis.title.slice(0, 26)}…` : dis.title}`;
  if (!apps.length) {
    const j = JOBS.find((x) => x.companyId === dis.companyId) ?? fallbackJob;
    return finishSignal(state, event, nowIso, { code: "DISCLOSURE_NOT_APPLIED", title: shortTitle, job: j, steps: [read, step("Career Matcher", "진행 중인 지원 건 확인", "이 회사에 진행 중인 지원 건이 없어요.", 300, ["지원 이력"], [{ name: "applications.find_active", input: cname, output: "0건" }])] });
  }
  const ranked = apps.map((a) => ({ a, job: jobOf(a.jobId)!, m: disclosureMatch(dis, jobOf(a.jobId)!) })).sort((x, y) => y.m.length - x.m.length);
  const best = ranked[0];
  const check = step("Career Matcher", "지원 직무와 관련성 비교", best.m.length ? `'${best.job.title}' 직무와 연결되는 내용을 찾았어요.` : "지원 직무와 겹치는 사업 영역이 없어요.", 700, ["공시 사업부", "지원 직무 부서·키워드"], [{ name: "relevance.match", input: `${dis.segment} ↔ ${best.job.department}`, output: best.m.length ? best.m.join(", ") : "겹치는 단어 없음" }]);
  if (dis.type === "정정공시") {
    return finishSignal(state, event, nowIso, {
      code: "DISCLOSURE_CONFLICT", title: shortTitle, job: best.job, applicationId: best.a.id, holdHref: `/companies/${dis.companyId}/disclosures?id=${dis.id}`,
      steps: [read, check, step("Company Researcher", "정정 전후 비교", "정정 전후 내용이 달라 확정 공시를 기다려요.", 600, ["이전 공시", "정정 공시"], [{ name: "dart.compare_correction", input: dis.id, output: "출처 충돌" }], { name: "hold_reason.md", content: `# hold_reason.md\n${dis.title}\n정정 공시는 이전 공시와 수치·분류가 달라요. 확정된 내용으로 면접 포인트를 만들기 위해 판단을 보류했어요.` })],
    });
  }
  if (!best.m.length) {
    return finishSignal(state, event, nowIso, { code: "DISCLOSURE_UNRELATED", title: shortTitle, job: best.job, applicationId: best.a.id, steps: [read, check] });
  }
  const link = `${dis.jobRelevance}`;
  const points = dis.interviewPoints.map((t) => ({ text: t, source: `${dis.title} · ${dis.location}` }));
  points.unshift({ text: `'${best.job.title}' 직무 관점: ${dis.summary.replace(/\s*\(가상[^)]*\)/g, "").replace(/\.$/, "").trim()} → ${link}`, source: `${dis.title} · ${dis.location}` });
  const signal: DisclosureSignal = {
    type: "disclosure", disclosureId: dis.id, title: dis.title, disclosureType: dis.type, date: dis.date, location: dis.location, applicationId: best.a.id,
    summary: dis.summary, link, matchedTokens: best.m, points: points.slice(0, 4),
  };
  const v = latest(state, best.job.id);
  const approval = makeSignalApproval(state, {
    job: best.job, version: v?.version ?? 1, kind: "면접 포인트", nowIso, applicationId: best.a.id, change: `${cname}에 새 공시가 올라왔어요: ${dis.title}`,
    output: `면접에서 쓸 공시 포인트 ${signal.points.length}개`, signal, to: `지원 건 · ${best.job.title}`,
  });
  return finishSignal(state, event, nowIso, {
    code: "DISCLOSURE_RELEVANT", title: shortTitle, job: best.job, applicationId: best.a.id, approval,
    steps: [read, check, step("Career Manager", "면접 포인트 작성·승인 요청", "출처가 붙은 면접 포인트를 만들고 승인 요청을 올렸어요.", 1100, ["공시 원문", "지원 직무 요건"], [{ name: "approval.create", input: "ttl=7d", output: "대기" }], { name: "disclosure_points.md", content: `# disclosure_points.md\n${signal.points.map((p) => `- ${p.text}\n  (출처: ${p.source})`).join("\n")}` })],
  });
}

/* ═════════════ 6. 일관성 경보 ═════════════ */

/** 성과 문장에서 수치만 뽑는다: +38%, 2.1만 명, 100%, 6 … */
export function extractValues(line: string): string[] {
  const re = /[+\-−]?\d[\d,]*(?:\.\d+)?\s*(?:%p|%|배|만\s?명|천\s?명|명|건|개사|개국|개|시간|억원|만원|억|위|팀)?/g;
  return (line.match(re) ?? []).map((v) => v.replace(/\s+/g, "").replace(/,/g, "").replace("−", "-")).filter((v) => /\d/.test(v));
}
const sig = (vals: string[]) => [...vals].sort().join("|");

/** 핵심성과가 적힌 줄. 예전 문서의 '핵심 성과:', '2. 성과:'도 알아본다 */
const RESULT = /^(?:\d\. )?(?:핵심 ?)?성과(?:: ?)?/;

/** 경력기술서에서 프로젝트별 핵심성과를 찾는다. 제목 아래에 여러 줄로 적었으면 한데 모은다 */
export function projectLines(html: string, projects: Project[]) {
  const blocks = htmlToBlocks(html);
  const out: { projectId: string; projectName: string; index: number; line: string; blockIds: string[] }[] = [];
  let order = 0;
  blocks.forEach((b, i) => {
    if (b.tag !== "h3" || b.section !== "Project Experience") return;
    const p = projects.find((x) => hasTitle(x, b.text));
    const idx = order++;
    if (!p) return;
    let line = "", blockIds: string[] = [];
    for (let k = i + 1; k < blocks.length && !isHeading(blocks[k]); k++) {
      if (!RESULT.test(blocks[k].text)) continue;
      const rows: Block[] = [];
      if (blocks[k].tag === "p") for (let n = k + 1; blocks[n]?.tag === "li"; n++) rows.push(blocks[n]);
      line = rows.length ? `핵심성과: ${rows.map((r) => r.text).join("\n")}` : blocks[k].text;
      blockIds = [blocks[k], ...rows].map((r) => r.id);
      break;
    }
    if (line) out.push({ projectId: p.id, projectName: p.name, index: idx, line, blockIds });
  });
  return out;
}

export function analyzeConsistency(resumes: ResumeSnapshot[], savedId: string, projects: Project[]): ConsistencyItem[] {
  const saved = resumes.find((r) => r.id === savedId);
  if (!saved) return [];
  const linesBy = new Map(resumes.map((r) => [r.id, projectLines(r.html, projects)]));
  const items: ConsistencyItem[] = [];
  for (const sl of linesBy.get(saved.id) ?? []) {
    const entries = resumes.map((r) => {
      const l = (linesBy.get(r.id) ?? []).find((x) => x.projectId === sl.projectId);
      return l ? { resumeId: r.id, resumeTitle: r.title, line: l.line, values: extractValues(l.line) } : undefined;
    }).filter((e): e is NonNullable<typeof e> => !!e);
    if (entries.length < 2 || new Set(entries.map((e) => sig(e.values))).size < 2) continue;
    const p = projects.find((x) => x.id === sl.projectId)!;
    const sourceLine = [p.outcome, ...p.quantitative].filter(Boolean).join(" / ");
    const sourceValues = extractValues(sourceLine);
    const inSource = (vals: string[]) => vals.length > 0 && vals.every((v) => sourceValues.includes(v) || sourceValues.includes(v.replace(/^\+/, "")));
    const recommended = entries.find((e) => inSource(e.values));
    // 서로 다른 값만 남겨 보여준다
    const all = entries.map((e) => e.values);
    const common = all[0].filter((v) => all.every((vs) => vs.includes(v)));
    items.push({
      id: `ci-${p.id}`, projectId: p.id, projectName: p.name, sourceLine, sourceValues,
      entries: entries.map((e) => ({ ...e, values: e.values.filter((v) => !common.includes(v)) })),
      recommendedLine: recommended?.line,
    });
  }
  return items;
}

export function handleResumeSaved(state: EngineState, event: JobEvent, nowIso: string): ProcessResult {
  const resumes = event.payload?.resumes ?? [];
  const savedId = event.payload?.resumeId ?? "";
  const saved = resumes.find((r) => r.id === savedId);
  const others = resumes.filter((r) => r.id !== savedId);
  const linked = saved?.jobId ? saved : others.find((r) => r.jobId);
  const job = jobOf(linked?.jobId) ?? jobOf(state.applications[0]?.jobId) ?? JOBS[0];
  const title = `지원서 점검 · ${saved?.title ?? "경력기술서"}`;
  const items = analyzeConsistency(resumes, savedId, state.projects.filter((p) => p.userId === state.userId && !p.archived));
  const compare = step("Career Matcher", "다른 지원서와 프로젝트 비교", items.length ? `프로젝트 ${items.length}건이 지원서마다 다르게 적혀 있어요.` : "같은 프로젝트의 수치·내용이 모두 같아요.", 900, resumes.map((r) => r.title), [{ name: "resume.compare_projects", input: `${saved?.title ?? "-"} vs ${others.length}개 문서`, output: items.length ? items.map((i) => i.projectName).join(", ") : "차이 없음" }]);
  if (!items.length) {
    const invalidated = state.approvals.filter((a) => a.signal?.type === "consistency" && a.signal.savedResumeId === savedId && (a.status === "대기" || a.status === "나중에")).map((a) => a.id);
    const approvals = state.approvals.map((a) => invalidated.includes(a.id) ? { ...a, status: "무효화" as const, decidedAt: nowIso } : a);
    return finishSignal({ ...state, approvals }, event, nowIso, { code: "CONSISTENCY_OK", title, job, steps: [compare], invalidated });
  }
  const source = step("Career Matcher", "원본 자료와 대조", items.every((i) => i.recommendedLine) ? "원본 자료와 일치하는 문장을 찾았어요." : "원본 자료에서도 확인되지 않는 수치가 있어요.", 800, ["내 경험(원본)"], items.map((i) => ({ name: "project.get_source", input: i.projectName, output: i.recommendedLine ? `원본 일치: ${i.recommendedLine.slice(0, 40)}` : `원본 수치: ${i.sourceValues.join(", ") || "없음"}` })), { name: "consistency.json", content: JSON.stringify(items.map((i) => ({ project: i.projectName, entries: i.entries.map((e) => ({ doc: e.resumeTitle, values: e.values })), source: i.sourceValues })), null, 2) });
  const invalidated = state.approvals.filter((a) => a.kind === "일관성 수정안" && (a.status === "대기" || a.status === "나중에")).map((a) => a.id);
  const approvals = state.approvals.map((a) => (invalidated.includes(a.id) ? { ...a, status: "무효화" as const, decidedAt: nowIso } : a));
  const base = { ...state, approvals };
  if (items.some((i) => !i.recommendedLine)) {
    return finishSignal(base, event, nowIso, {
      code: "CONSISTENCY_SOURCE_MISSING", title, job, steps: [compare, source], invalidated, holdHref: `/career/experience`,
      reason: `${items.filter((i) => !i.recommendedLine).map((i) => i.projectName).join(", ")}: 지원서마다 수치가 다르고 원본 자료에서도 확인되지 않아요. 내 경험에 실제 수치를 기록해 주세요.`,
    });
  }
  const signal: ConsistencySignal = { type: "consistency", savedResumeId: savedId, items };
  const approval = makeSignalApproval(base, {
    job, version: latest(state, job.id)?.version ?? 1, kind: "일관성 수정안", nowIso, change: `같은 프로젝트가 지원서마다 다르게 적혀 있어요: ${items.map((i) => i.projectName).join(", ")}`,
    output: `원본 기준으로 통일할 문장 ${items.length}건`, signal, title: `일관성 경보 · ${saved?.title ?? "경력기술서"}`, to: `경력기술서 ${new Set(items.flatMap((i) => i.entries.map((e) => e.resumeId))).size}개 문서`,
  });
  return finishSignal(base, event, nowIso, {
    code: "CONSISTENCY_CONFLICT", title, job, approval, invalidated,
    steps: [compare, source, step("Resume Editor", "통일 수정안 작성·승인 요청", "원본 기준 통일안을 만들고 승인 요청을 올렸어요.", 700, ["consistency.json"], [{ name: "approval.create", input: "ttl=7d", output: "대기" }])],
  });
}

/* ═════════════ 3. 숨은 강점 ═════════════ */

function isRelevant(state: EngineState, job: JobPosting) {
  const role = ROLES[job.roleKey].name;
  return state.profile.desiredRoles.some((r) => role.includes(r) || r.includes(role));
}

/** 경력기술서의 프로젝트 순서 (h3 제목) */
export function projectOrder(html: string) {
  return htmlToBlocks(html).filter((b) => b.tag === "h3" && b.section === "Project Experience").map((b) => b.text);
}

export function analyzeMarket(state: EngineState, resume: ResumeSnapshot): { code: keyof typeof SIGNAL_REASONS; signal?: MarketSignal; window: JobPosting[]; top: { comp: CompetencyKey; hits: number }[] } {
  const window = JOBS.filter((j) => isRelevant(state, j))
    .map((j) => ({ j, at: latest(state, j.id)?.publishedAt ?? j.postedAt }))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, MARKET_WINDOW).map((x) => x.j);
  const count = new Map<CompetencyKey, number>();
  for (const j of window) {
    const comps = new Set((latest(state, j.id)?.required ?? []).flatMap((r) => r.competencies));
    comps.forEach((c) => count.set(c, (count.get(c) ?? 0) + 1));
  }
  const top = [...count.entries()].filter(([, n]) => n >= MARKET_MIN_HITS).sort((a, b) => b[1] - a[1]).map(([comp, hits]) => ({ comp, hits }));
  if (!top.length) return { code: "MARKET_NO_TREND", window, top };
  const order = projectOrder(resume.html);
  const indexOf = (p: Project) => order.findIndex((t) => hasTitle(p, t));
  let sawInCareer = false;
  for (const { comp, hits } of top) {
    // 그 역량이 '주력'인 프로젝트(역량 목록 앞 2개)만 근거로 본다. 곁가지로 붙은 역량은 숨은 강점으로 보지 않는다
    const all = state.projects.filter((p) => !p.archived && p.competencies.includes(comp));
    const primary = all.filter((p) => p.competencies.slice(0, 2).includes(comp));
    const ps = primary.length ? primary : all;
    if (!ps.length) continue;
    sawInCareer = true;
    const placed = ps.map((p) => ({ p, i: indexOf(p) }));
    const front = placed.filter((x) => x.i >= 0 && x.i <= 1);
    if (front.length) continue;
    // 가장 근거가 많은 프로젝트를 고른다
    const pick = [...ps].sort((a, b) => b.quantitative.length - a.quantitative.length || (b.starred ? 1 : 0) - (a.starred ? 1 : 0))[0];
    const fromIndex = indexOf(pick);
    const quotes = window.map((j) => ({ jobId: j.id, text: (latest(state, j.id)?.required ?? []).find((r) => r.competencies.includes(comp))?.text ?? "" })).filter((q) => q.text);
    const head = projectBlock(pick)[0].text;
    const afterOrder = [head, ...order.filter((t) => !hasTitle(pick, t))];
    const signal: MarketSignal = {
      type: "market", competency: comp, label: compLabel(comp), hits, window: window.length, jobIds: window.map((j) => j.id), quotes,
      projectId: pick.id, projectName: pick.name, projectProof: pick.quantitative.join(", "), resumeId: resume.id, resumeTitle: resume.title,
      fromIndex, beforeOrder: order, afterOrder,
    };
    if (!pick.quantitative.length || !pick.role) return { code: "MARKET_PROOF_MISSING", signal, window, top };
    return { code: "MARKET_BURIED", signal, window, top };
  }
  return { code: sawInCareer ? "MARKET_ALREADY_FRONT" : "MARKET_NOT_IN_CAREER", window, top };
}

export function handleMarket(state: EngineState, event: JobEvent, nowIso: string): ProcessResult {
  const resumes = event.payload?.resumes ?? [];
  const resume = resumes.find((r) => r.id === event.payload?.resumeId) ?? resumes[0];
  const fallback = jobOf(event.jobId) ?? JOBS[0];
  if (!resume) return finishSignal(state, event, nowIso, { code: "MARKET_NO_TREND", title: "숨은 강점 확인", job: fallback, steps: [], reason: "확인할 경력기술서가 없어요." });
  const r = analyzeMarket(state, resume);
  const job = r.window[0] ?? fallback;
  const title = `숨은 강점 · 최근 공고 ${r.window.length}건`;
  const scan = step("Job Analyst", `최근 관심 직무 공고 ${r.window.length}건 요건 집계`, r.top.length ? `자주 나오는 요건: ${r.top.slice(0, 3).map((t) => `${compLabel(t.comp)} ${t.hits}/${r.window.length}`).join(", ")}` : "두드러지게 반복되는 요건이 없어요.", 1300, r.window.map((j) => `${coName(j.companyId)} ${j.title}`), [{ name: "jobs.count_requirements", input: `window=${MARKET_WINDOW}, min=${MARKET_MIN_HITS}`, output: r.top.map((t) => `${t.comp}:${t.hits}`).join(", ") || "-" }]);
  const place = step("Career Matcher", "경력기술서 위치 확인", r.signal ? fixJosa(`'${r.signal.projectName}'이(가) ${r.signal.fromIndex < 0 ? "경력기술서에 없어요" : `${r.signal.fromIndex + 1}번째에 있어요`}.`) : "자주 찾는 경험이 이미 앞쪽에 있거나 경력에 없어요.", 700, [resume.title, "내 경험"], [{ name: "resume.project_order", input: resume.title, output: projectOrder(resume.html).slice(0, 3).join(" / ") || "-" }]);
  if (r.code !== "MARKET_BURIED" && r.code !== "MARKET_PROOF_MISSING") return finishSignal(state, event, nowIso, { code: r.code, title, job, steps: [scan, place] });
  const s = r.signal!;
  if (r.code === "MARKET_PROOF_MISSING") {
    return finishSignal(state, event, nowIso, { code: r.code, title, job, steps: [scan, place], holdHref: `/career/experience`, reason: fixJosa(`'${s.projectName}'은(는) 요즘 ${s.label} 요건(${s.hits}/${s.window}건)과 맞지만 성과 수치·역할이 비어 있어요. 이 프로젝트에서 어떤 결과를 냈나요?`) });
  }
  const dupKey = `${state.userId}:market:${hash(`${s.competency}|${s.jobIds.join(",")}|${s.beforeOrder.join("|")}`)}`;
  if (state.processedKeys.includes(dupKey)) return finishSignal(state, event, nowIso, { code: "SIGNAL_DUPLICATE", title, job, steps: [scan], reason: "같은 공고 흐름과 같은 경력기술서로 이미 제안했어요. 추가 작업이 없어요." });
  const approval = makeSignalApproval(state, {
    job, version: latest(state, job.id)?.version ?? 1, kind: "숨은 강점 제안", nowIso,
    change: fixJosa(`최근 관심 직무 공고 ${s.window}건 중 ${s.hits}건이 '${s.label}'을(를) 필수로 요구해요.`),
    output: fixJosa(`'${s.projectName}'을(를) ${s.resumeTitle} 첫 번째 프로젝트로 올리기`), signal: s, to: s.resumeTitle, title: `숨은 강점 · ${s.resumeTitle}`,
  });
  const res = finishSignal({ ...state, processedKeys: [...state.processedKeys, dupKey] }, event, nowIso, {
    code: "MARKET_BURIED", title, job, approval,
    steps: [scan, place, step("Resume Editor", "프로젝트 순서 수정안 작성·승인 요청", "앞으로 올리는 수정안을 만들고 승인 요청을 올렸어요.", 800, [resume.title], [{ name: "approval.create", input: "ttl=7d", output: "대기" }], { name: "strength_move.md", content: `# strength_move.md\n- 이유: ${s.label} ${s.hits}/${s.window}건\n- 이동: ${s.fromIndex < 0 ? "추가" : `${s.fromIndex + 1}번째`} → 1번째\n- 근거: ${s.projectProof}` })],
  });
  return res;
}

/* ═════════════ 승인 후 반영 (스토어에서 호출) ═════════════ */

function replaceLine(html: string, projectId: string, projects: Project[], line: string) {
  const lines = projectLines(html, projects).filter((l) => l.projectId === projectId);
  if (!lines.length) return html;
  const texts = line.replace(RESULT, "").split("\n");
  // 여러 줄로 적은 문서는 줄마다, 한 줄로 적은 문서는 그 문서의 이름표를 그대로 두고 바꾼다
  return blocksToHtml(htmlToBlocks(html).flatMap((b) => {
    const at = lines.find((l) => l.blockIds.includes(b.id));
    if (!at) return [b];
    if (at.blockIds.length === 1) return [{ ...b, text: `${b.text.match(RESULT)?.[0] ?? ""}${texts.join(" / ")}` }];
    return b.id === at.blockIds[0] ? [b, ...texts.map((text, i) => ({ ...b, id: `${b.id}-${i}`, tag: "li" as const, text }))] : [];
  }));
}

/** 프로젝트를 Project Experience 맨 앞으로 옮긴다 (없으면 등록된 원본으로 추가) */
export function moveProjectFirst(html: string, project: Project) {
  const blocks = htmlToBlocks(html);
  const start = blocks.findIndex((b) => b.tag === "h3" && b.section === "Project Experience");
  if (start < 0) return html;
  const sectionEnd = (() => { const i = blocks.findIndex((b, k) => k > start && b.tag === "h2"); return i < 0 ? blocks.length : i; })();
  const groups: Block[][] = [];
  for (let i = start; i < sectionEnd; i++) {
    if (blocks[i].tag === "h3") groups.push([blocks[i]]);
    else groups[groups.length - 1]?.push(blocks[i]);
  }
  const idx = groups.findIndex((g) => hasTitle(project, g[0].text));
  const moved = idx >= 0 ? groups[idx] : projectBlock(project).map((b, k) => ({ ...b, id: `new-${k}`, section: "Project Experience" }) as Block);
  const rest = groups.filter((_, k) => k !== idx);
  const next = [...blocks.slice(0, start), ...moved, ...rest.flat(), ...blocks.slice(sectionEnd)];
  return blocksToHtml(next);
}

export interface EffectInput { approval: ApprovalRequest; applications: Application[]; resumes: Resume[]; projects: Project[]; userId: string; nowIso: string }
export interface EffectOutput { applications?: Application[]; resumes?: Resume[]; applicationId?: string; summary: string }

/** 승인된 결과물을 사용자 작업 공간에 반영 (한 번만 호출됨: 엔진 approve가 APPROVED일 때) */
export function applySignalEffect({ approval: a, applications, resumes, projects, userId, nowIso }: EffectInput): EffectOutput | null {
  const s = a.signal;
  if (!s) return null;
  const version = (r: Resume, html: string, label: string): Resume => appendResumeVersion(r, { id: rid("ver"), label, createdAt: nowIso, html, source: "AI 수정안 반영" });
  if (s.type === "retry") {
    const existing = applications.find((x) => x.jobId === a.jobId);
    if (existing) return { applicationId: existing.id, summary: "이미 등록된 지원 건이에요." };
    const j = jobOf(a.jobId)!;
    const app: Application = {
      id: `app-${userId}-${j.id}`, userId, jobId: j.id, companyId: j.companyId, stage: "관심 기업", jobVersion: a.jobVersion, createdAt: nowIso, updatedAt: nowIso,
      deadline: latestDeadline(j), starred: true, notes: `재도전: ${s.prevTitle} (${s.prevStage}) 이후 지원`, history: [{ at: nowIso, to: "관심 기업", note: "재도전 승인" }],
      aiStatus: "최신", hrMails: [], retryOf: s,
    };
    return { applications: [app, ...applications], applicationId: app.id, summary: "관심 공고로 등록하고 재도전 전략을 지원 건에 저장했어요." };
  }
  if (s.type === "disclosure") {
    const next = applications.map((x) => (x.id !== s.applicationId || (x.insights ?? []).some((i) => i.disclosureId === s.disclosureId) ? x : {
      ...x, updatedAt: nowIso, insights: [{ id: rid("ins"), disclosureId: s.disclosureId, title: s.title, summary: s.summary, link: s.link, points: s.points, approvedAt: nowIso }, ...(x.insights ?? [])],
    }));
    return { applications: next, applicationId: s.applicationId, summary: "지원 건에 면접 포인트를 저장했어요." };
  }
  if (s.type === "consistency") {
    let out = resumes;
    for (const it of s.items) {
      const line = it.chosenLine ?? it.recommendedLine;
      if (!line) continue;
      const targets = new Set(it.entries.filter((entry) => {
        const current = resumes.find((resume) => resume.id === entry.resumeId && resume.userId === userId);
        return current && projectLines(current.html, projects).some((project) => project.projectId === it.projectId && project.line === entry.line);
      }).map((entry) => entry.resumeId));
      if (targets.size !== it.entries.length) continue;
      out = out.map((r) => (targets.has(r.id) ? { ...r, html: replaceLine(r.html, it.projectId, projects, line) } : r));
    }
    out = out.map((r) => {
      const before = resumes.find((x) => x.id === r.id)!;
      return r.html !== before.html ? version(before, r.html, "일관성 경보 반영") : r;
    });
    const changed = out.filter((r) => r !== resumes.find((x) => x.id === r.id)).length;
    return { resumes: out, summary: `프로젝트 ${s.items.length}건의 수치를 문서 ${changed}개에서 하나로 통일했어요.` };
  }
  if (s.type === "market") {
    const p = projects.find((x) => x.id === s.projectId);
    if (!p) return null;
    const out = resumes.map((r) => (r.id === s.resumeId ? version(r, moveProjectFirst(r.html, p), `숨은 강점 반영: ${p.name} 앞으로`) : r));
    return { resumes: out, summary: fixJosa(`'${p.name}'을(를) 첫 번째 프로젝트로 올렸어요.`) };
  }
  return null;
}

function latestDeadline(j: JobPosting) {
  return j.versions[j.versions.length - 1]?.deadline ?? j.deadline;
}

/** 화면에서 사건을 만들 때 쓰는 스냅샷 */
export const toSnapshots = (rs: Resume[]): ResumeSnapshot[] => rs.filter((r) => r.kind === "경력기술서").map((r) => ({ id: r.id, title: r.title, jobId: r.jobId, html: r.html }));
