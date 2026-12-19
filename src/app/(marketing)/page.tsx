"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, BellOff, Building2, CalendarClock, Check, CircleAlert, FileDiff, Layers, PauseCircle, Radar, Sparkles, Target } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AnalyzeInput } from "@/components/dashboard/analyze-input";
import { Button } from "@/components/ui/button";
import { Badge, InferBadge, MockBadge, Segmented } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";
import { useGuestStart } from "@/components/layout/marketing";
import { analyzeJob, matchJob } from "@/features/analysis";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { PROFILES, PROJECTS } from "@/mocks/users";
import { FINANCIALS, COMPANIES } from "@/mocks/companies";
import { ChartTooltip, axisProps, gridProps } from "@/components/charts/chart-kit";
import { cn } from "@/lib/utils";

const LG = JOBS.find((j) => j.id === "lg-tvod")!;

function PreviewTabs() {
  const [tab, setTab] = React.useState<"PREVIEW" | "MATCH" | "PREPARE">("PREVIEW");
  const analysis = React.useMemo(() => analyzeJob(LG), []);
  const match = React.useMemo(() => matchJob({ jobId: LG.id, userId: "dara", roleKey: LG.roleKey, version: currentVersion(LG), projects: PROJECTS.filter((p) => p.userId === "dara"), profile: PROFILES.dara }), []);
  const [sel, setSel] = React.useState(0);
  return (
    <div className="overflow-hidden rounded-[18px] border border-border bg-surface shadow-[var(--shadow-lg)]">
      <div className="flex items-center gap-3 border-b border-border bg-surface-2/60 px-4 py-2.5">
        <div className="flex gap-1.5"><span className="size-2.5 rounded-full bg-border-strong" /><span className="size-2.5 rounded-full bg-border-strong" /><span className="size-2.5 rounded-full bg-border-strong" /></div>
        <div className="flex-1 truncate text-center text-[12px] text-muted">LG전자 MS사업본부 · webOS 플랫폼 TVOD 제휴마케팅 (가상 공고)</div>
        <MockBadge />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
        <Segmented value={tab} onChange={setTab} options={[{ value: "PREVIEW", label: <><CalendarClock />입사 후 업무 미리보기</> }, { value: "MATCH", label: <><Target />나와의 직무 적합도</> }, { value: "PREPARE", label: <><FileDiff />맞춤형 경력기술서</> }]} />
        <span className="text-[12px] text-muted">데모 사용자 · 정다라 (가상 프로필)</span>
      </div>
      <div className="min-h-[420px] p-5">
        {tab === "PREVIEW" && (
          <div className="grid gap-5 md:grid-cols-[1fr_1.1fr]">
            <ol className="space-y-1">
              {analysis.day.map((t, i) => (
                <li key={t.time}>
                  <button onClick={() => setSel(i)} className={cn("flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition", sel === i ? "bg-primary-surface" : "hover:bg-surface-2")}>
                    <span className={cn("num w-12 text-[13px] font-semibold", sel === i ? "text-primary" : "text-muted")}>{t.time}</span>
                    <span className={cn("text-[14px]", sel === i ? "font-semibold text-fg" : "text-fg-2")}>{t.task}</span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="rounded-[14px] border border-border p-5">
              <div className="flex items-center gap-2"><span className="num text-[13px] font-semibold text-primary">{analysis.day[sel].time}</span><InferBadge /></div>
              <div className="mt-1 text-[18px] font-semibold">{analysis.day[sel].task}</div>
              <p className="mt-2 text-[14px] leading-relaxed text-fg-2">{analysis.day[sel].purpose}</p>
              <dl className="mt-4 grid grid-cols-3 gap-3 text-[13px]">
                {[["필요한 툴", analysis.day[sel].tools], ["관련 부서", analysis.day[sel].teams], ["준비할 역량", analysis.day[sel].skills]].map(([k, v]) => (
                  <div key={k as string}><dt className="text-[12px] text-muted">{k as string}</dt><dd className="mt-1 space-y-1">{(v as string[]).map((x) => <div key={x} className="font-medium">{x}</div>)}</dd></div>
                ))}
              </dl>
            </div>
          </div>
        )}
        {tab === "MATCH" && (
          <div className="grid gap-5 md:grid-cols-[1.2fr_1fr]">
            <div>
              <div className="mb-3 flex items-baseline gap-2"><span className="num text-[34px] font-bold tracking-tight">{match.requiredMet}<span className="text-[18px] text-muted">/{match.requiredTotal}</span></span><span className="text-[14px] text-fg-2">필수요건에 근거가 확인돼요</span></div>
              <ul className="space-y-2">
                {match.required.map((r) => (
                  <li key={r.req.id} className="flex items-start gap-2.5 rounded-[10px] border border-border px-3 py-2.5 text-[13px]">
                    {r.status === "충족" ? <Check className="mt-0.5 size-4 shrink-0 text-success" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" />}
                    <div className="min-w-0 flex-1"><div className="font-medium">{r.req.text}</div>{r.evidence[0] && <div className="mt-0.5 truncate text-[12px] text-muted">근거 · {PROJECTS.find((p) => p.id === r.evidence[0].projectId)?.name}</div>}</div>
                    <Badge size="sm" tone={r.status === "충족" ? "success" : "warning"}>{r.status}</Badge>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="mb-2 text-[13px] font-semibold">지원서에 포함할 프로젝트 TOP 5</div>
              <ol className="space-y-2">
                {match.topProjects.map((t) => (
                  <li key={t.project.id} className="flex gap-3 rounded-[10px] bg-surface-2 px-3 py-2.5">
                    <span className="num text-[15px] font-bold text-primary">{t.rank}</span>
                    <div className="min-w-0"><div className="truncate text-[13px] font-semibold">{t.project.name}</div><div className="truncate text-[12px] text-muted">{t.outcome}</div></div>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-[12px] text-muted">근거 없는 합격 확률은 만들지 않아요.</p>
            </div>
          </div>
        )}
        {tab === "PREPARE" && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-[14px] border border-border p-5">
              <div className="mb-3 text-[12px] font-semibold text-muted">기존 경력기술서</div>
              <p className="rounded-[8px] bg-error-surface px-2 py-1.5 text-[14px] leading-relaxed text-fg-2 line-through decoration-error/40">콘텐츠 플랫폼에서 제휴 캠페인과 프로모션을 기획·운영해 온 6년 차 마케터입니다. 다양한 파트너사와 협업하며 매출 성장에 기여했습니다.</p>
              <div className="mt-4 text-[12px] text-muted">Core Competencies</div>
              <p className="mt-1 text-[14px] text-fg-2 line-through decoration-error/40">제휴마케팅</p>
            </div>
            <div className="rounded-[14px] border border-primary/40 p-5">
              <div className="mb-3 flex items-center gap-2 text-[12px] font-semibold text-primary">AI 수정안 <Badge size="sm" tone="primary">근거 2건</Badge></div>
              <p className="rounded-[8px] bg-success-surface px-2 py-1.5 text-[14px] leading-relaxed">콘텐츠 플랫폼에서 CP 제휴와 고객 데이터 분석을 결합해 TVOD 매출을 성장시켜 온 6년 차 제휴마케팅 전문가입니다. TVOD 매출 +38%(전년 동기 대비) 등의 성과를 데이터로 설계하고 검증했습니다.</p>
              <div className="mt-4 text-[12px] text-muted">Core Competencies</div>
              <p className="mt-1 text-[14px] font-medium text-success">데이터 기반 제휴마케팅 (SQL·세그먼트 분석)</p>
              <div className="mt-4 rounded-[10px] bg-surface-2 p-3 text-[12px] text-fg-2"><b className="text-fg">수정 이유</b> · 필수사항이 &lsquo;데이터 분석 경험&rsquo;으로 변경되어, 실제 등록된 프로젝트(전환율 3.1% → 5.5%)를 근거로 표현을 바꿨어요. 하지 않은 일은 추가하지 않아요.</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const FEATURES = [
  { icon: CalendarClock, title: "내가 어떤 일을 하게 될지 미리 확인", desc: "공고 한 장에서 하루 일과, 3개월·1년·3년 차의 업무와 필요한 성장 역량을 시뮬레이션해요." },
  { icon: Target, title: "내 경험 중 가장 적합한 프로젝트 발견", desc: "필수요건별로 연결되는 프로젝트 TOP 5와, 오히려 빼는 게 나은 경험까지 근거와 함께 알려드려요." },
  { icon: Building2, title: "기업의 사업 방향과 채용 의도 분석", desc: "재무제표·공시·사업 전략을 JD와 연결해 ‘이 회사는 왜 지금 이 사람을 뽑는지’를 보여줘요." },
  { icon: FileDiff, title: "경력기술서·자기소개서 완성", desc: "원본과 수정본을 문장 단위로 비교하고, 문장마다 수정 이유와 근거를 확인한 뒤 적용·거절해요." },
  { icon: Layers, title: "면접부터 입사까지 이어지는 관리", desc: "서류 합격을 표시하면 면접 패키지를, 처우 협의 단계에서는 오퍼 비교표를 준비해요." },
  { icon: Radar, title: "채용공고가 바뀌면 AI가 먼저 대응", desc: "관심 공고의 신규·변경을 감지하고, 필요한 경우에만 승인 요청을 만들어요. 나머지는 조용히 기록만 남겨요." },
];

export default function LandingPage() {
  const start = useGuestStart();
  const fs = FINANCIALS.lg.years;
  const lg = COMPANIES[0];
  return (
    <>
      {/* HERO */}
      <section className="relative flex min-h-[calc(100svh-4rem)] flex-col justify-center overflow-hidden">
        <div className="dot-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_30%,#000_30%,transparent_75%)]" />
        <div className="relative mx-auto w-full max-w-[920px] px-5 pt-10 pb-24 text-center md:pb-32">
          <Link href="/demo" onClick={(e) => { e.preventDefault(); start("/demo"); }} className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[11.5px] tracking-[-0.02em] whitespace-nowrap text-fg-2 sm:text-[13px] sm:tracking-normal shadow-[var(--shadow-sm)] transition hover:border-border-strong">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" /><span className="relative size-2 rounded-full bg-primary" /></span>
            새 채용 기회부터 면접 일정까지 먼저 알려주는 AI 커리어 매니저
            <ArrowRight className="size-3.5" />
          </Link>
          <h1 className="mt-7 text-[33px] leading-[1.15] font-medium tracking-[-0.04em] text-fg sm:text-[43px] md:text-[51px] lg:-mx-24 lg:text-[57px] lg:whitespace-nowrap">
            궁금한 직무, <span className="font-bold whitespace-nowrap">Stable Signal</span>에서 알아보세요.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-[17px] leading-relaxed text-fg-2 md:text-[19px]">안정적인 커리어의 시작, 나에게 맞는 직무부터.</p>
          <div className="mx-auto mt-10 max-w-[760px] text-left"><AnalyzeInput variant="landing" /></div>
          <button onClick={() => start()} className="mt-7 inline-flex items-center gap-1.5 text-[15px] font-semibold text-fg underline-offset-4 hover:underline">게스트로 서비스 체험하기 <ArrowRight className="size-4" /></button>
        </div>
      </section>

      {/* PREVIEW */}
      <section id="preview" className="mx-auto max-w-[1120px] scroll-mt-20 px-5 pb-24">
        <PreviewTabs />
      </section>

      {/* FEATURES */}
      <section id="features" className="scroll-mt-20 border-t border-border bg-surface">
        <div className="mx-auto max-w-[1120px] px-5 py-24">
          <div className="max-w-2xl">
            <div className="text-[13px] font-semibold text-primary">PREVIEW · MATCH · PREPARE · MONITOR · REMEMBER</div>
            <h2 className="mt-3 text-[32px] leading-tight font-bold tracking-[-0.035em] md:text-[40px]">당신의 경험을,<br />기업이 원하는 언어로.</h2>
            <p className="mt-4 text-[16px] leading-relaxed text-fg-2">경력기술서, 지원 이력, 기업 자료, 변경 전후 공고를 함께 확인해 근거가 포함된 개인 맞춤 지원 전략을 준비합니다.</p>
          </div>
          <div className="mt-14 grid gap-px overflow-hidden rounded-[18px] border border-border bg-border md:grid-cols-3">
            {FEATURES.map((f, i) => (
              <div key={f.title} className="bg-surface p-7">
                <div className="flex items-center gap-3"><span className="num text-[13px] font-semibold text-muted">0{i + 1}</span><f.icon className="size-5 text-primary" /></div>
                <h3 className="mt-5 text-[17px] font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-fg-2">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* COMPANY */}
      <section id="company" className="mx-auto grid max-w-[1120px] scroll-mt-20 items-center gap-12 px-5 py-24 md:grid-cols-2">
        <div>
          <Badge tone="primary"><Building2 />증권사 리서치 수준의 기업 분석</Badge>
          <h2 className="mt-4 text-[30px] leading-tight font-bold tracking-[-0.035em] md:text-[36px]">이 회사는 왜<br />지금 채용할까?</h2>
          <p className="mt-4 text-[16px] leading-relaxed text-fg-2">5개년 재무, 사업부별 매출, 공시 변화를 채용공고 문구와 나란히 놓고 봅니다. 면접에서 쓸 한 문장이 여기서 나와요.</p>
          <ul className="mt-6 space-y-3">
            {lg.hiringThemes.map((h) => (
              <li key={h.change} className="flex gap-3 text-[14px]"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span><b className="font-semibold">{h.change}</b> <span className="text-muted">→</span> {h.need} <span className="text-muted">→</span> <span className="text-fg-2">{h.strategy}</span></span></li>
            ))}
          </ul>
        </div>
        <div className="rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-md)]">
          <div className="flex items-center justify-between"><div><div className="text-[13px] text-muted">LG전자 · 매출액 추이 (억원)</div><div className="num mt-1 text-[26px] font-bold">{fs[4].revenue.toLocaleString()}<span className="text-[14px] font-medium text-muted"> 억원 · 2025</span></div></div><MockBadge /></div>
          <div className="mt-4 h-[220px]">
            <ResponsiveContainer>
              <BarChart data={fs.map((y) => ({ year: String(y.year), 매출액: y.revenue }))} barCategoryGap="28%">
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="year" {...axisProps} />
                <YAxis {...axisProps} width={64} tickFormatter={(v) => `${(v / 10000).toFixed(0)}조`} />
                <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip unit="억원" />} />
                <Bar dataKey="매출액" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-muted">실제 기업명을 사용한 가상 재무 데이터입니다. 실제 실적이 아닙니다.</p>
        </div>
      </section>

      {/* HOW */}
      <section id="how" className="scroll-mt-20 border-t border-border bg-surface">
        <div className="mx-auto max-w-[1120px] px-5 py-24">
          <h2 className="text-[30px] font-bold tracking-[-0.035em] md:text-[36px]">필요할 때만 움직이는 에이전트</h2>
          <p className="mt-3 max-w-2xl text-[16px] text-fg-2">모든 공고 이벤트를 세 가지로 판단해요. 이미 처리했거나 관계없는 공고는 알림 없이 조용히 끝내고, 정보가 부족하면 멈춥니다.</p>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              { icon: Sparkles, tone: "text-primary bg-primary-surface", t: "검토할 작업이 있어요.", k: "ACTION", d: "충분한 근거와 필요한 행동이 있을 때 결과물을 만들고 승인을 요청해요. 승인 직전 최신 버전과 만료 여부를 다시 확인합니다." },
              { icon: BellOff, tone: "text-muted bg-surface-2", t: "추가로 필요한 작업이 없어요.", k: "SILENT", d: "중복 이벤트, 무관한 공고, 이미 지원한 버전은 알림 없이 처리 기록만 남겨요." },
              { icon: PauseCircle, tone: "text-warning bg-warning-surface", t: "확인이 필요한 정보가 있어요.", k: "HOLD", d: "필수 정보 누락이나 근거 부족이면 실행을 보류해요. 근거 재검색은 최대 2회까지만." },
            ].map((x) => (
              <div key={x.k} className="rounded-[16px] border border-border p-6">
                <span className={cn("inline-flex size-10 items-center justify-center rounded-[10px]", x.tone)}><x.icon className="size-5" /></span>
                <div className="mt-4 font-mono text-[11px] text-muted">{x.k}</div>
                <div className="mt-1 text-[17px] font-semibold">{x.t}</div>
                <p className="mt-2 text-[14px] leading-relaxed text-fg-2">{x.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-[1120px] px-5 py-24">
        <div className="flex flex-col items-center gap-6 rounded-[24px] bg-fg px-6 py-16 text-center text-bg md:flex-row md:justify-between md:px-14 md:text-left">
          <div className="flex items-center gap-5">
            <Sig size={72} mood="cheer" className="hidden md:block" />
            <div>
              <h2 className="text-[28px] font-bold tracking-[-0.03em] md:text-[32px]">다음 커리어, 공고 하나로 시작하세요.</h2>
              <p className="mt-2 text-[15px] opacity-70">가입 없이 모든 기능을 게스트로 체험할 수 있어요. 실제 지원·발송·결제는 일어나지 않아요.</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button size="lg" className="bg-bg text-fg hover:bg-bg/90" onClick={() => start()}>게스트로 체험하기<ArrowRight /></Button>
          </div>
        </div>
      </section>
    </>
  );
}
