"use client";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import type { FinancialStatement, FinancialYear } from "@/types";
import { ChartCard, ChartTooltip, SERIES, axisProps, gridProps } from "@/components/charts/chart-kit";
import { splitQuarter, ratios } from "@/mocks/companies";

export type Period = "annual" | "quarter";
export type Unit = "억원" | "조원";

export function fmtUnit(v: number, unit: Unit) {
  return unit === "조원" ? `${(v / 10000).toFixed(2)}조` : `${Math.round(v).toLocaleString()}억`;
}
const conv = (v: number, unit: Unit) => (unit === "조원" ? Math.round((v / 10000) * 100) / 100 : v);

export function seriesOf(fs: FinancialStatement, keys: (keyof FinancialYear)[], period: Period, years: number): ({ label: string } & Record<string, number | string>)[] {
  const ys = fs.years.slice(-years);
  if (period === "annual") return ys.map((y) => ({ label: String(y.year), ...Object.fromEntries(keys.map((k) => [k, y[k] as number])) }));
  return ys.flatMap((y) => {
    const qs = keys.map((k) => splitQuarter(y[k] as number));
    return [0, 1, 2, 3].map((q) => ({ label: `${String(y.year).slice(2)}.Q${q + 1}`, ...Object.fromEntries(keys.map((k, i) => [k, qs[i][q]])) }));
  });
}

const LABEL: Partial<Record<keyof FinancialYear, string>> = { revenue: "매출액", operatingIncome: "영업이익", netIncome: "당기순이익", rnd: "연구개발비", cfo: "영업활동CF", cfi: "투자활동CF", cff: "재무활동CF", totalAssets: "자산총계", totalLiabilities: "부채총계", equity: "자본총계" };

export function MetricBar({ fs, k, period, years, unit, title, color = SERIES[0], source }: { fs: FinancialStatement; k: keyof FinancialYear; period: Period; years: number; unit: Unit; title: string; color?: string; source: string }) {
  const data = seriesOf(fs, [k], period, years).map((r) => ({ ...r, v: conv(r[k as string] as number, unit) }));
  return (
    <ChartCard title={title} desc={`단위: ${unit} · ${fs.basis} · ${period === "annual" ? "연간" : "분기(연간 실적의 계절 가중 분할, 가상)"}`} filename={`${fs.companyId}_${String(k)}`} header={["기간", `${LABEL[k] ?? String(k)}(${unit})`, "전기 대비(%)"]}
      rows={data.map((r, i) => [r.label, r.v, i ? Number((((r.v - data[i - 1].v) / Math.abs(data[i - 1].v || 1)) * 100).toFixed(1)) : "-"])} source={source}>
      <ResponsiveContainer>
        <BarChart data={data} barCategoryGap={period === "annual" ? "30%" : "18%"}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="label" {...axisProps} interval={period === "quarter" ? 1 : 0} />
          <YAxis {...axisProps} width={70} tickFormatter={(v) => (unit === "조원" ? `${v}조` : Number(v).toLocaleString())} />
          <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<YoYTooltip data={data} unit={unit} name={LABEL[k] ?? ""} />} />
          <Bar dataKey="v" name={LABEL[k]} radius={[4, 4, 0, 0]}>
            {data.map((r, i) => <Cell key={i} fill={r.v < 0 ? "var(--error)" : color} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function YoYTooltip({ active, payload, label, data, unit, name }: { active?: boolean; payload?: { value: number }[]; label?: string; data: { label: string; v: number }[]; unit: Unit; name: string }) {
  if (!active || !payload?.length) return null;
  const i = data.findIndex((d) => d.label === label);
  const prev = i > 0 ? data[i - 1].v : null;
  const yoyIdx = data[0]?.label.includes("Q") ? i - 4 : i - 1;
  const yoy = yoyIdx >= 0 ? ((data[i].v - data[yoyIdx].v) / Math.abs(data[yoyIdx].v || 1)) * 100 : null;
  return (
    <div className="rounded-[10px] border border-border bg-surface px-3 py-2.5 shadow-pop">
      <div className="text-[12px] font-semibold">{label}</div>
      <div className="num mt-1 text-[15px] font-bold">{name} {unit === "조원" ? `${payload[0].value}조` : `${payload[0].value.toLocaleString()}억`}</div>
      {yoy !== null && <div className={`num text-[12px] ${yoy >= 0 ? "text-success" : "text-error"}`}>전년 동기 대비 {yoy >= 0 ? "+" : ""}{yoy.toFixed(1)}%</div>}
      {prev !== null && data[0]?.label.includes("Q") && <div className="num text-[11px] text-muted">직전 분기 대비 {(((data[i].v - prev) / Math.abs(prev || 1)) * 100).toFixed(1)}%</div>}
    </div>
  );
}

export function MarginLine({ fs, years, source }: { fs: FinancialStatement; years: number; source: string }) {
  const ys = fs.years.slice(-years);
  const data = ys.map((y) => { const r = ratios(y); return { label: String(y.year), 영업이익률: Number(r.opMargin.toFixed(1)), 순이익률: Number(r.netMargin.toFixed(1)) }; });
  return (
    <ChartCard title="수익성 추이" desc="영업이익률·순이익률 (%)" filename={`${fs.companyId}_margin`} header={["연도", "영업이익률(%)", "순이익률(%)"]} rows={data.map((d) => [d.label, d.영업이익률, d.순이익률])} legend={[{ label: "영업이익률", color: SERIES[0] }, { label: "순이익률", color: SERIES[1] }]} source={source}>
      <ResponsiveContainer>
        <LineChart data={data}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} width={44} unit="%" />
          <Tooltip content={<ChartTooltip unit="%" />} />
          <Line dataKey="영업이익률" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "var(--surface)" }} activeDot={{ r: 5 }} />
          <Line dataKey="순이익률" stroke={SERIES[1]} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "var(--surface)" }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** 매출·영업이익 복합: 이중축 대신 두 패널(같은 X축)로 구성 */
export function RevenueOpCombo({ fs, years, unit, period, source }: { fs: FinancialStatement; years: number; unit: Unit; period: Period; source: string }) {
  const data = seriesOf(fs, ["revenue", "operatingIncome"], period, years).map((r) => ({ label: r.label, 매출액: conv(r.revenue as number, unit), 영업이익: conv(r.operatingIncome as number, unit) }));
  return (
    <ChartCard title="매출액과 영업이익" desc="척도가 달라 두 패널로 나눠 같은 기간을 비교해요 (이중축 미사용)" filename={`${fs.companyId}_rev_op`} header={["기간", `매출액(${unit})`, `영업이익(${unit})`]} rows={data.map((d) => [d.label, d.매출액, d.영업이익])} legend={[{ label: "매출액", color: SERIES[0] }, { label: "영업이익", color: SERIES[2] }]} source={source} height={300}>
      <div className="flex h-full flex-col">
        <div className="h-[58%]"><ResponsiveContainer><BarChart data={data} syncId="combo"><CartesianGrid {...gridProps} /><XAxis dataKey="label" hide /><YAxis {...axisProps} width={70} tickFormatter={(v) => Number(v).toLocaleString()} /><Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip />} /><Bar dataKey="매출액" fill={SERIES[0]} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        <div className="h-[42%]"><ResponsiveContainer><BarChart data={data} syncId="combo"><CartesianGrid {...gridProps} /><XAxis dataKey="label" {...axisProps} interval={period === "quarter" ? 1 : 0} /><YAxis {...axisProps} width={70} tickFormatter={(v) => Number(v).toLocaleString()} /><Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip />} /><Bar dataKey="영업이익" radius={[4, 4, 0, 0]}>{data.map((r, i) => <Cell key={i} fill={r.영업이익 < 0 ? "var(--error)" : SERIES[2]} />)}</Bar></BarChart></ResponsiveContainer></div>
      </div>
    </ChartCard>
  );
}

export function SegmentStack({ fs, years, source }: { fs: FinancialStatement; years: number; source: string }) {
  const ys = fs.years.slice(-years);
  const names = ys[0].segments.map((s) => s.name);
  const data = ys.map((y) => ({ label: String(y.year), ...Object.fromEntries(y.segments.map((s) => [s.name, s.revenue])) }));
  const colors = names.map((_, i) => SERIES[i] ?? "var(--chart-5)");
  return (
    <ChartCard title="사업부별 매출 구성" desc="단위: 억원 · 막대 사이 2px 간격으로 구분" filename={`${fs.companyId}_segments`} header={["연도", ...names]} rows={data.map((d) => [d.label, ...names.map((n) => (d as Record<string, number | string>)[n] as number)])} legend={names.map((n, i) => ({ label: n, color: colors[i] }))} source={source}>
      <ResponsiveContainer>
        <BarChart data={data} barCategoryGap="30%">
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} width={70} tickFormatter={(v) => Number(v).toLocaleString()} />
          <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip unit="억" />} />
          {names.map((n, i) => <Bar key={n} dataKey={n} stackId="s" fill={colors[i]} stroke="var(--surface)" strokeWidth={2} radius={i === names.length - 1 ? [4, 4, 0, 0] : 0} />)}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function SegmentGrowth({ fs, source }: { fs: FinancialStatement; source: string }) {
  const y = fs.years[4], p = fs.years[3];
  const data = y.segments.map((s) => { const prev = p.segments.find((x) => x.name === s.name)!; return { label: s.name, 성장률: Number((((s.revenue - prev.revenue) / prev.revenue) * 100).toFixed(1)) }; }).sort((a, b) => b.성장률 - a.성장률);
  return (
    <ChartCard title="사업부별 성장률" desc="2025년 전년 대비 (%)" filename={`${fs.companyId}_seg_growth`} header={["사업부", "성장률(%)"]} rows={data.map((d) => [d.label, d.성장률])} source={source}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 10 }}>
          <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
          <XAxis type="number" {...axisProps} unit="%" />
          <YAxis type="category" dataKey="label" {...axisProps} width={120} />
          <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip unit="%" />} />
          <Bar dataKey="성장률" radius={[0, 4, 4, 0]} barSize={16}>{data.map((d, i) => <Cell key={i} fill={d.성장률 < 0 ? "var(--error)" : SERIES[0]} />)}</Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function CashFlowChart({ fs, years, unit, source }: { fs: FinancialStatement; years: number; unit: Unit; source: string }) {
  const data = fs.years.slice(-years).map((y) => ({ label: String(y.year), 영업활동: conv(y.cfo, unit), 투자활동: conv(y.cfi, unit), 재무활동: conv(y.cff, unit) }));
  return (
    <ChartCard title="현금흐름 추이" desc={`단위: ${unit}`} filename={`${fs.companyId}_cashflow`} header={["연도", "영업활동", "투자활동", "재무활동"]} rows={data.map((d) => [d.label, d.영업활동, d.투자활동, d.재무활동])} legend={[{ label: "영업활동", color: SERIES[0] }, { label: "투자활동", color: SERIES[1] }, { label: "재무활동", color: SERIES[2] }]} source={source}>
      <ResponsiveContainer>
        <BarChart data={data} barCategoryGap="24%" barGap={2}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} width={70} tickFormatter={(v) => Number(v).toLocaleString()} />
          <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip />} />
          <Bar dataKey="영업활동" fill={SERIES[0]} radius={[4, 4, 0, 0]} />
          <Bar dataKey="투자활동" fill={SERIES[1]} radius={[4, 4, 0, 0]} />
          <Bar dataKey="재무활동" fill={SERIES[2]} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function BalanceChart({ fs, years, unit, source }: { fs: FinancialStatement; years: number; unit: Unit; source: string }) {
  const data = fs.years.slice(-years).map((y) => ({ label: String(y.year), 부채: conv(y.totalLiabilities, unit), 자본: conv(y.equity, unit) }));
  return (
    <ChartCard title="자산 · 부채 · 자본 구성" desc={`자산총계 = 부채 + 자본 · 단위: ${unit}`} filename={`${fs.companyId}_balance`} header={["연도", "부채", "자본", "자산총계"]} rows={data.map((d) => [d.label, d.부채, d.자본, Math.round((d.부채 + d.자본) * 100) / 100])} legend={[{ label: "부채", color: SERIES[1] }, { label: "자본", color: SERIES[0] }]} source={source}>
      <ResponsiveContainer>
        <BarChart data={data} barCategoryGap="30%">
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} width={70} tickFormatter={(v) => Number(v).toLocaleString()} />
          <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip />} />
          <Bar dataKey="자본" stackId="a" fill={SERIES[0]} stroke="var(--surface)" strokeWidth={2} />
          <Bar dataKey="부채" stackId="a" fill={SERIES[1]} stroke="var(--surface)" strokeWidth={2} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
