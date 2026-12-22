"use client";
import Link from "next/link";
import { ArrowRight, BellRing, Building2, CalendarClock, Check, Compass, FileDiff, Handshake, Layers, Mic, PenLine, Radar, Target } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AnalyzeInput } from "@/components/dashboard/analyze-input";
import { buttonVariants } from "@/components/ui/button";
import { Badge, MockBadge } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";
import { FINANCIALS, COMPANIES } from "@/mocks/companies";
import { ChartTooltip, axisProps, gridProps } from "@/components/charts/chart-kit";
import { AlertFeed } from "@/components/landing/alert-feed";
import { SignalSection } from "@/components/landing/signal-section";
import { COMPANY_USES, FlowShowcase } from "@/components/landing/flow-showcase";

const FEATURES = [
  { icon: CalendarClock, title: "내가 어떤 일을 하게 될지 미리 확인", desc: "공고 한 장에서 하루 일과, 3개월·1년·3년 차의 업무와 필요한 성장 역량을 시뮬레이션해요." },
  { icon: Target, title: "내 경험 중 가장 적합한 프로젝트 발견", desc: "필수요건별로 연결되는 프로젝트 TOP 5와, 오히려 빼는 게 나은 경험까지 근거와 함께 알려드려요." },
  { icon: Building2, title: "기업의 사업 방향과 채용 의도 분석", desc: "재무제표·공시·사업 전략을 JD와 연결해 ‘이 회사는 왜 지금 이 사람을 뽑는지’를 보여줘요." },
  { icon: FileDiff, title: "경력기술서·자기소개서 완성", desc: "원본과 수정본을 문장 단위로 비교하고, 문장마다 수정 이유와 근거를 확인한 뒤 적용·거절해요." },
  { icon: Layers, title: "면접부터 입사까지 이어지는 관리", desc: "서류 합격을 표시하면 면접 패키지를, 처우 협의 단계에서는 오퍼 비교표를 준비해요." },
  { icon: Radar, title: "공고 변경에 맞춰 검토할 일 준비", desc: "예제 공고의 신규·변경 사건을 재생해 필요한 경우에 승인 요청을 만드는 흐름을 체험해요." },
];

const CHAIN = [
  { icon: Compass, t: "공고 분석" },
  { icon: Building2, t: "기업 분석" },
  { icon: PenLine, t: "지원서 작성" },
  { icon: Mic, t: "AI 면접" },
  { icon: Handshake, t: "처우·입사 준비" },
];
const WATCH = ["새로운 공고", "공고 변경", "재도전 기회", "기업 공시", "지원 마감", "면접 일정"];

/** 기업 분석 결과를 지원에 쓰는 예시 (삼성전자) */
function companyUseExamples() {
  const lg = COMPANIES.find((c) => c.id === "lg")!;
  return [
    `'${lg.hiringThemes[0]?.change}' 흐름에서 내가 기여할 수 있는 부분으로 지원동기를 시작해요.`,
    `'${lg.hiringThemes[1]?.change}'처럼 새로 여는 사업을 3년 차에 맡고 싶은 일로 연결해요.`,
    "webOS 사업 확대 예제 공시를 근거로 “제휴로 어떤 성과를 낼 수 있을까?” 질문에 대비해요.",
    "SQL 데이터 분석 필수 요건을 고객 구매 데이터 분석 기반 리타겟팅 개선 프로젝트와 연결해요.",
    "경쟁사와 무엇이 다른지 한 문장으로 말할 수 있게 정리해요.",
  ];
}

export default function LandingPage() {
  const lg = COMPANIES.find((c) => c.id === "lg")!;
  const fs = FINANCIALS.lg.years;
  const examples = companyUseExamples();
  return (
    <>
      {/* HERO: 메시지 + 공고 입력 + 접속하지 않는 동안 챙긴 일(알림) */}
      <section className="relative flex min-h-[calc(100svh-4rem)] flex-col justify-center overflow-hidden">
        <div className="dot-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_30%,#000_30%,transparent_75%)]" />
        <div className="relative mx-auto w-full max-w-[920px] px-5 pt-14 pb-20 text-center md:pt-20 md:pb-24">
          <Link href="/demo#backend-execution" className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[11.5px] tracking-[-0.02em] whitespace-nowrap text-fg-2 sm:text-[13px] sm:tracking-normal shadow-[var(--shadow-sm)] transition hover:border-border-strong">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" /><span className="relative size-2 rounded-full bg-primary" /></span>
            공고 변경 데모 체험
            <ArrowRight className="size-3.5" />
          </Link>
          <h1 className="mt-7 text-[33px] leading-[1.15] font-medium tracking-[-0.04em] text-fg sm:text-[43px] md:text-[51px] lg:text-[57px]">
            채용공고 하나로, <span className="font-bold whitespace-nowrap">지원부터 면접까지.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-[17px] leading-relaxed text-fg-2 md:text-[19px]">공고 요건을 내 경험과 연결해 지원서 초안과 면접 준비를 도와주는 AI 커리어 매니저.</p>
          <div className="mx-auto mt-10 max-w-[760px] text-left"><AnalyzeInput variant="landing" /></div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
            <span className="text-muted">가상 공고 · 가입 없이 체험</span>
            <Link href="/jobs/lg-tvod?instant=1" className="font-semibold text-primary hover:underline">LG전자 TVOD 제휴마케팅 공고</Link>
            <Link href="/jobs/samsung-gbs?instant=1" className="font-medium text-fg-2 hover:underline">삼성전자 글로벌 사업 전략 공고</Link>
          </div>
          <div className="mt-8"><AlertFeed /></div>
          <Link href="/dashboard" className="mt-8 inline-flex items-center gap-1.5 text-[15px] font-semibold text-fg underline-offset-4 hover:underline">게스트 대시보드 열기 <ArrowRight className="size-4" /></Link>
        </div>
      </section>

      {/* WHY: 두 가지 차별점 */}
      <section id="why" className="mx-auto max-w-[1120px] scroll-mt-20 px-5 pb-24">
        <div className="grid gap-4 md:grid-cols-2">
          <a href="#flow" className="group rounded-[20px] border border-border bg-surface p-7 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]">
            <div className="num text-[13px] font-semibold text-primary">01</div>
            <h2 className="mt-3 text-[22px] leading-snug font-bold tracking-[-0.03em]">공고 하나로 취업 준비의<br />전 과정을 연결해요.</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-fg-2">공고를 넣는 순간부터 면접 준비까지, 같은 정보를 반복해서 입력할 필요가 없어요.</p>
            <ol className="mt-5 flex flex-wrap items-center gap-1.5 text-[12.5px]">
              {CHAIN.map((c, i) => <li key={c.t} className="flex items-center gap-1.5"><span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 font-medium"><c.icon className="size-3.5 text-primary" />{c.t}</span>{i < CHAIN.length - 1 && <ArrowRight className="size-3 text-muted" />}</li>)}
            </ol>
            <span className="mt-6 inline-flex items-center gap-1 text-[13px] font-semibold text-primary group-hover:underline">LG전자 공고로 따라가 보기<ArrowRight className="size-3.5" /></span>
          </a>
          <a href="#how" className="group rounded-[20px] border border-border bg-surface p-7 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]">
            <div className="num text-[13px] font-semibold text-primary">02</div>
            <h2 className="mt-3 text-[22px] leading-snug font-bold tracking-[-0.03em]">예제 사건으로<br />알림과 승인을 체험해요.</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-fg-2">공고 변경이나 마감 사건을 재생하면, 필요한 작업을 판단하고 초안을 준비해 검토를 요청해요.</p>
            <ul className="mt-5 flex flex-wrap gap-1.5 text-[12.5px]">{WATCH.map((w) => <li key={w} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 font-medium"><BellRing className="size-3.5 text-primary" />{w}</li>)}</ul>
            <span className="mt-6 inline-flex items-center gap-1 text-[13px] font-semibold text-primary group-hover:underline">시그 레이더가 움직이는 방식<ArrowRight className="size-3.5" /></span>
          </a>
        </div>
      </section>

      {/* 시그 레이더 깊게 */}
      <SignalSection />

      {/* 공고 하나로 이어지는 5단계 */}
      <FlowShowcase />

      {/* 기업 분석을 지원에 쓰는 법 */}
      <section id="company" className="scroll-mt-20 border-t border-border bg-surface">
        <div className="mx-auto grid max-w-[1120px] items-start gap-12 px-5 py-24 lg:grid-cols-[1fr_1fr]">
          <div>
            <Badge tone="primary"><Building2 />기업 분석</Badge>
            <h2 className="mt-4 text-[30px] leading-tight font-bold tracking-[-0.035em] md:text-[36px]">이 회사는 왜<br />지금 채용할까?</h2>
            <p className="mt-4 text-[16px] leading-relaxed text-fg-2">5개년 재무, 사업부별 매출, 공시 변화를 내가 보고 들어온 공고와 나란히 놓고 봐요. 분석을 읽고 끝나는 게 아니라, 지원서와 면접에 바로 쓰이게 연결해요.</p>
            <ul className="mt-6 space-y-3">
              {lg.hiringThemes.map((h) => (
                <li key={h.change} className="flex gap-3 text-[14px]"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span><b className="font-semibold">{h.change}</b> <span className="text-muted">→</span> {h.need} <span className="text-muted">→</span> <span className="text-fg-2">{h.strategy}</span></span></li>
              ))}
            </ul>
            <div className="mt-6 rounded-[18px] border border-border bg-bg p-5">
              <div className="flex items-center justify-between"><div><div className="text-[13px] text-muted">{lg.name} · 매출액 추이 (억원)</div><div className="num mt-1 text-[24px] font-bold">{fs[4].revenue.toLocaleString()}<span className="text-[14px] font-medium text-muted"> 억원 · 2025</span></div></div><MockBadge /></div>
              <div className="mt-4 h-[200px]">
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
          </div>
          <div>
            <div className="text-[13px] font-semibold text-muted">분석 결과를 지원에 이렇게 써요 · {lg.name} 예시</div>
            <ol className="mt-3 space-y-3">
              {COMPANY_USES.map((r, i) => (
                <li key={r.what} className="rounded-[16px] border border-border bg-bg p-5">
                  <div className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">{r.what}<ArrowRight className="size-4 text-muted" /><span className="text-primary">{r.use}</span></div>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-fg-2">{examples[i]}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* 모든 기능 */}
      <section id="features" className="mx-auto max-w-[1120px] scroll-mt-20 px-5 py-24">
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
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-[1120px] px-5 pb-24">
        <div className="flex flex-col items-center gap-6 rounded-[24px] bg-fg px-6 py-16 text-center text-bg md:flex-row md:justify-between md:px-14 md:text-left">
          <div className="flex items-center gap-5">
            <Sig size={72} mood="cheer" className="hidden md:block" />
            <div>
              <h2 className="text-[28px] font-bold tracking-[-0.03em] md:text-[32px]">채용공고 하나로, 지원부터 면접까지.</h2>
              <p className="mt-2 text-[15px] opacity-70">가입 없이 예제 작업 공간을 체험할 수 있어요. 승인 결과는 보낸 기록에서 확인해요.</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <Link href="/dashboard" className={buttonVariants({ size: "lg", className: "bg-bg text-fg hover:bg-bg/90" })}>게스트 대시보드 열기<ArrowRight /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
