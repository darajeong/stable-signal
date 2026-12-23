"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { Download } from "lucide-react";
import { COMPANIES } from "@/mocks/companies";
import { filingUrl, pctText, ratios, sourceLine, type Basis, type DartStatement, type DartYear, type Ratios as RatioSet } from "@/features/dart/data";
import { useDart } from "@/features/dart/use-dart";
import { CompanyHeader } from "@/components/companies/company-header";
import { CompanyNextStepFor } from "@/components/journey/journey";
import { BalanceChart, CashFlowChart, MarginLine, MetricBar, RevenueOpCombo, RndBar, SegmentGrowth, SegmentStack, type Period, type Unit } from "@/components/companies/fin-charts";
import { Badge, Card, Empty, NativeSelect, Segmented, Skeleton } from "@/components/ui/primitives";
import { JumpBar, Sec, SrcBadge, type SecDef } from "@/components/jobs/sections";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { cn, downloadText, fmtPct, toCsv } from "@/lib/utils";

const badge = <SrcBadge label="DART 자료" title="금융감독원 DART에 올라온 자료를 그대로 정리했어요" />;
const SECTIONS: SecDef[] = [
  { id: "charts", label: "차트", badge, desc: "매출 · 이익 · 현금흐름 · 재무상태를 그림으로" },
  { id: "is", label: "손익계산서", badge, desc: "얼마를 벌고 얼마를 썼는지" },
  { id: "bs", label: "재무상태표", badge, desc: "가진 것과 갚아야 할 것" },
  { id: "cf", label: "현금흐름표", badge, desc: "실제로 들어오고 나간 돈" },
  { id: "ratio", label: "주요 재무비율", badge, desc: "성장성 · 수익성 · 안정성을 비율로" },
];

export default function FinancePage() {
  const { id } = useParams<{ id: string }>();
  const c = COMPANIES.find((x) => x.id === id);
  const [basis, setBasis] = React.useState<Basis>("연결");
  const [picked, setPeriod] = React.useState<Period>("annual");
  const [unit, setUnit] = React.useState<Unit>("억원");
  const [years, setYears] = React.useState(5);
  const { data: dart, failed, live, retry } = useDart(id, !!c);
  if (!c) return <Empty icon={<Sig mood="concerned" size={56} />} title="기업을 찾을 수 없어요." />;
  const fs = dart?.finance[basis];
  const hasQuarters = !!fs?.quarters.length;
  const period: Period = hasQuarters ? picked : "annual";
  const src = fs ? sourceLine(fs) + (period === "quarter" ? ", 분기·반기보고서" : "") : "";
  // 사업부와 연구개발비는 사업보고서에 연결 기준으로 적혀 있다
  const segments = basis === "연결" ? dart?.segments : null;
  const rnd = basis === "연결" ? dart?.rnd ?? [] : [];
  const report = dart ? `자료 출처 · 금융감독원 DART ${dart.report.title}` : "";
  return (
    <div>
      <CompanyHeader c={c} at={dart?.fetchedAt} live={live} />
      {fs && <JumpBar items={SECTIONS} className="-mt-4 mb-5" />}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Segmented value={basis} onChange={setBasis} options={[{ value: "연결", label: "연결" }, { value: "별도", label: "별도" }]} />
        {hasQuarters && <Segmented value={period} onChange={setPeriod} options={[{ value: "annual", label: "연간" }, { value: "quarter", label: "분기" }]} />}
        <Segmented value={unit} onChange={setUnit} options={[{ value: "억원", label: "억원" }, { value: "조원", label: "조원" }]} />
        <NativeSelect value={years} onChange={(e) => setYears(Number(e.target.value))} className="h-9 w-[120px]" aria-label="기간"><option value={3}>최근 3년</option><option value={5}>최근 5년</option></NativeSelect>
        <div className="ml-auto flex items-center gap-2 text-[12px] text-muted">{dart && <><Badge size="sm">{basis}</Badge><Badge size="sm">KRW</Badge><Badge size="sm">{dart.profile.fiscalMonth}월 결산</Badge></>}</div>
      </div>
      {fs && <p className="mb-4 text-sm text-muted">{src}</p>}
      {failed ? (
        <Empty title="재무 데이터를 불러오지 못했어요." action={<Button size="sm" onClick={retry}>다시 시도</Button>} />
      ) : !dart || !fs ? (
        <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <Card key={i} className="p-5"><Skeleton className="mb-4 w-40" /><Skeleton className="h-[240px]" /></Card>)}</div>
      ) : (
        <div className="space-y-12">
          <Sec s={SECTIONS[0]}>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <MetricBar id={id} fs={fs} k="revenue" period={period} years={years} unit={unit} title="매출액 추이" source={src} />
              <MetricBar id={id} fs={fs} k="operatingIncome" period={period} years={years} unit={unit} title="영업이익 추이" color="var(--chart-3)" source={src} />
              <MarginLine id={id} fs={fs} years={years} source={src} />
              <MetricBar id={id} fs={fs} k="netIncome" period={period} years={years} unit={unit} title="당기순이익 추이" color="var(--chart-2)" source={src} />
              <RevenueOpCombo id={id} fs={fs} years={years} unit={unit} period={period} source={src} />
              {segments && <SegmentStack id={id} segments={segments} source={report} />}
              {segments && segments.years.length > 1 && <SegmentGrowth id={id} segments={segments} source={report} />}
              <CashFlowChart id={id} fs={fs} years={years} unit={unit} source={src} />
              <BalanceChart id={id} fs={fs} years={years} unit={unit} source={src} />
              {rnd.length > 1 && <RndBar id={id} rnd={rnd} unit={unit} source={report} />}
            </div>
          </Sec>
          <Sec s={SECTIONS[1]}><Statement id={id} fs={fs} at={dart.fetchedAt} unit={unit} name="손익계산서" rows={[["매출액(영업수익)", "revenue"], ["매출원가", "cogs"], ["매출총이익", "grossProfit", true], ["판매비와관리비", "sga"], ["영업비용", "opex"], ["영업이익", "operatingIncome", true], ["법인세차감전순이익", "pretaxIncome"], ["법인세비용", "tax"], ["당기순이익", "netIncome", true]]} /></Sec>
          <Sec s={SECTIONS[2]}><Statement id={id} fs={fs} at={dart.fetchedAt} unit={unit} name="재무상태표" rows={[["유동자산", "currentAssets"], ["  (현금및현금성자산)", "cash"], ["자산총계", "totalAssets", true], ["유동부채", "currentLiabilities"], ["부채총계", "totalLiabilities", true], ["자본총계", "equity", true]]} /></Sec>
          <Sec s={SECTIONS[3]}><Statement id={id} fs={fs} at={dart.fetchedAt} unit={unit} name="현금흐름표" rows={[["영업활동현금흐름", "cfo", true], ["투자활동현금흐름", "cfi"], ["  (유형자산 취득 CAPEX)", "capex"], ["재무활동현금흐름", "cff"]]} /></Sec>
          <Sec s={SECTIONS[4]}><Ratios fs={fs} /></Sec>
        </div>
      )}
      <CompanyNextStepFor companyId={c.id} />
    </div>
  );
}

function Statement({ id, fs, at, unit, name, rows: all }: { id: string; fs: DartStatement; at: string; unit: Unit; name: string; rows: (readonly [string, keyof DartYear, boolean?])[] }) {
  const f = (v: number | null) => (v === null ? "-" : unit === "조원" ? (v / 10000).toFixed(2) : Math.round(v).toLocaleString());
  const rows = all.filter(([, k]) => fs.years.some((y) => y[k] !== null)); // 이 회사 재무제표에 없는 계정은 뺀다
  const [now, before] = [fs.years.at(-1)!, fs.years.at(-2)];
  const csv = () => downloadText(toCsv([[`${name}(${fs.basis}, ${unit}, 금융감독원 DART, ${at} 확인)`, ...fs.years.map((y) => String(y.year))], ...rows.map(([l, k]) => [l.trim(), ...fs.years.map((y) => (y[k] === null ? "" : Number(f(y[k]).replace(/,/g, ""))))])]), `${id}_${name}.csv`, "text/csv;charset=utf-8");
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-5 py-3"><div className="text-[14px] font-semibold">{name} <span className="ml-2 text-[12px] font-normal text-muted">{fs.basis} · {unit}</span></div><Button variant="secondary" size="xs" onClick={csv}><Download />CSV</Button></div>
      <div className="overflow-x-auto scroll-thin">
        <table className="w-full min-w-[720px] text-[13px]">
          <thead><tr className="border-b border-border text-right text-[12px] text-muted"><th className="px-5 py-2.5 text-left font-medium">계정</th>{fs.years.map((y) => <th key={y.year} className="px-4 py-2.5 font-medium">{y.year}</th>)}<th className="px-5 py-2.5 font-medium">YoY</th></tr></thead>
          <tbody>{rows.map(([l, k, strong]) => { const a = now[k], b = before?.[k]; const yoy = a !== null && b ? ((a - b) / Math.abs(b)) * 100 : null; return (
            <tr key={l} className={cn("border-b border-border last:border-0", strong && "bg-surface-2/60 font-semibold")}><td className={cn("px-5 py-2.5", l.startsWith("  ") && "pl-9 text-muted")}>{l.trim()}</td>{fs.years.map((y) => <td key={y.year} className={cn("num px-4 py-2.5 text-right", (y[k] ?? 0) < 0 && "text-error")}>{f(y[k])}</td>)}<td className={cn("num px-5 py-2.5 text-right", yoy === null ? "text-muted" : yoy >= 0 ? "text-success" : "text-error")}>{yoy === null ? "-" : fmtPct(yoy, 1, true)}</td></tr>
          ); })}</tbody>
        </table>
      </div>
      <div className="border-t border-border px-5 py-2.5 text-[11px] text-muted">
        DART 재무제표의 원 단위 숫자를 {unit}으로 바꿔 보여 드려요. 원문:{" "}
        {fs.sources.map((s, i) => <React.Fragment key={s.no}>{i > 0 && ", "}<a href={filingUrl(s.no)} target="_blank" rel="noreferrer" className="text-primary hover:underline">{s.title}</a>({s.years.join("·")}년)</React.Fragment>)}
      </div>
    </Card>
  );
}

function Ratios({ fs }: { fs: DartStatement }) {
  const rows: [string, (r: RatioSet) => string][] = [["매출 성장률", (r) => pctText(r.growth, 1, true)], ["매출총이익률", (r) => pctText(r.grossMargin)], ["영업이익률", (r) => pctText(r.opMargin)], ["순이익률", (r) => pctText(r.netMargin)], ["ROE", (r) => pctText(r.roe)], ["ROA", (r) => pctText(r.roa)], ["부채비율", (r) => pctText(r.debtRatio, 0)], ["유동비율", (r) => pctText(r.currentRatio, 0)], ["FCF(억원)", (r) => (r.fcf === null ? "-" : Math.round(r.fcf).toLocaleString())]];
  const made = fs.years.map((y, i) => ratios(y, fs.years[i - 1]));
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-[13px]">
        <thead><tr className="border-b border-border text-right text-[12px] text-muted"><th className="px-5 py-2.5 text-left font-medium">비율</th>{fs.years.map((y) => <th key={y.year} className="px-4 py-2.5 font-medium">{y.year}</th>)}</tr></thead>
        <tbody>{rows.filter(([, fn]) => made.some((r) => fn(r) !== "-")).map(([l, fn]) => <tr key={l} className="border-b border-border last:border-0"><td className="px-5 py-2.5">{l}</td>{fs.years.map((y, i) => <td key={y.year} className="num px-4 py-2.5 text-right">{fn(made[i])}</td>)}</tr>)}</tbody>
      </table>
      <div className="border-t border-border px-5 py-2.5 text-[11px] text-muted">DART 재무제표 숫자로 계산했어요. FCF = 영업활동현금흐름 − 유형자산 취득</div>
    </Card>
  );
}
