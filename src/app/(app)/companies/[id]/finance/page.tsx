"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { services } from "@/services";
import { COMPANIES, ratios } from "@/mocks/companies";
import type { FinancialStatement, FinancialYear } from "@/types";
import { CompanyHeader } from "@/components/companies/company-header";
import { CompanyNextStepFor } from "@/components/journey/journey";
import { BalanceChart, CashFlowChart, MarginLine, MetricBar, RevenueOpCombo, SegmentGrowth, SegmentStack, type Period, type Unit } from "@/components/companies/fin-charts";
import { Badge, Card, Empty, NativeSelect, Segmented, Skeleton } from "@/components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { cn, downloadText, fmtPct, toCsv } from "@/lib/utils";

export default function FinancePage() {
  const { id } = useParams<{ id: string }>();
  const c = COMPANIES.find((x) => x.id === id);
  const [basis, setBasis] = React.useState<"연결" | "별도">("연결");
  const [period, setPeriod] = React.useState<Period>("annual");
  const [unit, setUnit] = React.useState<Unit>("억원");
  const [years, setYears] = React.useState(5);
  const { data: fs, isLoading, isError, refetch } = useQuery({ queryKey: ["fin", id, basis], queryFn: () => services.companies.getFinancials(id, basis), enabled: !!c });
  if (!c) return <Empty icon={<Sig mood="concerned" size={56} />} title="기업을 찾을 수 없어요." />;
  const src = fs ? `자료 출처 · Stable Signal 가상 ${fs.basis} 재무제표 · ${fs.currency} · 회계기간 1~${fs.fiscalMonth}월 · 기준일 ${fs.asOf}${fs.restated ? " · 정정 반영" : ""} · 모의 데이터` : "";
  return (
    <div>
      <CompanyHeader c={c} />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Segmented value={basis} onChange={setBasis} options={[{ value: "연결", label: "연결" }, { value: "별도", label: "별도" }]} />
        <Segmented value={period} onChange={setPeriod} options={[{ value: "annual", label: "연간" }, { value: "quarter", label: "분기" }]} />
        <Segmented value={unit} onChange={setUnit} options={[{ value: "억원", label: "억원" }, { value: "조원", label: "조원" }]} />
        <NativeSelect value={years} onChange={(e) => setYears(Number(e.target.value))} className="h-9 w-[120px]" aria-label="기간"><option value={3}>최근 3년</option><option value={5}>최근 5년</option></NativeSelect>
        <div className="ml-auto flex items-center gap-2 text-[12px] text-muted">{fs && <><Badge size="sm">{fs.basis}</Badge><Badge size="sm">KRW</Badge><Badge size="sm">FY 12월 결산</Badge>{fs.restated && <Badge size="sm" tone="warning">정정공시 반영</Badge>}</>}</div>
      </div>
      {fs && <p className="mb-4 text-sm text-muted">{src}</p>}
      {isError ? (
        <Empty title="재무 데이터를 불러오지 못했어요." action={<Button size="sm" onClick={() => void refetch()}>다시 시도</Button>} />
      ) : isLoading || !fs ? (
        <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <Card key={i} className="p-5"><Skeleton className="mb-4 w-40" /><Skeleton className="h-[240px]" /></Card>)}</div>
      ) : (
        <Tabs defaultValue="charts">
          <TabsList><TabsTrigger value="charts">차트</TabsTrigger><TabsTrigger value="is">손익계산서</TabsTrigger><TabsTrigger value="bs">재무상태표</TabsTrigger><TabsTrigger value="cf">현금흐름표</TabsTrigger><TabsTrigger value="ratio">주요 재무비율</TabsTrigger></TabsList>
          <div className="pt-6">
            <TabsContent value="charts">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <MetricBar fs={fs} k="revenue" period={period} years={years} unit={unit} title="매출액 추이" source={src} />
                <MetricBar fs={fs} k="operatingIncome" period={period} years={years} unit={unit} title="영업이익 추이" color="var(--chart-3)" source={src} />
                <MarginLine fs={fs} years={years} source={src} />
                <MetricBar fs={fs} k="netIncome" period={period} years={years} unit={unit} title="당기순이익 추이" color="var(--chart-2)" source={src} />
                <RevenueOpCombo fs={fs} years={years} unit={unit} period={period} source={src} />
                <SegmentStack fs={fs} years={years} source={src} />
                <SegmentGrowth fs={fs} source={src} />
                <CashFlowChart fs={fs} years={years} unit={unit} source={src} />
                <BalanceChart fs={fs} years={years} unit={unit} source={src} />
                <MetricBar fs={fs} k="rnd" period="annual" years={years} unit={unit} title="연구개발비 추이" color="var(--chart-4)" source={src} />
              </div>
            </TabsContent>
            <TabsContent value="is"><Statement fs={fs} unit={unit} name="손익계산서" rows={[["매출액", "revenue"], ["매출원가", "cogs"], ["매출총이익", "grossProfit", true], ["판매비와관리비", "sga"], ["  (연구개발비)", "rnd"], ["영업이익", "operatingIncome", true], ["영업외손익", "nonOperating"], ["법인세차감전순이익", "pretaxIncome"], ["법인세비용", "tax"], ["당기순이익", "netIncome", true]]} /></TabsContent>
            <TabsContent value="bs"><Statement fs={fs} unit={unit} name="재무상태표" rows={[["유동자산", "currentAssets"], ["  (현금및현금성자산)", "cash"], ["자산총계", "totalAssets", true], ["유동부채", "currentLiabilities"], ["부채총계", "totalLiabilities", true], ["자본총계", "equity", true]]} /></TabsContent>
            <TabsContent value="cf"><Statement fs={fs} unit={unit} name="현금흐름표" rows={[["영업활동현금흐름", "cfo", true], ["투자활동현금흐름", "cfi"], ["  (설비투자 CAPEX)", "capex"], ["재무활동현금흐름", "cff"]]} /></TabsContent>
            <TabsContent value="ratio"><Ratios fs={fs} /></TabsContent>
          </div>
        </Tabs>
      )}
      <CompanyNextStepFor companyId={c.id} />
    </div>
  );
}

function Statement({ fs, unit, name, rows }: { fs: FinancialStatement; unit: Unit; name: string; rows: (readonly [string, keyof FinancialYear, boolean?])[] }) {
  const f = (v: number) => (unit === "조원" ? (v / 10000).toFixed(2) : Math.round(v).toLocaleString());
  const csv = () => downloadText(toCsv([[`${name}(${fs.basis}, ${unit}, Stable Signal 가상 재무제표, 기준일 ${fs.asOf})`, ...fs.years.map((y) => String(y.year))], ...rows.map(([l, k]) => [l.trim(), ...fs.years.map((y) => Number(f(y[k] as number).replace(/,/g, "")))])]), `${fs.companyId}_${name}.csv`, "text/csv;charset=utf-8");
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-5 py-3"><div className="text-[14px] font-semibold">{name} <span className="ml-2 text-[12px] font-normal text-muted">{fs.basis} · {unit} · 기준일 {fs.asOf}</span></div><Button variant="secondary" size="xs" onClick={csv}><Download />CSV</Button></div>
      <div className="overflow-x-auto scroll-thin">
        <table className="w-full min-w-[720px] text-[13px]">
          <thead><tr className="border-b border-border text-right text-[12px] text-muted"><th className="px-5 py-2.5 text-left font-medium">계정</th>{fs.years.map((y) => <th key={y.year} className="px-4 py-2.5 font-medium">{y.year}</th>)}<th className="px-5 py-2.5 font-medium">YoY</th></tr></thead>
          <tbody>{rows.map(([l, k, strong]) => { const a = fs.years[4][k] as number, b = fs.years[3][k] as number; const yoy = b ? ((a - b) / Math.abs(b)) * 100 : 0; return (
            <tr key={l} className={cn("border-b border-border last:border-0", strong && "bg-surface-2/60 font-semibold")}><td className={cn("px-5 py-2.5", l.startsWith("  ") && "pl-9 text-muted")}>{l.trim()}</td>{fs.years.map((y) => <td key={y.year} className={cn("num px-4 py-2.5 text-right", (y[k] as number) < 0 && "text-error")}>{f(y[k] as number)}</td>)}<td className={cn("num px-5 py-2.5 text-right", yoy >= 0 ? "text-success" : "text-error")}>{fmtPct(yoy, 1, true)}</td></tr>
          ); })}</tbody>
        </table>
      </div>
      <div className="border-t border-border px-5 py-2.5 text-[11px] text-muted">합계·비율·증감률은 동일한 모의 원장에서 계산되어 수학적으로 일관됩니다. 실제 재무제표가 아닙니다.</div>
    </Card>
  );
}

function Ratios({ fs }: { fs: FinancialStatement }) {
  const rows: [string, (r: ReturnType<typeof ratios>) => string][] = [["매출 성장률", (r) => fmtPct(r.growth, 1, true)], ["매출총이익률", (r) => fmtPct(r.grossMargin)], ["영업이익률", (r) => fmtPct(r.opMargin)], ["순이익률", (r) => fmtPct(r.netMargin)], ["ROE", (r) => fmtPct(r.roe)], ["ROA", (r) => fmtPct(r.roa)], ["부채비율", (r) => fmtPct(r.debtRatio, 0)], ["유동비율", (r) => fmtPct(r.currentRatio, 0)], ["연구개발비 비중", (r) => fmtPct(r.rndRatio)], ["FCF(억원)", (r) => r.fcf.toLocaleString()]];
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-[13px]">
        <thead><tr className="border-b border-border text-right text-[12px] text-muted"><th className="px-5 py-2.5 text-left font-medium">비율</th>{fs.years.map((y) => <th key={y.year} className="px-4 py-2.5 font-medium">{y.year}</th>)}</tr></thead>
        <tbody>{rows.map(([l, fn]) => <tr key={l} className="border-b border-border last:border-0"><td className="px-5 py-2.5">{l}</td>{fs.years.map((y, i) => <td key={y.year} className="num px-4 py-2.5 text-right">{i === 0 && l === "매출 성장률" ? "-" : fn(ratios(y, fs.years[i - 1]))}</td>)}</tr>)}</tbody>
      </table>
    </Card>
  );
}
