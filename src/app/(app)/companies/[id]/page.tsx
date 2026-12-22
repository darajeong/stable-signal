"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowRight, FileText, Lightbulb, ShieldAlert, Target, TrendingUp } from "lucide-react";
import { COMPANIES, FINANCIALS, ratios } from "@/mocks/companies";
import { DISCLOSURES } from "@/mocks/disclosures";
import { latestVersion } from "@/features/agent/engine";
import { withJob } from "@/features/job-journey";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { useUserData } from "@/stores/data";
import { CompanyHeader } from "@/components/companies/company-header";
import { CompanyNextStepFor } from "@/components/journey/journey";
import { MarginLine, MetricBar, RevenueOpCombo, SegmentGrowth, SegmentStack, CashFlowChart } from "@/components/companies/fin-charts";
import { Badge, Card, CardHeader, CompanyMark, Empty, InferBadge, SourceBadge, Stat } from "@/components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger, Dialog, DialogContent } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { cn, fmtDate, fmtPct, pctChange } from "@/lib/utils";
import { compLabel } from "@/mocks/competencies";

export default function CompanyPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}

function Inner() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const { d } = useUserData();
  const c = COMPANIES.find((x) => x.id === id);
  const [theme, setTheme] = React.useState<number | null>(null);
  if (!c) return <Empty icon={<Sig mood="concerned" size={56} />} title="기업을 찾을 수 없어요." />;
  const fs = FINANCIALS[c.id];
  const y = fs.years[4], p = fs.years[3];
  const r = ratios(y, p), pr = ratios(p, fs.years[2]);
  const src = `출처: 가상 사업보고서 기준 · 연결 · 기준일 ${fs.asOf} · 모의 데이터`;
  const dis = DISCLOSURES.filter((x) => x.companyId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const jobs = JOBS.filter((j) => j.companyId === c.id);
  const comps = COMPANIES.filter((x) => c.competitors.includes(x.id));
  const kpis: [string, string, number | undefined][] = [
    ["매출액", `${y.revenue.toLocaleString()}억`, pctChange(y.revenue, p.revenue)],
    ["영업이익", `${y.operatingIncome.toLocaleString()}억`, pctChange(y.operatingIncome, p.operatingIncome)],
    ["당기순이익", `${y.netIncome.toLocaleString()}억`, pctChange(y.netIncome, p.netIncome)],
    ["영업이익률", fmtPct(r.opMargin), r.opMargin - pr.opMargin],
    ["매출 성장률", fmtPct(r.growth, 1, true), undefined],
    ["자산총계", `${y.totalAssets.toLocaleString()}억`, pctChange(y.totalAssets, p.totalAssets)],
    ["부채비율", fmtPct(r.debtRatio, 0), r.debtRatio - pr.debtRatio],
    ["ROE", fmtPct(r.roe), r.roe - pr.roe],
  ];
  const ht = theme !== null ? c.hiringThemes[theme] : null;
  const selectedJob = jobs.find((j) => j.id === sp.get("job"));
  const evidenceJob = selectedJob ?? jobs[0];
  const required = evidenceJob ? (latestVersion(d, evidenceJob.id) ?? currentVersion(evidenceJob)).required : [];
  const evidence = ht ? [...new Set([...required.filter((rq) => rq.competencies.some((cc) => ht.need.includes(compLabel(cc).slice(0, 2)))), ...required])].slice(0, 3) : [];
  const relatedProject = ht ? d.projects.find((pp) => (ht.need.includes("제휴") && pp.competencies.includes("partnership")) || (ht.need.includes("데이터") && pp.competencies.includes("data")) || (ht.need.includes("성과") && pp.competencies.includes("finance")) || pp.competencies.includes("strategy")) : null;

  return (
    <div>
      <CompanyHeader c={c} />
      <Tabs defaultValue={sp.get("tab") ?? "overview"}>
        <TabsList>
          {[["overview", "Overview"], ["fin", "Financials"], ["seg", "Business Segments"], ["growth", "Growth"], ["profit", "Profitability"], ["cf", "Cash Flow"], ["dis", "Disclosures"], ["comp", "Competitors"], ["strategy", "Strategy"], ["recruit", "Recruitment Insights"], ["report", "Research Report"]].map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}
        </TabsList>
        <div className="pt-6">
          <TabsContent value="overview">
            <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
              <Card className="p-6">
                <p className="text-[16px] leading-relaxed">{c.summary}</p>
                <p className="mt-2 text-xs text-muted">자료 출처 · Stable Signal 기업 프로필 예시</p>
                <dl className="mt-5 grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
                  {[["종목코드", c.ticker ? `${c.market} ${c.ticker}` : c.market], ["설립연도", `${c.founded}년`], ["임직원 수", `${c.employees.toLocaleString()}명 (가상)`], ["본사", c.hq], ["주요 제품·서비스", c.products.join(", ")], ["주요 고객", c.customers.join(", ")], ["주요 국가·시장", c.markets.join(", ")], ["비즈니스 모델", c.businessModel]].map(([k, v]) => <div key={k} className="grid grid-cols-[100px_1fr] gap-2"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}
                </dl>
              </Card>
              <Card>
                <CardHeader title="최근 공시 예시" action={<Link href={withJob(`/companies/${c.id}/disclosures`, selectedJob?.id)} className="text-[13px] text-primary">전체</Link>} />
                <ul className="divide-y divide-border border-t border-border">{dis.slice(0, 4).map((x) => <li key={x.id}><Link href={withJob(`/companies/${c.id}/disclosures?id=${x.id}`, selectedJob?.id)} className="block px-5 py-3 hover:bg-surface-2/50"><div className="flex items-center gap-2"><Badge size="sm">{x.type}</Badge><span className="num text-[12px] text-muted">{fmtDate(x.date)}</span></div><div className="mt-1 text-[14px] font-medium">{x.title}</div></Link></li>)}</ul>
              </Card>
            </div>
            <Card className="mt-4 grid grid-cols-2 gap-px overflow-hidden bg-border p-0 md:grid-cols-4">
              {kpis.map(([l, v, t]) => <div key={l} className="bg-surface p-5"><Stat label={`${l} · 2025`} value={v} trend={t} trendUnit={l.includes("률") || l === "ROE" ? "%p" : "%"} sub="전년 대비" /></div>)}
            </Card>
            <p className="mt-2 text-[11px] text-muted">{src}</p>
          </TabsContent>

          <TabsContent value="fin">
            <div className="grid gap-4 lg:grid-cols-2"><MetricBar fs={fs} k="revenue" period="annual" years={5} unit="억원" title="최근 5개년 매출액" source={src} /><MetricBar fs={fs} k="operatingIncome" period="annual" years={5} unit="억원" title="최근 5개년 영업이익" color="var(--chart-3)" source={src} /></div>
            <div className="mt-4 flex justify-end"><Link href={withJob(`/companies/${c.id}/finance`, selectedJob?.id)}><Button variant="secondary" size="sm">재무 분석 전체 보기 (분기·재무제표)<ArrowRight /></Button></Link></div>
          </TabsContent>
          <TabsContent value="seg"><div className="grid gap-4 lg:grid-cols-2"><SegmentStack fs={fs} years={5} source={src} /><SegmentGrowth fs={fs} source={src} /></div></TabsContent>
          <TabsContent value="growth"><div className="grid gap-4 lg:grid-cols-2"><RevenueOpCombo fs={fs} years={5} unit="억원" period="annual" source={src} /><Card className="p-6"><div className="text-[15px] font-semibold">사업부별 성장 동력</div><ul className="mt-3 space-y-3">{y.segments.map((s) => { const ps = p.segments.find((x) => x.name === s.name)!; const g = pctChange(s.revenue, ps.revenue); return <li key={s.name} className="flex items-center gap-3 text-[14px]"><span className="flex-1">{s.name}</span><span className="num text-muted">{((s.revenue / y.revenue) * 100).toFixed(0)}%</span><span className={cn("num w-16 text-right font-semibold", g >= 0 ? "text-success" : "text-error")}>{fmtPct(g, 1, true)}</span></li>; })}</ul><div className="mt-5 flex items-center gap-2 text-[12px] text-muted"><InferBadge />성장률 상위 부문과 전략 키워드를 연결해 해석했어요.</div></Card></div></TabsContent>
          <TabsContent value="profit"><div className="grid gap-4 lg:grid-cols-2"><MarginLine fs={fs} years={5} source={src} /><MetricBar fs={fs} k="rnd" period="annual" years={5} unit="억원" title="연구개발비 추이" color="var(--chart-4)" source={src} /></div></TabsContent>
          <TabsContent value="cf"><div className="grid gap-4 lg:grid-cols-2"><CashFlowChart fs={fs} years={5} unit="억원" source={src} /><Card className="p-6"><div className="text-[15px] font-semibold">잉여현금흐름 (FCF)</div><ul className="mt-3 space-y-2">{fs.years.map((x) => { const f = x.cfo - x.capex; return <li key={x.year} className="flex justify-between text-[14px]"><span className="text-muted">{x.year}</span><span className={cn("num font-semibold", f < 0 && "text-error")}>{f.toLocaleString()}억</span></li>; })}</ul><p className="mt-4 text-[12px] text-muted">FCF = 영업활동현금흐름 − 설비투자(CAPEX)</p></Card></div></TabsContent>
          <TabsContent value="dis"><Card><ul className="divide-y divide-border">{dis.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5"><Badge size="sm">{x.type}</Badge><Link href={withJob(`/companies/${c.id}/disclosures?id=${x.id}`, selectedJob?.id)} className="flex-1 text-[14px] font-medium hover:text-primary">{x.title}</Link><span className="num text-[12px] text-muted">{fmtDate(x.date)}</span></li>)}</ul></Card></TabsContent>
          <TabsContent value="comp">
            <Card className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-[13px]">
                <thead><tr className="border-b border-border text-left text-[12px] text-muted"><th className="px-5 py-3 font-medium">기업</th><th className="px-3 py-3 font-medium">매출(억원)</th><th className="px-3 py-3 font-medium">성장률</th><th className="px-3 py-3 font-medium">영업이익률</th><th className="px-3 py-3 font-medium">부채비율</th><th className="px-3 py-3 font-medium">ROE</th></tr></thead>
                <tbody>{[c, ...comps].map((x) => { const f = FINANCIALS[x.id]; const rr = ratios(f.years[4], f.years[3]); return <tr key={x.id} className={cn("border-b border-border last:border-0", x.id === c.id && "bg-primary-surface/40")}><td className="px-5 py-3"><div className="flex items-center gap-2 font-medium"><CompanyMark name={x.name} color={x.color} size={24} className="rounded-[6px]" />{x.name}</div></td><td className="num px-3 py-3">{f.years[4].revenue.toLocaleString()}</td><td className="num px-3 py-3">{fmtPct(rr.growth, 1, true)}</td><td className="num px-3 py-3">{fmtPct(rr.opMargin)}</td><td className="num px-3 py-3">{fmtPct(rr.debtRatio, 0)}</td><td className="num px-3 py-3">{fmtPct(rr.roe)}</td></tr>; })}</tbody>
              </table>
              <div className="border-t border-border px-5 py-3 text-[12px] text-muted">기타 비교 대상: {c.competitorNames.filter((n) => !comps.some((x) => x.name === n)).join(", ")} — 데이터 미보유(정성 비교만 제공)</div>
            </Card>
          </TabsContent>
          <TabsContent value="strategy">
            <p className="mb-4 flex flex-wrap items-center gap-2 rounded-[12px] bg-primary-surface/50 px-4 py-3 text-[13px] text-fg-2"><InferBadge />아래 강점·약점·기회·위협, 미래 사업 전략, 리스크, 경쟁우위는 예시 기업 자료를 바탕으로 정리한 해석이에요. 사용한 자료는 공시 분석에서 확인해 주세요.</p>
            <div className="grid gap-4 md:grid-cols-2">
              {([["Strengths", c.swot.s, "text-success"], ["Weaknesses", c.swot.w, "text-error"], ["Opportunities", c.swot.o, "text-info"], ["Threats", c.swot.t, "text-warning"]] as const).map(([k, v, col]) => <Card key={k} className="p-5"><div className={cn("text-[13px] font-semibold", col)}>{k}</div><ul className="mt-2 space-y-1.5 text-[14px]">{v.map((x) => <li key={x}>• {x}</li>)}</ul></Card>)}
              <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><Target className="size-4 text-primary" />미래 사업 전략</div><ul className="mt-2 space-y-1.5 text-[14px]">{c.strategy.map((x) => <li key={x}>• {x}</li>)}</ul></Card>
              <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><ShieldAlert className="size-4 text-warning" />주요 리스크</div><ul className="mt-2 space-y-1.5 text-[14px]">{c.risks.map((x) => <li key={x}>• {x}</li>)}</ul></Card>
              <Card className="p-5 md:col-span-2"><div className="flex items-center gap-2 text-[14px] font-semibold"><TrendingUp className="size-4" />경쟁우위</div><div className="mt-2 flex flex-wrap gap-2">{c.moat.map((x) => <Badge key={x} tone="primary">{x}</Badge>)}</div></Card>
            </div>
          </TabsContent>
          <TabsContent value="recruit">
            <div className="mb-4"><div className="flex items-center gap-2 text-[20px] font-semibold tracking-tight">이 회사는 왜 지금 채용할까?<InferBadge /></div><p className="mt-1 text-[14px] text-fg-2">예시 기업 자료와 공고를 연결한 해석이에요. 행을 선택하면 근거가 된 기업 자료, 채용공고 문구, 내 경력 자료를 함께 보여드려요.</p></div>
            <Card className="overflow-hidden">
              <table className="w-full text-[14px]">
                <thead><tr className="border-b border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="px-5 py-2.5 font-medium">기업의 변화 <span className="font-normal">· 공시 근거</span></th><th className="px-3 py-2.5 font-medium">JD 요구 역량 <span className="font-normal">· 공고 근거</span></th><th className="px-3 py-2.5 font-medium">개인 지원 전략 <span className="font-normal text-primary">· AI 추론</span></th><th className="w-10" /></tr></thead>
                <tbody>{c.hiringThemes.map((h, i) => <tr key={h.change} onClick={() => setTheme(i)} className="cursor-pointer border-b border-border last:border-0 hover:bg-primary-surface/40"><td className="px-5 py-4 font-medium">{h.change}</td><td className="px-3 py-4">{h.need}</td><td className="px-3 py-4 text-fg-2">{h.strategy}</td><td className="pr-4"><ArrowRight className="size-4 text-muted" /></td></tr>)}</tbody>
              </table>
            </Card>
            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><Lightbulb className="size-4 text-warning" />지원자가 기여할 수 있는 영역<InferBadge /></div><ul className="mt-2 space-y-1.5 text-[14px]">{c.hiringThemes.map((h) => <li key={h.need}>• {h.need} — {h.strategy}</li>)}</ul></Card>
              <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold">면접에서 사용할 핵심 인사이트<InferBadge /></div><ul className="mt-2 space-y-1.5 text-[14px]"><li>• 매출 {fmtPct(r.growth, 1, true)} 대비 영업이익률 {fmtPct(r.opMargin)} — 수익성 개선이 화두</li><li>• {c.strategy[0]}이(가) 채용 직무 KPI와 직결</li><li>• 리스크 &lsquo;{c.risks[0]}&rsquo;에 대한 나의 관점 준비</li></ul></Card>
            </div>
            <Dialog open={!!ht} onOpenChange={(o) => !o && setTheme(null)}>
              {ht && <DialogContent title={ht.change} desc="세 가지 근거를 나란히 확인해요" size="xl">
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-[12px] border border-border p-4"><div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-muted"><FileText className="size-3.5" />기업 자료 예시 <SourceBadge label="가상 공시" /></div><div className="text-[13px] text-fg-2">{ht.source}</div></div>
                  <div className="rounded-[12px] border border-border p-4"><div className="mb-2 text-[12px] font-semibold text-muted">채용공고 문구</div>{evidenceJob && <ul className="space-y-1.5 text-[13px]">{evidence.map((rq) => <li key={rq.id} className="rounded bg-primary-surface px-1.5 py-0.5">&ldquo;{rq.text}&rdquo;</li>)}</ul>}</div>
                  <div className="rounded-[12px] border border-border p-4"><div className="mb-2 text-[12px] font-semibold text-muted">내 경력 자료</div>{relatedProject ? <><div className="text-[14px] font-semibold">{relatedProject.name}</div><p className="mt-1 text-[13px] text-fg-2">{relatedProject.process}</p><div className="mt-2 text-[13px] font-medium text-success">{relatedProject.quantitative[0]}</div></> : <div className="text-[13px] text-muted">연결되는 경험이 없어요.</div>}</div>
                </div>
              </DialogContent>}
            </Dialog>
          </TabsContent>
          <TabsContent value="report"><Card className="flex flex-col items-start gap-4 p-8 md:flex-row md:items-center"><Sig size={56} mood="working" /><div className="flex-1"><div className="text-[17px] font-semibold">{c.name} 심층 리서치 리포트</div><p className="mt-1 text-[14px] text-fg-2">3분 요약부터 20페이지 심층 리포트까지. PDF 다운로드와 Notion 내보내기를 지원해요.</p></div><Link href={withJob(`/companies/${c.id}/report`, selectedJob?.id)}><Button>리포트 열기<ArrowRight /></Button></Link></Card></TabsContent>
        </div>
      </Tabs>
      <CompanyNextStepFor companyId={c.id} />
    </div>
  );
}
