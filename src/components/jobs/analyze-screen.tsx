"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bell, BellRing, Bookmark, BookmarkCheck, Clock, FileText, History, MapPin, Sparkles, Wallet } from "lucide-react";
import { services } from "@/services";
import { useData, useUserData } from "@/stores/data";
import { recordId, upsertRecord } from "@/features/job-history";
import { RecordCard, recordVia, useAllRecords, useRecordSave } from "@/components/jobs/job-records";
import { JobNextStep } from "@/components/journey/journey";
import { AnalyzeInput, ANALYZE_KEY, isUrlOnly, type ImportSource } from "@/components/dashboard/analyze-input";
import { RunView } from "@/components/agents/run-view";
import { Badge, Card, MockBadge, PageHeader } from "@/components/ui/primitives";
import { BackendResultCard } from "@/components/agents/backend-result-card";
import { latestVersion } from "@/features/agent/engine";
import { JOBS } from "@/mocks/jobs";
import { dday, fmtDate } from "@/lib/utils";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlay";
import { DayTimeline, LeaderView, LongTerm, MatchPanel } from "@/components/jobs/analysis";
import { matchJob } from "@/features/analysis";
import { makeAnalysisRun } from "@/features/agent/display-run";
import { compLabel } from "@/mocks/competencies";
import { ROLES } from "@/mocks/roles";
import { COMPANIES } from "@/mocks/companies";
import type { AgentRun, MatchResult } from "@/types";
import { cn } from "@/lib/utils";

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
  return <AnalyzeInner key={`${jobId ?? ""}?${sp.toString()}`} jobId={jobId} />;
}

function AnalyzeInner({ jobId }: { jobId?: string }) {
  const sp = useSearchParams();
  const { d, user } = useUserData();
  const [phase, setPhase] = React.useState<"input" | "running" | "done">("input");
  const [res, setRes] = React.useState<Result | null>(null);
  const [run, setRun] = React.useState<AgentRun | null>(null);
  const [segment, setSegment] = React.useState<"신입" | "경력">("경력");
  const [source, setSource] = React.useState<ImportSource | null>(null);
  const tabParam = sp.get("tab");
  const [tab, setTab] = React.useState(tabParam === "day" || tabParam === "match" ? tabParam : "analysis");
  const [recId, setRecId] = React.useState("");
  const update = useData((s) => s.update);
  const { isSaved, toggle: toggleSave } = useRecordSave();
  const instant = sp.get("instant") === "1";
  const start = React.useCallback((input: { text?: string; jobId?: string; segment?: "신입" | "경력"; url?: string; source?: ImportSource }) => {
    if (!input.jobId && isUrlOnly(input.text || input.url || "")) return;
    void services.jobs.analyzeJob({ jobId: input.jobId, text: input.text }).then((r) => {
      const seg = input.segment ?? "경력";
      setSegment(seg);
      setSource(input.source ?? null);
      setRes(r);
      setRun(makeAnalysisRun({ title: `${r.companyName} · ${r.title}`, projectCount: d.projects.filter((p) => !p.archived).length, companyName: r.companyName, hasJob: !!r.job, parsedReq: r.version.required.length, userName: user.name.slice(1) }));
      setPhase(instant ? "done" : "running");
      // 분석 기록에 남긴다 (같은 공고·같은 본문은 한 줄로 합쳐 맨 위로)
      const m = matchJob({ jobId: r.job?.id ?? "custom", userId: d.userId, roleKey: r.roleKey, version: r.version, projects: d.projects, profile: d.profile });
      const id = recordId({ jobId: r.job?.id, text: input.text });
      setRecId(id);
      update((dd) => ({ jobHistory: upsertRecord(dd.jobHistory, {
        id, kind: r.job ? "catalog" : "custom", via: jobId ? "search" : "direct", jobId: r.job?.id, companyName: r.companyName, title: r.title, roleKey: r.roleKey,
        text: r.job ? undefined : input.text?.slice(0, 20000), segment: seg, source: input.source, at: new Date().toISOString(),
        requiredMet: m.requiredMet, requiredTotal: m.requiredTotal,
      }) }));
    });
  }, [d.projects, d.profile, d.userId, user.name, instant, update, jobId]);

  const started = React.useRef(false);
  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    const raw = sessionStorage.getItem(ANALYZE_KEY);
    const job = jobId ?? sp.get("job");
    if (raw) { sessionStorage.removeItem(ANALYZE_KEY); start(JSON.parse(raw)); }
    else if (job) start({ jobId: job });
  }, [sp, start, jobId]);

  const match: MatchResult | null = React.useMemo(() => res ? matchJob({ jobId: res.job?.id ?? "custom", userId: d.userId, roleKey: res.roleKey, version: res.version, projects: d.projects, profile: d.profile }) : null, [res, d]);

  // 예전 탭 링크(?tab=req, ?tab=kpi …)는 공고 분석 안의 그 항목으로 내려 준다
  React.useEffect(() => {
    if (phase !== "done" || !tabParam || !ANALYSIS_SECTIONS.some((x) => x.id === tabParam)) return;
    const t = setTimeout(() => document.getElementById(`sec-${tabParam}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    return () => clearTimeout(t);
  }, [phase, tabParam]);

  // 공고를 열고 들어온 경우엔 입력창을 잠깐도 보여 주지 않는다
  if (phase === "input") return jobId || sp.get("job") ? null : <InputPhase />;
  if (!res || !run || !match) return null;
  const rt = ROLES[res.roleKey];
  const a = res.analysis;
  const companyId = res.job?.companyId ?? COMPANIES.find((c) => c.name === res.companyName)?.id;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<><AiBadge label="AI 분석 · 무료" />{res.job ? <MockBadge label="가상 공고" /> : source ? <a href={source.url} target="_blank" rel="noreferrer"><Badge tone="success">실제 공고 · 출처 {source.source}</Badge></a> : <Badge tone="outline">직접 입력한 공고</Badge>}<Badge tone="outline">{segment} 기준</Badge><span>직무 분류 · {rt.name}</span></>}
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
      {phase === "running" ? (
        <div className="mx-auto max-w-[720px]"><RunView run={run} live speed={1.4} onDone={() => setTimeout(() => setPhase("done"), 400)} /></div>
      ) : (
        <Tabs value={tab} onValueChange={setTab} id="analysis-tabs" className="scroll-mt-32">
          <TabsList>
            {[["analysis", "공고 분석"], ["day", "입사 후 미리보기"], ["match", "나와의 적합도"]].map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}
          </TabsList>
          <div className="pt-2">
            {/* 공고 분석: 8개 항목을 한 페이지에 위에서 아래로. 공고에 적힌 그대로(원문)와 AI가 만든 것(AI 분석)을 배지로 구분 */}
            <TabsContent value="analysis">
              <JumpBar items={ANALYSIS_SECTIONS} />
              <div className="space-y-12 pt-6">
                <Sec s={ANALYSIS_SECTIONS[0]}>
                  <div className="grid gap-4 lg:grid-cols-3">
                    <Card className="p-6 lg:col-span-2"><div className="text-[13px] text-muted">한 줄 요약</div><p className="mt-2 text-[17px] leading-relaxed">{a.overview}</p>
                      <div className="mt-5 grid gap-3 sm:grid-cols-3">{[["필수요건", `${a.required.length}개`], ["우대사항", `${a.preferred.length}개`], ["나의 필수요건 근거", `${match.requiredMet}/${match.requiredTotal}`]].map(([k, v]) => <div key={k} className="rounded-[10px] bg-surface-2 p-3"><div className="text-[12px] text-muted">{k}</div><div className="num mt-1 text-[20px] font-bold">{v}</div></div>)}</div>
                    </Card>
                    <Card className="p-6"><div className="text-[13px] text-muted">감지된 핵심 키워드</div><div className="mt-3 flex flex-wrap gap-1.5">{(res.parsed?.detected ?? a.competencies.map((c) => ({ key: c.key, hits: 1 }))).slice(0, 10).map((c) => <Badge key={c.key} tone="primary">{compLabel(c.key)}</Badge>)}</div>
                      <div className="mt-5 text-[13px] text-muted">제출 서류</div><div className="mt-1 text-[14px]">{res.version.documents?.join(", ") ?? <span className="text-warning">공고에 표기 없음 — 확인 필요</span>}</div>
                    </Card>
                  </div>
                </Sec>
                <Sec s={ANALYSIS_SECTIONS[1]}>
                  <Card className="p-2"><ol className="divide-y divide-border">{a.responsibilities.map((r, i) => <li key={r.text} className="flex gap-3 px-4 py-3.5 text-[15px]"><span className="num w-5 shrink-0 font-semibold text-primary">{i + 1}</span><span>{r.text}</span></li>)}</ol></Card>
                  <button type="button" onClick={() => { setTab("day"); requestAnimationFrame(() => document.getElementById("sec-interp")?.scrollIntoView({ behavior: "smooth", block: "start" })); }} className="mt-2 text-[13px] text-primary hover:underline">이 업무가 실제로 무슨 일인지 → 입사 후 미리보기 › 주요 업무 해석</button>
                </Sec>
                <Sec s={ANALYSIS_SECTIONS[2]}><Card className="p-6"><ul className="space-y-3">{a.competencies.map((c) => <li key={c.key} className="grid grid-cols-[150px_1fr_44px] items-center gap-3 text-[14px]"><span>{c.label}</span><span className="h-2 overflow-hidden rounded-full bg-surface-3"><span className="block h-full rounded-full bg-primary" style={{ width: `${c.weight}%` }} /></span><span className="num text-right text-muted">{c.weight}</span></li>)}</ul><p className="mt-4 text-[12px] text-muted">필수요건(가중치 2)·우대사항(1)·직무 특성에서 계산한 상대 중요도예요.</p></Card></Sec>
                <Sec s={ANALYSIS_SECTIONS[3]}><ReqCards list={a.required} label="필수" /></Sec>
                <Sec s={ANALYSIS_SECTIONS[4]}><ReqCards list={a.preferred} label="우대" /></Sec>
                <Sec s={ANALYSIS_SECTIONS[5]}><div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{a.terms.map((t) => <Card key={t.term} className="p-5"><div className="text-[15px] font-semibold">{t.term}</div><p className="mt-1.5 text-[13px] leading-relaxed text-fg-2">{t.desc}</p></Card>)}</div></Sec>
                <Sec s={ANALYSIS_SECTIONS[6]}><Card className="overflow-hidden"><table className="w-full text-[14px]"><thead><tr className="border-b border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="px-5 py-2.5 font-medium">과거 경력</th><th className="px-5 py-2.5 font-medium">도움이 되는 이유</th></tr></thead><tbody>{a.helpfulCareers.map((h) => <tr key={h.career} className="border-b border-border last:border-0"><td className="px-5 py-3.5 font-medium">{h.career}</td><td className="px-5 py-3.5 text-fg-2">{h.why}</td></tr>)}</tbody></table></Card></Sec>
                <Sec s={ANALYSIS_SECTIONS[7]}><div className="grid gap-3 md:grid-cols-3 lg:grid-cols-5">{a.kpis.map((k) => <Card key={k.name} className="p-5"><div className="text-[14px] font-semibold">{k.name}</div><p className="mt-1 text-[12px] text-fg-2">{k.desc}</p></Card>)}</div></Sec>
              </div>
            </TabsContent>
            {/* 입사 후 미리보기: 하루 → 장기 업무 → 현직자의 시선 → 주요 업무 해석을 위에서 아래로 */}
            <TabsContent value="day">
              <JumpBar items={PREVIEW_SECTIONS} />
              <div className="space-y-12 pt-6">
                <Sec s={PREVIEW_SECTIONS[0]}><DayTimeline a={a} /></Sec>
                <Sec s={PREVIEW_SECTIONS[1]}><LongTerm a={a} /></Sec>
                <Sec s={PREVIEW_SECTIONS[2]}><LeaderView a={a} companyName={res.companyName} title={res.title} /></Sec>
                <Sec s={PREVIEW_SECTIONS[3]}>
                  <div className="grid gap-3 md:grid-cols-2">{a.responsibilities.map((r) => <Card key={r.text} className="p-5"><div className="text-[15px] font-semibold">{r.text}</div><p className="mt-2 text-[13px] leading-relaxed text-fg-2">{r.meaning}</p></Card>)}</div>
                </Sec>
              </div>
            </TabsContent>
            <TabsContent value="match" className="pt-4">
              <div className="mb-4 flex items-center gap-2 text-[13px] text-muted"><AiBadge />내 프로젝트를 공고의 필수요건·우대사항과 하나씩 맞춰 봤어요.</div>
              {res.job && <BackendResultCard view="match" className="mb-5 p-5" />}
              <MatchPanel m={match} jobId={res.job?.id} companyId={companyId} />
            </TabsContent>
          </div>
          {/* STEP 1 → 2: 분석을 다 보고 나면 기업 분석으로 */}
          <JobNextStep className="mt-10" jobId={res.job?.id} companyName={res.companyName} recId={recId} />
        </Tabs>
      )}
    </div>
  );
}

/** 입력 단계: JD 입력창 + 최근·저장한 분석으로 바로 들어가는 줄 */
function InputPhase() {
  // 이 화면의 '이어서 보기'는 여기서 직접 분석한 공고만 (공고 검색에서 저장한 공고는 관심 공고에서)
  const all = useAllRecords().filter((r) => recordVia(r) === "direct");
  const { isSaved } = useRecordSave();
  const recent = [...all].filter((r) => r.at).sort((a, b) => b.at.localeCompare(a.at));
  const saved = all.filter((r) => isSaved(r));
  const show = [...saved, ...recent.filter((r) => !isSaved(r))].slice(0, 4);
  return (
    <div className="mx-auto max-w-[920px] pt-2">
      <PageHeader title="공고 직접 분석" desc={<>공고 검색에 없는 공고, 다른 사이트에서 본 공고도 분석할 수 있어요.<br />채용 페이지 <b className="font-semibold text-fg">URL</b>을 붙여넣으면 본문을 불러오고(지금은 Greenhouse·Lever), 그 밖의 공고는 <b className="font-semibold text-fg">본문을 복사해 붙여넣거나</b> + 버튼으로 PDF·TXT를 올려 주세요. 분석이 끝나면 입사 후 미리보기와 나와의 적합도를 볼 수 있고, 저장하면 관심 공고에 모여요.</>} eyebrow={<Badge tone="success">무료 기능</Badge>} />
      <AnalyzeInput />
      {show.length > 0 && (
        <section className="mt-10" aria-label="최근·저장한 분석">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-[15px] font-semibold">이어서 보기 <span className="ml-1 text-[12px] font-normal text-muted">여기서 분석한 공고</span></div>
            <Link href="/jobs/history" className="inline-flex items-center gap-1 text-[13px] text-primary hover:underline"><History className="size-3.5" />관심 공고 보기</Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">{show.map((r) => <RecordCard key={r.id} r={r} compact />)}</div>
        </section>
      )}
    </div>
  );
}

function ReqCards({ list, label }: { list: { id: string; text: string; competencies: string[] }[]; label: string }) {
  return (
    <ul className="space-y-2">
      {list.map((r, i) => (
        <li key={r.id} className={cn("flex flex-wrap items-center gap-3 rounded-[12px] border border-border bg-surface px-5 py-4")}>
          <Badge tone={label === "필수" ? "dark" : "outline"} size="sm">{label} {i + 1}</Badge>
          <span className="flex-1 text-[14px] font-medium">{r.text}</span>
          <span className="flex flex-wrap gap-1">{r.competencies.map((c) => <Badge key={c} size="sm" tone="primary">{compLabel(c as never)}</Badge>)}</span>
        </li>
      ))}
      {!list.length && <li className="text-[13px] text-muted">공고에서 해당 항목을 찾지 못했어요.</li>}
    </ul>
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
type SecDef = { id: string; label: string; kind: "src" | "ai"; desc?: string };
const ANALYSIS_SECTIONS: SecDef[] = [
  { id: "overview", label: "직무 개요", kind: "ai", desc: "이 공고가 어떤 자리인지 한눈에" },
  { id: "tasks", label: "주요 업무", kind: "src", desc: "공고에 적힌 담당 업무" },
  { id: "comp", label: "요구 역량", kind: "ai", desc: "공고 문장에서 뽑아 낸 역량과 상대 중요도" },
  { id: "req", label: "필수사항", kind: "src", desc: "공고의 자격 요건과 연결된 역량" },
  { id: "pref", label: "우대사항", kind: "src", desc: "공고의 우대 사항과 연결된 역량" },
  { id: "terms", label: "산업 용어", kind: "ai", desc: "공고에 나온 용어를 쉽게 풀이" },
  { id: "careers", label: "적합한 과거 경험", kind: "ai", desc: "이 자리에 도움이 되는 이전 경력" },
  { id: "kpi", label: "예상 KPI", kind: "ai", desc: "입사 후 성과를 볼 만한 지표" },
];
const PREVIEW_SECTIONS: SecDef[] = [
  { id: "dayline", label: "입사 후 하루", kind: "ai", desc: "업무를 고르면 목적, 필요한 툴, 관련 부서, 준비할 역량을 볼 수 있어요." },
  { id: "longterm", label: "장기 업무 시뮬레이션", kind: "ai", desc: "입사 첫날부터 3년 차까지 예상 업무와 성장 역량" },
  { id: "leader", label: "현직자의 시선", kind: "ai", desc: "공개 자료에서 확인한 내용과 AI 추론을 배지로 구분해요." },
  { id: "interp", label: "주요 업무 해석", kind: "ai", desc: "공고에 적힌 업무가 실제로 무슨 일인지 풀어 봤어요." },
];

/** AI가 만든 내용 표시: 반짝이 + 'AI 분석' */
function AiBadge({ label = "AI 분석" }: { label?: string }) {
  return <Badge tone="primary" size="sm" title="공고를 바탕으로 AI가 해석·추론한 내용이에요"><Sparkles />{label}</Badge>;
}
function SrcBadge() {
  return <Badge tone="outline" size="sm" title="공고에 적힌 내용을 그대로 정리했어요"><FileText />공고 원문</Badge>;
}

function Sec({ s, children }: { s: SecDef; children: React.ReactNode }) {
  return (
    <section id={`sec-${s.id}`} aria-labelledby={`sec-${s.id}-h`} className="scroll-mt-[170px]">
      <div className="mb-3">
        <h2 id={`sec-${s.id}-h`} className="flex items-center gap-2 text-[18px] font-semibold tracking-tight md:text-[20px]">{s.label}{s.kind === "ai" ? <AiBadge /> : <SrcBadge />}</h2>
        {s.desc && <p className="mt-0.5 text-[13px] text-muted">{s.desc}</p>}
      </div>
      {children}
    </section>
  );
}

/** 긴 한 페이지에서 길 잃지 않게: 상단에 붙는 항목 바로가기 (지금 보는 항목 강조) */
function JumpBar({ items }: { items: SecDef[] }) {
  const [active, setActive] = React.useState(items[0].id);
  React.useEffect(() => {
    const els = items.map((x) => document.getElementById(`sec-${x.id}`)).filter((x): x is HTMLElement => !!x);
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActive(vis.target.id.slice(4));
    }, { rootMargin: "-180px 0px -55% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav aria-label="항목 바로가기" className="sticky top-[101px] z-20 -mx-1 border-b border-border bg-bg/90 px-1 py-2.5 backdrop-blur-md">
      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
        {items.map((x) => (
          <button key={x.id} type="button" aria-current={active === x.id ? "true" : undefined}
            onClick={() => { setActive(x.id); document.getElementById(`sec-${x.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
            className={cn("shrink-0 rounded-full px-3 py-1.5 text-[13px] transition", active === x.id ? "bg-fg font-medium text-bg" : "text-fg-2 hover:bg-surface-2")}>
            {x.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
