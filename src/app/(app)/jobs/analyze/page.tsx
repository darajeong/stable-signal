"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, RotateCcw } from "lucide-react";
import { services } from "@/services";
import { useUserData } from "@/stores/data";
import { AnalyzeInput, ANALYZE_KEY } from "@/components/dashboard/analyze-input";
import { RunView } from "@/components/agents/run-view";
import { Badge, Card, InferBadge, MockBadge, PageHeader, Callout } from "@/components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { DayTimeline, LeaderView, LongTerm, MatchPanel } from "@/components/jobs/analysis";
import { matchJob } from "@/features/analysis";
import { makeAnalysisRun } from "@/features/agent/display-run";
import { compLabel } from "@/mocks/competencies";
import { ROLES } from "@/mocks/roles";
import { COMPANIES } from "@/mocks/companies";
import type { AgentRun, MatchResult } from "@/types";
import { cn } from "@/lib/utils";

type Result = Awaited<ReturnType<typeof services.jobs.analyzeJob>>;

export default function AnalyzePage() {
  return <React.Suspense><Keyed /></React.Suspense>;
}

function Keyed() {
  const sp = useSearchParams();
  return <AnalyzeInner key={sp.toString()} />;
}

function AnalyzeInner() {
  const sp = useSearchParams();
  const { d, user } = useUserData();
  const [phase, setPhase] = React.useState<"input" | "running" | "done">("input");
  const [res, setRes] = React.useState<Result | null>(null);
  const [run, setRun] = React.useState<AgentRun | null>(null);
  const [segment, setSegment] = React.useState<"신입" | "경력">("경력");
  const [url, setUrl] = React.useState<string | undefined>();
  const [error, setError] = React.useState<string | null>(null);

  const start = React.useCallback(async (input: { text?: string; jobId?: string; segment?: "신입" | "경력"; url?: string }) => {
    setError(null);
    setSegment(input.segment ?? "경력");
    setUrl(input.url);
    if (input.url && !input.jobId) {
      setError("URL에서 공고 원문을 가져오는 기능은 실제 크롤러/API 연결 후 제공돼요. 지금은 JD 텍스트를 붙여넣거나 예시 공고를 사용해 주세요.");
      setPhase("input");
      return;
    }
    const r = await services.jobs.analyzeJob({ jobId: input.jobId, text: input.text });
    setRes(r);
    setRun(makeAnalysisRun({ title: `${r.companyName} · ${r.title}`, projectCount: d.projects.filter((p) => !p.archived).length, companyName: r.companyName, hasJob: !!r.job, parsedReq: r.version.required.length, userName: user.name.slice(1) }));
    setPhase("running");
  }, [d.projects, user.name]);

  React.useEffect(() => {
    const raw = sessionStorage.getItem(ANALYZE_KEY);
    const job = sp.get("job");
    if (raw) { sessionStorage.removeItem(ANALYZE_KEY); start(JSON.parse(raw)); }
    else if (job) start({ jobId: job });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const match: MatchResult | null = React.useMemo(() => res ? matchJob({ jobId: res.job?.id ?? "custom", userId: d.userId, roleKey: res.roleKey, version: res.version, projects: d.projects, profile: d.profile }) : null, [res, d]);

  if (phase === "input") {
    return (
      <div className="mx-auto max-w-[820px] pt-6">
        <PageHeader title="공고 분석" desc="채용공고 URL 또는 JD를 넣으면 직무 해석, 하루 업무, 팀장의 시선, 나와의 적합도까지 한 번에 확인해요." eyebrow={<Badge tone="success">무료 기능</Badge>} />
        {error && <Callout tone="warning" title="URL 분석은 아직 시뮬레이션 범위 밖이에요" className="mb-5">{error}{url && <div className="mt-1 font-mono text-[12px]">{url}</div>}</Callout>}
        <AnalyzeInput />
      </div>
    );
  }
  if (!res || !run || !match) return null;
  const rt = ROLES[res.roleKey];
  const a = res.analysis;
  const companyId = res.job?.companyId ?? COMPANIES.find((c) => c.name === res.companyName)?.id;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<><Badge tone="success">무료 분석</Badge>{res.job ? <MockBadge label="가상 공고" /> : <Badge tone="outline">직접 입력한 JD</Badge>}<Badge tone="outline">{segment} 기준</Badge><span>직무 분류 · {rt.name}</span></>}
        title={<>{res.companyName} · {res.title}</>}
        desc={a.overview}
        actions={<><Button variant="secondary" size="sm" onClick={() => setPhase("input")}><RotateCcw />다른 공고 분석</Button>{res.job && <Link href={`/jobs/${res.job.id}/preview`}><Button size="sm">직무 상세 페이지<ArrowRight /></Button></Link>}</>}
      />
      {phase === "running" ? (
        <div className="mx-auto max-w-[720px]"><RunView run={run} live speed={1.4} onDone={() => setTimeout(() => setPhase("done"), 400)} /></div>
      ) : (
        <Tabs defaultValue="overview">
          <TabsList>
            {[["overview", "직무 개요"], ["tasks", "주요 업무"], ["comp", "요구 역량"], ["req", "필수사항"], ["pref", "우대사항"], ["terms", "산업 용어"], ["careers", "적합한 과거 경험"], ["kpi", "예상 KPI"], ["day", "직무 체험"], ["leader", "팀장의 시선"], ["match", "나와의 적합도"]].map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}
          </TabsList>
          <div className="pt-6">
            <TabsContent value="overview">
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="p-6 lg:col-span-2"><div className="flex items-center gap-2 text-[13px] text-muted">한 줄 요약<InferBadge /></div><p className="mt-2 text-[17px] leading-relaxed">{a.overview}</p>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">{[["필수요건", `${a.required.length}개`], ["우대사항", `${a.preferred.length}개`], ["나의 필수요건 근거", `${match.requiredMet}/${match.requiredTotal}`]].map(([k, v]) => <div key={k} className="rounded-[10px] bg-surface-2 p-3"><div className="text-[12px] text-muted">{k}</div><div className="num mt-1 text-[20px] font-bold">{v}</div></div>)}</div>
                </Card>
                <Card className="p-6"><div className="text-[13px] text-muted">감지된 핵심 키워드</div><div className="mt-3 flex flex-wrap gap-1.5">{(res.parsed?.detected ?? a.competencies.map((c) => ({ key: c.key, hits: 1 }))).slice(0, 10).map((c) => <Badge key={c.key} tone="primary">{compLabel(c.key)}</Badge>)}</div>
                  <div className="mt-5 text-[13px] text-muted">제출 서류</div><div className="mt-1 text-[14px]">{res.version.documents?.join(", ") ?? <span className="text-warning">공고에 표기 없음 — 확인 필요</span>}</div>
                </Card>
              </div>
            </TabsContent>
            <TabsContent value="tasks"><ul className="grid gap-3 md:grid-cols-2">{a.responsibilities.map((r, i) => <Card key={r.text} className="p-5"><div className="num text-[12px] font-semibold text-primary">업무 {i + 1}</div><div className="mt-1 text-[15px] font-semibold">{r.text}</div><p className="mt-2 text-[13px] leading-relaxed text-fg-2">{r.meaning}</p></Card>)}</ul></TabsContent>
            <TabsContent value="comp"><Card className="p-6"><ul className="space-y-3">{a.competencies.map((c) => <li key={c.key} className="grid grid-cols-[150px_1fr_44px] items-center gap-3 text-[14px]"><span>{c.label}</span><span className="h-2 overflow-hidden rounded-full bg-surface-3"><span className="block h-full rounded-full bg-primary" style={{ width: `${c.weight}%` }} /></span><span className="num text-right text-muted">{c.weight}</span></li>)}</ul><p className="mt-4 text-[12px] text-muted">필수요건(가중치 2)·우대사항(1)·직무 특성에서 계산한 상대 중요도예요.</p></Card></TabsContent>
            <TabsContent value="req"><ReqCards list={a.required} label="필수" /></TabsContent>
            <TabsContent value="pref"><ReqCards list={a.preferred} label="우대" /></TabsContent>
            <TabsContent value="terms"><div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{a.terms.map((t) => <Card key={t.term} className="p-5"><div className="text-[15px] font-semibold">{t.term}</div><p className="mt-1.5 text-[13px] leading-relaxed text-fg-2">{t.desc}</p></Card>)}</div></TabsContent>
            <TabsContent value="careers"><Card className="overflow-hidden"><table className="w-full text-[14px]"><thead><tr className="border-b border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="px-5 py-2.5 font-medium">과거 경력</th><th className="px-5 py-2.5 font-medium">도움이 되는 이유</th></tr></thead><tbody>{a.helpfulCareers.map((h) => <tr key={h.career} className="border-b border-border last:border-0"><td className="px-5 py-3.5 font-medium">{h.career}</td><td className="px-5 py-3.5 text-fg-2">{h.why}</td></tr>)}</tbody></table></Card></TabsContent>
            <TabsContent value="kpi"><div className="grid gap-3 md:grid-cols-3 lg:grid-cols-5">{a.kpis.map((k) => <Card key={k.name} className="p-5"><div className="text-[14px] font-semibold">{k.name}</div><p className="mt-1 text-[12px] text-fg-2">{k.desc}</p></Card>)}</div></TabsContent>
            <TabsContent value="day"><div className="space-y-8"><DayTimeline a={a} /><div><div className="mb-3 text-[16px] font-semibold">장기 업무 시뮬레이션</div><LongTerm a={a} /></div></div></TabsContent>
            <TabsContent value="leader"><LeaderView a={a} companyName={res.companyName} title={res.title} /></TabsContent>
            <TabsContent value="match"><MatchPanel m={match} jobId={res.job?.id} companyId={companyId} /></TabsContent>
          </div>
        </Tabs>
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
