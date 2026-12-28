"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bell, BellRing, Building2, Bookmark, BookmarkCheck, Clock, History, MapPin, PenLine, Wallet } from "lucide-react";
import { callName } from "@/lib/my-workspace";
import { services } from "@/services";
import { useData, useUserData } from "@/stores/data";
import { recordId, setSaved } from "@/features/job-history";
import { AddToBoard } from "@/components/applications/add-to-board";
import { putRecord, withRecord } from "@/features/my-posting";
import { parseJobUrl } from "@/features/job-import/parse";
import { RecordCard, useAllRecords, useRecordSave } from "@/components/jobs/job-records";
import { AnalyzeInput, ANALYZE_KEY, type ImportSource } from "@/components/dashboard/analyze-input";
import { jobInputError, JOB_TEXT_LIMIT } from "@/features/job-import/input";
import { RunView } from "@/components/agents/run-view";
import { Badge, MockBadge, PageHeader, Skeleton } from "@/components/ui/primitives";
import { BackendResultCard } from "@/components/agents/backend-result-card";
import { latestVersion } from "@/features/agent/engine";
import { JOBS } from "@/mocks/jobs";
import { dday, fmtDate } from "@/lib/utils";
import { withJob } from "@/features/job-journey";
import { buttonVariants } from "@/components/ui/button";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlay";
import { FitPanel } from "@/components/jobs/fit-panel";
import { SigCard } from "@/components/jobs/sig-card";
import { JobGlance, PastedOriginal, PostingVersions, Tasks, ToolsNeeded } from "@/components/jobs/posting-sections";
import { aiSec, JumpBar, Sec, type SecDef } from "@/components/jobs/sections";
import { CareerGrowth, CareerTracks, MyDay, SolveProblem, type CareerPreview, type DayPreview } from "@/components/jobs/role-preview";
import { AiStatus } from "@/components/ai/ai-status";
import { postingOf, type AiPosting, type GlanceAi, type NeedsAi, type WorksAi } from "@/features/site-ai/client";
import { together, useSiteAi } from "@/features/site-ai/use-site-ai";
import { dartInfo } from "@/features/company-match";
import { ROLE_INSIGHT } from "@/mocks/role-insight";
import { analyzeVersion, matchJob } from "@/features/analysis";
import { applyRagMatch } from "@/features/rag/match";
import { useRagMatch } from "@/features/rag/use-rag-match";
import { makeAnalysisRun } from "@/features/agent/display-run";
import { ROLES } from "@/mocks/roles";
import { COMPANIES } from "@/mocks/companies";
import type { AgentRun, MatchResult, RoleKey } from "@/types";
import { cn } from "@/lib/utils";

type AnalysisInput = { text?: string; jobId?: string; segment?: "신입" | "경력"; source?: ImportSource; filename?: string };

type Result = Awaited<ReturnType<typeof services.jobs.analyzeJob>>;

/**
 * 공고 분석 화면 (실행 기록 → 직무 개요·…·입사 후 미리보기·나와의 적합도 탭).
 * - /jobs/[id]: 공고 검색에서 연 공고 (jobId)
 * - /jobs/analyze: 공고 직접 분석 (붙여넣은 본문) — 입력 단계부터
 */
export function AnalyzeScreen({ jobId }: { jobId?: string }) {
  return <React.Suspense><Keyed jobId={jobId} /></React.Suspense>;
}

function Keyed({ jobId }: { jobId?: string }) {
  const sp = useSearchParams();
  const key = new URLSearchParams(sp.toString());
  key.delete("tab");
  return <AnalyzeInner key={`${jobId ?? ""}?${key.toString()}`} jobId={jobId} />;
}

function AnalyzeInner({ jobId }: { jobId?: string }) {
  const sp = useSearchParams();
  const { d, user } = useUserData();
  const [phase, setPhase] = React.useState<"input" | "loading" | "running" | "done">("input");
  const [error, setError] = React.useState("");
  const [filename, setFilename] = React.useState<string>();
  const [res, setRes] = React.useState<Result | null>(null);
  const [run, setRun] = React.useState<AgentRun | null>(null);
  const [segment, setSegment] = React.useState<"신입" | "경력">("경력");
  const [source, setSource] = React.useState<ImportSource | null>(null);
  const tabParam = sp.get("tab");
  const tab = tabParam === "day" || tabParam === "match" ? tabParam : "analysis";
  const setTab = (value: string) => { const q = new URLSearchParams(window.location.search); q.set("tab", value); window.history.replaceState(null, "", `?${q}`); };
  const [recId, setRecId] = React.useState("");
  const [rawText, setRawText] = React.useState("");
  const update = useData((s) => s.update);
  const { isSaved, toggle: toggleSave } = useRecordSave();
  const instant = sp.get("instant") === "1";
  const start = React.useCallback((input: AnalysisInput) => {
    setRawText(typeof input.text === "string" ? input.text : "");
    const issue = input.jobId
      ? (JOBS.some((job) => job.id === input.jobId) ? undefined : "이 공고를 찾을 수 없어요. 검색에서 다시 열거나 공고 본문을 붙여넣어 주세요.")
      : jobInputError(typeof input.text === "string" ? input.text : "");
    if (issue) { setError(issue); return; }
    setPhase("loading");
    void services.jobs.analyzeJob({ jobId: input.jobId, text: input.text }).then((result) => {
      const job = result.job;
      const latest = job ? latestVersion(d, job.id) : undefined;
      const r = job && latest ? {
        ...result, version: latest, title: latest.title,
        analysis: { ...analyzeVersion(job.roleKey, latest, result.companyName, latest.title), jobId: job.id },
      } : result;
      const postingSegment = job?.segment === "무관" ? undefined : job?.segment;
      const seg = input.segment ?? postingSegment ?? (d.profile.segment || "경력");
      setSegment(seg);
      setSource(input.source ?? null);
      setRes(r);
      setFilename(input.filename);
      setRun(makeAnalysisRun({ title: `${r.companyName} · ${r.title}`, projectCount: d.projects.filter((p) => !p.archived).length, companyName: r.companyName, hasJob: !!r.job, parsedReq: r.version.required.length, userName: callName(user.name) }));
      // 실제 분석 기록이 있는 공고만 다시 실행 과정을 생략한다. 관심 공고로 저장만 한 경우에는 첫 분석 과정을 보여 준다.
      const seen = (d.jobHistory ?? []).some((h) => h.id === recordId({ jobId: r.job?.id, text: input.text }));
      setPhase(instant || seen ? "done" : "running");
      // 분석 기록에 남긴다 (같은 공고·같은 본문은 한 줄로 합쳐 맨 위로)
      const m = matchJob({ jobId: r.job?.id ?? "custom", userId: d.userId, roleKey: r.roleKey, version: r.version, projects: d.projects, profile: d.profile });
      const id = recordId({ jobId: r.job?.id, text: input.text });
      setRecId(id);
      update((dd) => putRecord(dd, {
        id, kind: r.job ? "catalog" : "custom", via: jobId ? "search" : "direct", jobId: r.job?.id, companyName: r.companyName, title: r.title, roleKey: r.roleKey,
        text: r.job ? undefined : input.text?.slice(0, JOB_TEXT_LIMIT), segment: seg, source: input.source, filename: input.filename, at: new Date().toISOString(),
        requiredMet: m.requiredMet, requiredTotal: m.requiredTotal,
      }));
    }).catch(() => setError("분석을 완료하지 못했어요. 잠시 후 다시 시도해 주세요."));
  }, [d.projects, d.profile, d.userId, d.jobHistory, d.jobVersions, d.knownVersions, user.name, instant, update, jobId]);

  const started = React.useRef(false);
  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (jobId) { start({ jobId }); return; }
    const job = sp.get("job");
    let input: AnalysisInput | null = null;
    try {
      const raw = sessionStorage.getItem(ANALYZE_KEY);
      if (raw) {
        sessionStorage.removeItem(ANALYZE_KEY);
        input = JSON.parse(raw);
        if (!input || typeof input !== "object") throw new Error("invalid analysis input");
      }
    } catch {
      if (!job) { setError("이전 입력을 불러오지 못했어요. 공고를 다시 입력해 주세요."); return; }
    }
    if (input && (!job || job === input.jobId)) start(input);
    else if (job) start({ jobId: job });
  }, [sp, start, jobId]);

  const first: MatchResult | null = React.useMemo(() => res ? matchJob({ jobId: res.job?.id ?? "custom", userId: d.userId, roleKey: res.roleKey, version: res.version, projects: d.projects, profile: d.profile }) : null, [res, d]);

  // 1차 결과(역량 낱말) 위에, 서버가 내 경험 글에서 근거를 찾아 판단한 결과를 덮어쓴다
  const { state: rag, retry: ragRetry } = useRagMatch(res?.version ?? null, d.projects, d.profile);
  const match = React.useMemo(() => first && rag.status === "done" ? applyRagMatch(first, rag.result, d.projects) : first, [first, rag, d.projects]);
  const met = match?.judgedBy === "ai" ? match.requiredMet : null;
  React.useEffect(() => {
    if (met === null || !recId) return;
    update((dd) => ({ jobHistory: (dd.jobHistory ?? []).map((r) => (r.id === recId && r.requiredMet !== met ? { ...r, requiredMet: met } : r)) }));
  }, [met, recId, update]);

  // 공고를 AI가 읽고 풀어 쓴 내용. 못 쓰면 직무별로 준비한 기본 안내를 보여 준다
  const knownCompany = res ? res.job?.companyId ?? COMPANIES.find((c) => c.name === res.companyName)?.id : undefined;
  const posting = res ? postingOf({ companyName: res.companyName, title: res.title, version: { ...res.version, responsibilities: res.analysis.responsibilities.map((x) => x.text) }, companyId: knownCompany, companyInfo: res.job ? undefined : dartInfo(knownCompany), text: rawText }) : null;
  // 한 번에 다 쓰면 오래 걸려서 셋을 동시에 부르고, 먼저 끝난 것부터 보여 준다
  const glance = useSiteAi<GlanceAi>("posting", posting && { posting, part: "glance" });
  const needs = useSiteAi<NeedsAi>("posting", posting && { posting, part: "needs" });
  const works = useSiteAi<WorksAi>("posting", posting && { posting, part: "works" });

  // 예전 탭 링크(?tab=req, ?tab=kpi …)는 공고 분석 안의 그 항목으로 내려 준다
  React.useEffect(() => {
    const legacy: Record<string, string> = { overview: "glance", what: "glance", comp: "glance" };
    const target = tabParam ? legacy[tabParam] ?? tabParam : null;
    if (phase !== "done" || !target || !ANALYSIS_SECTIONS.some((x) => x.id === target)) return;
    const t = setTimeout(() => document.getElementById(`sec-${target}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    return () => clearTimeout(t);
  }, [phase, tabParam]);

  // 공고를 열고 들어온 경우엔 입력창을 잠깐도 보여 주지 않는다. 읽지 못한 입력은 이유와 함께 입력창으로 돌려보낸다
  if (error || (phase === "input" && !jobId && !sp.get("job"))) return <InputPhase error={error} initialValue={rawText} />;
  if (phase === "loading" || phase === "input" || !res || !run || !match) return <Loading />;
  const rt = ROLES[res.roleKey];
  const a = {
    ...res.analysis, overview: glance.data?.overview ?? res.analysis.overview,
    responsibilities: res.analysis.responsibilities.map((x, i) => ({ ...x, meaning: works.data?.tasks[i] || x.meaning })),
  };
  const meaning = works.data ? "ai" : works.loading ? "wait" : "guide";
  const versions = res.job ? d.jobVersions[res.job.id] ?? res.job.versions : undefined;
  const isRepresentative = res.job?.id === "lg-tvod" || res.job?.id === "samsung-gbs";
  const previewSections = isRepresentative ? PREVIEW_SECTIONS : PREVIEW_SECTIONS.slice(1);
  const jdText = rawText || [res.title, ...a.responsibilities.map((r) => r.text), ...a.required.map((r) => r.text), ...a.preferred.map((r) => r.text)].join("\n");
  const companyId = knownCompany;

  return (
    <div className="space-y-6">
      {sp.get("from") === "recommendations" && <Link href="/dashboard#recommended-jobs" className="inline-block text-sm text-primary hover:underline">맞춤 추천 공고로 돌아가기</Link>}
      <PageHeader
        eyebrow={<><Badge tone="primary">공고 분석</Badge>{res.job ? <MockBadge label="가상 공고" /> : source ? <a href={source.url} target="_blank" rel="noreferrer"><Badge tone="success">실제 공고 · 출처 {source.source}</Badge></a> : <Badge tone="outline">{filename ? `첨부 자료 · ${filename}` : "직접 입력한 공고"}</Badge>}<Badge tone="outline">{segment} 기준</Badge><span>직무 분류 · {rt.name}</span></>}
        title={<span className="inline-flex flex-wrap items-center gap-x-2">{res.companyName} · {res.title}
          {(() => { const rec = { kind: (res.job ? "catalog" : "custom") as "catalog" | "custom", jobId: res.job?.id, id: recId, saved: (d.jobHistory ?? []).find((x) => x.id === recId)?.saved ?? false }; const on = isSaved(rec); return (
            <button type="button" onClick={() => toggleSave(rec)} aria-pressed={on} disabled={!recId} aria-label={on ? "관심 공고에서 빼기" : "관심 공고에 저장"} title={on ? "저장됨 · 직무 탐색 › 관심 공고에 있어요" : "관심 공고에 저장"}
              className={cn("inline-flex size-9 items-center justify-center rounded-[10px] transition hover:bg-surface-2 disabled:opacity-40", on ? "text-primary" : "text-muted hover:text-fg")}>
              {on ? <BookmarkCheck className="size-[22px]" /> : <Bookmark className="size-[22px]" />}
            </button>
          ); })()}
        </span>}
        desc={a.overview}
      />
      {res.job && <JobMeta jobId={res.job.id} />}
      <div className="flex flex-wrap gap-2">
      {res.job && <Link href={withJob("/studio", res.job.id)} className={buttonVariants({ size: "sm" })}><PenLine />이 공고로 지원 시작</Link>}
      {/* 직접 넣은 공고: 최근 기록에서 밀려나지 않게 관심 공고에 담고 자기소개서로 이어 간다 */}
      {!res.job && recId && <Link href={withRecord("/studio/cover-letter", recId)} onClick={() => update((dd) => ({ jobHistory: setSaved(dd.jobHistory, recId, true) }))} className={buttonVariants({ size: "sm" })}><PenLine />이 공고로 지원 시작</Link>}
      {!res.job && recId && <AddToBoard recordId={recId} />}
      {companyId && <Link href={withJob(`/companies/${companyId}`, res.job?.id)} className={buttonVariants({ variant: "secondary", size: "sm" })}><Building2 />{res.companyName} 기업 분석</Link>}
      </div>
      {phase === "done" && !res.job && source && parseJobUrl(source.url) && <SigCard key={source.url} url={source.url} />}
      {phase === "running" ? (
        <div className="mx-auto max-w-[720px]"><RunView run={run} live speed={1.4} onDone={() => setTimeout(() => setPhase("done"), 400)} /></div>
      ) : (
        <Tabs value={tab} onValueChange={setTab} id="analysis-tabs" className="scroll-mt-32">
          <TabsList>
            {[["analysis", "채용공고 분석"], ["day", "입사 후 미리보기"], ["match", "나와의 적합도"]].map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}
          </TabsList>
          <div className="pt-2">
            {/* 공고 분석: 원문 → 한눈에 보기 → 업무 → 자격 요건 → 역량·도구 → 용어 → 과거 경험·KPI */}
            <TabsContent value="analysis">
              <JumpBar items={ANALYSIS_SECTIONS} />
              <AiStatus ai={together(glance, needs, works)} doing="AI가 공고를 읽고 풀어 쓰고 있어요." wait="끝난 것부터 보여 드려요. 5~15초쯤 걸려요." fallback="지금 보이는 풀이는 직무별로 준비한 기본 안내예요." className="mt-4" />
              <div className="space-y-12 pt-6">
                <Sec s={ANALYSIS_SECTIONS[0]}>{res.job ? <PostingVersions versions={versions ?? res.job.versions} current={d.knownVersions[res.job.id] ?? res.job.currentVersion} source={res.job.source} job={res.job} /> : <PastedOriginal text={rawText} source={source} />}</Sec>
                <Sec s={aiSec(ANALYSIS_SECTIONS[1], glance)}>{glance.loading ? <Skeleton className="h-64" /> : <JobGlance ai={glance.data} needs={needs.loading ? "wait" : needs.data} match={match} intro={res.parsed?.intro} roleKey={res.roleKey} companyName={res.companyName} companyId={companyId} job={res.job ?? undefined} competencies={glance.data?.competencies ?? a.competencies} required={a.required.map((r) => r.text)} preferred={a.preferred.map((r) => r.text)} counts={{ req: a.required.length, pref: a.preferred.length, met: match.requiredMet, total: match.requiredTotal }} />}</Sec>
                <Sec s={aiSec(ANALYSIS_SECTIONS[2], works)}><Tasks a={a} works={works.data?.works} jobId={res.job?.id} projects={d.projects} meaning={meaning} /></Sec>
                <Sec s={aiSec(ANALYSIS_SECTIONS[3], works)}>{works.loading ? <Skeleton className="h-32" /> : <ToolsNeeded ai={works.data} roleKey={res.roleKey} text={jdText} />}</Sec>
              </div>
            </TabsContent>
            {/* 입사 후 미리보기: 하루 → 장기 업무 → 현직자의 시선 → 주요 업무 해석을 위에서 아래로 */}
            <TabsContent value="day">
              <JumpBar items={previewSections} />
              <div className="space-y-12 pt-6">
                {isRepresentative && <Sec s={PREVIEW_SECTIONS[0]}><Tasks a={a} jobId={res.job?.id} projects={d.projects} examplesOnly meaning={meaning} /></Sec>}
                <Preview posting={posting!} roleKey={res.roleKey} companyName={res.companyName} />
              </div>
            </TabsContent>
            <TabsContent value="match">
              {res.job && <BackendResultCard view="match" jobId={res.job.id} className="mt-4 p-5" />}
              <FitPanel posting={posting!} m={match} rag={rag} onRetry={ragRetry} jobId={res.job?.id} companyId={companyId} companyName={res.companyName} title={res.title} roleKey={res.roleKey} responsibilities={a.responsibilities.map((r) => r.text)} careerMin={res.job?.careerMin} />
            </TabsContent>
          </div>
        </Tabs>
      )}
    </div>
  );
}

/** 입사 후 미리보기: 이 탭을 열 때만 AI를 부른다. 하루·문제와 성장·확장 직무를 나눠 동시에 부른다 */
function Preview({ posting, roleKey, companyName }: { posting: AiPosting; roleKey: RoleKey; companyName: string }) {
  const day = useSiteAi<DayPreview>("preview", { posting, part: "day" });
  const career = useSiteAi<CareerPreview>("preview", { posting, part: "career" });
  const base = ROLE_INSIGHT[roleKey];
  const wait = <Skeleton className="h-64" />;
  return (
    <>
      <AiStatus ai={together(day, career)} doing="AI가 이 공고로 입사했을 때의 모습을 그리고 있어요." fallback="'기본 안내' 표시가 붙은 항목은 직무별로 준비한 글이에요." />
      <Sec s={aiSec(PREVIEW_SECTIONS[1], day)}>{day.loading ? wait : <MyDay ins={day.data ?? base} />}</Sec>
      <Sec s={aiSec(PREVIEW_SECTIONS[2], day)}>{day.loading ? wait : <SolveProblem ins={day.data ?? base} />}</Sec>
      <Sec s={aiSec(PREVIEW_SECTIONS[3], career)}>{career.loading ? wait : <CareerGrowth ins={career.data ?? base} companyName={companyName} />}</Sec>
      <Sec s={aiSec(PREVIEW_SECTIONS[4], career)}>{career.loading ? wait : <CareerTracks ins={career.data ?? base} companyName={companyName} />}</Sec>
    </>
  );
}

/** 공고를 불러오는 아주 짧은 사이: 빈 화면 대신 결과 화면 모양의 자리를 먼저 보여 준다 */
function Loading() {
  return (
    <div className="space-y-6" role="status" aria-label="공고를 불러오는 중">
      <div className="space-y-3 pt-2">
        <div className="h-5 w-40 animate-pulse rounded-full bg-surface-2" />
        <div className="h-8 w-2/3 max-w-[520px] animate-pulse rounded-[10px] bg-surface-2" />
        <div className="h-4 w-full max-w-[720px] animate-pulse rounded-full bg-surface-2" />
      </div>
      <div className="flex gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-9 w-28 animate-pulse rounded-[10px] bg-surface-2" />)}</div>
      <div className="grid gap-4 md:grid-cols-2">{[0, 1].map((i) => <div key={i} className="h-40 animate-pulse rounded-[16px] bg-surface-2" />)}</div>
      <span className="sr-only">공고를 불러오고 있어요.</span>
    </div>
  );
}

/** 입력 단계: JD 입력창 + 최근·저장한 분석으로 바로 들어가는 줄 */
function InputPhase({ error, initialValue }: { error?: string; initialValue?: string }) {
  const all = useAllRecords();
  const { isSaved } = useRecordSave();
  const recent = [...all].filter((r) => r.at).sort((a, b) => b.at.localeCompare(a.at));
  const saved = all.filter((r) => isSaved(r));
  const show = [...saved, ...recent.filter((r) => !isSaved(r))].slice(0, 4);
  return (
    <div className="mx-auto max-w-[920px] pt-2">
      <PageHeader title="공고 직접 분석" desc="공고 검색에 없는 공고, 다른 사이트에서 본 공고도 분석할 수 있어요. 채용 페이지 URL을 붙여넣으면 본문을 불러오고(지금은 Greenhouse·Lever·Ashby·SmartRecruiters), 그 밖의 공고는 본문을 복사해 붙여넣거나 + 버튼으로 PDF·그림·TXT를 올려 주세요." eyebrow={<Badge tone="success">무료 기능</Badge>} />
      {error && <p role="alert" className="mb-3 text-sm text-error">{error}</p>}
      <AnalyzeInput initialValue={initialValue} />
      {show.length > 0 && (
        <section className="mt-10" aria-label="최근·저장한 분석">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-[15px] font-semibold">이어서 보기 <span className="ml-1 text-[12px] font-normal text-muted">저장 {saved.length} · 최근 {recent.length}</span></div>
            <Link href="/jobs/history" className="inline-flex items-center gap-1 text-[13px] text-primary hover:underline"><History className="size-3.5" />관심 공고 보기</Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">{show.map((r) => <RecordCard key={r.id} r={r} compact />)}</div>
        </section>
      )}
    </div>
  );
}

/** 공고 검색에서 연 공고: 근무지·마감·연봉과 변경 알림, 공고가 바뀌었으면 무엇이 바뀌었는지 */
function JobMeta({ jobId }: { jobId: string }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const job = JOBS.find((j) => j.id === jobId);
  if (!job) return null;
  const v = latestVersion(d, jobId);
  const mon = d.monitoredJobs.includes(jobId);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-fg-2">
        <span>{ROLES[job.roleKey].name}</span>
        <span>{job.segment}{job.careerMin ? ` · ${job.careerMin}년 이상` : ""}</span>
        <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{job.location} · {job.remote}</span>
        {job.salaryMin && <span className="inline-flex items-center gap-1"><Wallet className="size-3.5" />{job.salaryMin.toLocaleString()}~{job.salaryMax?.toLocaleString()}만원 (가상)</span>}
        <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{fmtDate(v.deadline ?? job.deadline)} 마감 <b className="text-error">{dday(v.deadline ?? job.deadline)}</b></span>
        <button type="button" onClick={() => { update((dd) => ({ monitoredJobs: mon ? dd.monitoredJobs.filter((x) => x !== jobId) : [...dd.monitoredJobs, jobId] })); toast(mon ? "변경 알림을 껐어요." : "공고가 바뀌면 알려 드릴게요."); }}
          aria-pressed={mon} className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12px] transition", mon ? "border-primary/40 bg-primary-surface text-primary" : "border-border hover:border-border-strong")}>
          {mon ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />}{mon ? "변경 알림 받는 중" : "변경 알림 받기"}
        </button>
      </div>
      {v.changeNote && job.versions.length > 1 && <div className="rounded-[12px] bg-warning-surface/60 px-4 py-2.5 text-[13px]"><b className="font-semibold text-warning">공고 변경</b> · {v.changeNote}</div>}
    </div>
  );
}

/* ── 한 페이지로 쌓는 항목들 ─────────────────────────────
 * src: 공고에 적힌 그대로 정리한 것 → '공고 원문'
 * ai:  AI가 해석·추론·계산한 것   → 'AI 분석'
 */
const ANALYSIS_SECTIONS: SecDef[] = [
  { id: "jd", label: "채용공고 원문", kind: "src", desc: "채용 사이트에 올라온 공고 그대로 · 바뀐 공고는 이전과 나란히 보여 드려요" },
  { id: "glance", label: "한눈에 보기", kind: "ai", desc: "왜 이 사람을 뽑으려 하는지 · 회사 특성 · 필수·우대 요건 · 요구 역량 · 지원 전에 준비할 것" },
  { id: "tasks", label: "주요 업무", kind: "ai", desc: "입사하면 실제로 무엇을 하게 되는지, 많이 할 일부터" },
  { id: "tools", label: "필요한 기술과 도구", kind: "ai", desc: "이 일을 하려면 알아야 할 기술과 쓰게 될 도구" },
];
const PREVIEW_SECTIONS: SecDef[] = [
  { id: "preview-evidence", label: "업무와 연결되는 내 경험", kind: "mine", desc: "예시 공고의 주요 업무와 관련 프로젝트를 나란히 볼 수 있어요." },
  { id: "dayline", label: "입사 후 나의 하루", kind: "ai", desc: "공고를 바탕으로 그려 본 예시 일과예요." },
  { id: "solve", label: "내가 실제로 해결하게 될 문제", kind: "ai", desc: "이 자리에서 바꾸게 될 일의 예시예요." },
  { id: "growth", label: "입사 후 나의 커리어 성장", kind: "ai", desc: "1년 · 3년 · 5년 · 10년 뒤의 모습" },
  { id: "tracks", label: "향후 확장할 수 있는 직무", kind: "ai", desc: "이 경험으로 옮겨 갈 수 있는 길" },
];
