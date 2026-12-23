"use client";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { ChartCard, ChartTooltip, SERIES, axisProps, gridProps } from "@/components/charts/chart-kit";
import { ratios, type DartStatement, type DartYear, type Segments } from "@/features/dart/data";

export type Period = "annual" | "quarter";
export type Unit = "억원" | "조원";

export function fmtUnit(v: number, unit: Unit) {
  return unit === "조원" ? `${(v / 10000).toFixed(2)}조` : `${Math.round(v).toLocaleString()}억`;
}
const conv = (v: number, unit: Unit) => (unit === "조원" ? Math.round((v / 10000) * 100) / 100 : Math.round(v));

/** DART에 없는 값(null)이 있는 해는 뺀다. 분기는 매출·영업이익·순이익만 있다 */
export function seriesOf(fs: DartStatement, keys: (keyof DartYear)[], period: Period, years: number): ({ label: string } & Record<string, number | string>)[] {
  const rows: (Record<string, unknown> & { label: string })[] = period === "annual"
    ? fs.years.slice(-years).map((y) => ({ ...y, label: String(y.year) }))
    : fs.quarters.slice(-years * 4).map((q) => ({ ...q }));
  return rows.filter((row) => keys.every((k) => typeof row[k] === "number")).map((row) => ({ label: row.label, ...Object.fromEntries(keys.map((k) => [k, row[k] as number])) }));
}

const LABEL: Partial<Record<keyof DartYear, string>> = { revenue: "매출액", operatingIncome: "영업이익", netIncome: "당기순이익", cfo: "영업활동CF", cfi: "투자활동CF", cff: "재무활동CF", totalAssets: "자산총계", totalLiabilities: "부채총계", equity: "자본총계" };

export function MetricBar({ id, fs, k, period, years, unit, title, color = SERIES[0], source }: { id: string; fs: DartStatement; k: keyof DartYear; period: Period; years: number; unit: Unit; title: string; color?: string; source: string }) {
  const data = seriesOf(fs, [k], period, years).map((r) => ({ ...r, v: conv(r[k as string] as number, unit) }));
  return (
    <ChartCard title={title} desc={`단위: ${unit} · ${fs.basis} · ${period === "annual" ? "연간" : "분기(4분기는 연간에서 3분기까지의 누적을 뺀 값)"}`} filename={`${id}_${String(k)}`} header={["기간", `${LABEL[k] ?? String(k)}(${unit})`, "전기 대비(%)"]}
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

export function MarginLine({ id, fs, years, source }: { id: string; fs: DartStatement; years: number; source: string }) {
  const ys = fs.years.slice(-years);
  const data = ys.map((y) => { const r = ratios(y); return { label: String(y.year), 영업이익률: Number((r.opMargin ?? 0).toFixed(1)), 순이익률: Number((r.netMargin ?? 0).toFixed(1)) }; });
  return (
    <ChartCard title="수익성 추이" desc="영업이익률·순이익률 (%)" filename={`${id}_margin`} header={["연도", "영업이익률(%)", "순이익률(%)"]} rows={data.map((d) => [d.label, d.영업이익률, d.순이익률])} legend={[{ label: "영업이익률", color: SERIES[0] }, { label: "순이익률", color: SERIES[1] }]} source={source}>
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
export function RevenueOpCombo({ id, fs, years, unit, period, source }: { id: string; fs: DartStatement; years: number; unit: Unit; period: Period; source: string }) {
  const data = seriesOf(fs, ["revenue", "operatingIncome"], period, years).map((r) => ({ label: r.label, 매출액: conv(r.revenue as number, unit), 영업이익: conv(r.operatingIncome as number, unit) }));
  return (
    <ChartCard title="매출액과 영업이익" desc="척도가 달라 두 패널로 나눠 같은 기간을 비교해요 (이중축 미사용)" filename={`${id}_rev_op`} header={["기간", `매출액(${unit})`, `영업이익(${unit})`]} rows={data.map((d) => [d.label, d.매출액, d.영업이익])} legend={[{ label: "매출액", color: SERIES[0] }, { label: "영업이익", color: SERIES[2] }]} source={source} height={300}>
      <div className="flex h-full flex-col">
        <div className="h-[58%]"><ResponsiveContainer><BarChart data={data} syncId="combo"><CartesianGrid {...gridProps} /><XAxis dataKey="label" hide /><YAxis {...axisProps} width={70} tickFormatter={(v) => Number(v).toLocaleString()} /><Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip />} /><Bar dataKey="매출액" fill={SERIES[0]} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        <div className="h-[42%]"><ResponsiveContainer><BarChart data={data} syncId="combo"><CartesianGrid {...gridProps} /><XAxis dataKey="label" {...axisProps} interval={period === "quarter" ? 1 : 0} /><YAxis {...axisProps} width={70} tickFormatter={(v) => Number(v).toLocaleString()} /><Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip />} /><Bar dataKey="영업이익" radius={[4, 4, 0, 0]}>{data.map((r, i) => <Cell key={i} fill={r.영업이익 < 0 ? "var(--error)" : SERIES[2]} />)}</Bar></BarChart></ResponsiveContainer></div>
      </div>
    </ChartCard>
  );
}

/** 사업보고서의 사업부 매출 표. 내부거래 제거처럼 음수인 줄은 표에만 넣는다 */
export function SegmentStack({ id, segments, source }: { id: string; segments: Segments; source: string }) {
  const years = segments.years.map((year, k) => ({ year, k })).reverse();
  const plus = segments.rows.filter((r) => r.values.some((v) => v > 0));
  const big = plus.length > SERIES.length ? [...plus].sort((a, b) => b.values[0] - a.values[0]).slice(0, SERIES.length - 1) : plus;
  const small = plus.filter((r) => !big.includes(r));
  const rows = small.length ? [...big, { name: "그 밖", values: segments.years.map((_, k) => small.reduce((sum, r) => sum + r.values[k], 0)) }] : plus;
  const data = years.map(({ year, k }) => ({ label: String(year), ...Object.fromEntries(rows.map((r) => [r.name, Math.max(0, Math.round(r.values[k]))])) }));
  const colors = rows.map((_, i) => SERIES[i]);
  const minus = segments.rows.filter((r) => !plus.includes(r)).map((r) => r.name);
  return (
    <ChartCard title={`${segments.kind}별 매출 구성`} desc={`단위: 억원 · 사업보고서의 매출 표${minus.length ? ` · 음수인 '${minus.join(", ")}'은 표에서 볼 수 있어요` : ""}`} filename={`${id}_segments`} header={["구분", ...years.map(({ year }) => String(year))]} rows={segments.rows.map((r) => [r.name, ...years.map(({ k }) => Math.round(r.values[k]))])} legend={rows.map((r, i) => ({ label: r.name, color: colors[i] }))} source={source}>
      <ResponsiveContainer>
        <BarChart data={data} barCategoryGap="30%">
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} width={70} tickFormatter={(v) => Number(v).toLocaleString()} />
          <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip unit="억" />} />
          {rows.map((r, i) => <Bar key={r.name} dataKey={r.name} stackId="s" fill={colors[i]} stroke="var(--surface)" strokeWidth={2} radius={i === rows.length - 1 ? [4, 4, 0, 0] : 0} />)}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** 사업부마다 최근 해 매출, 비중, 전년 대비. 비중은 합계(내부거래 제거 포함)로 나눈다 */
export function segmentGrowth(segments: Segments) {
  const total = segments.rows.reduce((sum, r) => sum + r.values[0], 0);
  return segments.rows.filter((r) => r.values[0] > 0).map((r) => ({ name: r.name, revenue: r.values[0], share: (r.values[0] / total) * 100, growth: r.values[1] > 0 ? ((r.values[0] - r.values[1]) / r.values[1]) * 100 : null }));
}

export function SegmentGrowth({ id, segments, source }: { id: string; segments: Segments; source: string }) {
  const data = segmentGrowth(segments).filter((s) => s.growth !== null).map((s) => ({ label: s.name, 성장률: Number(s.growth!.toFixed(1)) })).sort((a, b) => b.성장률 - a.성장률);
  return (
    <ChartCard title={`${segments.kind}별 성장률`} desc={`${segments.years[0]}년 전년 대비 (%)`} filename={`${id}_seg_growth`} header={[segments.kind, "성장률(%)"]} rows={data.map((d) => [d.label, d.성장률])} source={source}>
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

/** 사업보고서의 연구개발비용 표(최근 3년까지) */
export function RndBar({ id, rnd, unit, source }: { id: string; rnd: { year: number; value: number }[]; unit: Unit; source: string }) {
  const data = rnd.map((r) => ({ label: String(r.year), v: conv(r.value, unit) }));
  return (
    <ChartCard title="연구개발비 추이" desc={`단위: ${unit} · 사업보고서의 연구개발비용 합계`} filename={`${id}_rnd`} header={["연도", `연구개발비(${unit})`]} rows={data.map((d) => [d.label, d.v])} source={source}>
      <ResponsiveContainer>
        <BarChart data={data} barCategoryGap="30%">
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} width={70} tickFormatter={(v) => (unit === "조원" ? `${v}조` : Number(v).toLocaleString())} />
          <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<YoYTooltip data={data} unit={unit} name="연구개발비" />} />
          <Bar dataKey="v" name="연구개발비" radius={[4, 4, 0, 0]} fill="var(--chart-4)" />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function CashFlowChart({ id, fs, years, unit, source }: { id: string; fs: DartStatement; years: number; unit: Unit; source: string }) {
  const data = seriesOf(fs, ["cfo", "cfi", "cff"], "annual", years).map((y) => ({ label: y.label, 영업활동: conv(y.cfo as number, unit), 투자활동: conv(y.cfi as number, unit), 재무활동: conv(y.cff as number, unit) }));
  return (
    <ChartCard title="현금흐름 추이" desc={`단위: ${unit}`} filename={`${id}_cashflow`} header={["연도", "영업활동", "투자활동", "재무활동"]} rows={data.map((d) => [d.label, d.영업활동, d.투자활동, d.재무활동])} legend={[{ label: "영업활동", color: SERIES[0] }, { label: "투자활동", color: SERIES[1] }, { label: "재무활동", color: SERIES[2] }]} source={source}>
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

export function BalanceChart({ id, fs, years, unit, source }: { id: string; fs: DartStatement; years: number; unit: Unit; source: string }) {
  const data = fs.years.slice(-years).map((y) => ({ label: String(y.year), 부채: conv(y.totalLiabilities, unit), 자본: conv(y.equity, unit) }));
  return (
    <ChartCard title="자산 · 부채 · 자본 구성" desc={`자산총계 = 부채 + 자본 · 단위: ${unit}`} filename={`${id}_balance`} header={["연도", "부채", "자본", "자산총계"]} rows={data.map((d) => [d.label, d.부채, d.자본, Math.round((d.부채 + d.자본) * 100) / 100])} legend={[{ label: "부채", color: SERIES[1] }, { label: "자본", color: SERIES[0] }]} source={source}>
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
