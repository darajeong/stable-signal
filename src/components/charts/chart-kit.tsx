"use client";
import * as React from "react";
import { BarChart3, Download, Table2 } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { Segmented } from "@/components/ui/primitives";
import { cn, downloadText, toCsv } from "@/lib/utils";

/** 검증된 범주형 팔레트 순서 (validate_palette.js light/dark PASS) */
export const SERIES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

export const axisProps = {
  tick: { fill: "var(--muted)", fontSize: 12 },
  axisLine: false,
  tickLine: false,
} as const;
export const gridProps = { stroke: "var(--chart-grid)", vertical: false } as const;

export function ChartTooltip({ active, payload, label, fmt, unit }: { active?: boolean; payload?: { name: string; value: number; color: string; dataKey: string }[]; label?: string; fmt?: (v: number) => string; unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[160px] rounded-[10px] border border-border bg-surface px-3 py-2.5 shadow-pop">
      <div className="mb-1.5 text-[12px] font-semibold text-fg">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 py-0.5 text-[12px]">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-fg-2">{p.name}</span>
          <span className="num ml-auto font-semibold text-fg">{fmt ? fmt(p.value) : p.value.toLocaleString()}{unit}</span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  if (items.length < 2) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5 text-[12px] text-fg-2"><span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />{i.label}</span>
      ))}
    </div>
  );
}

/** 차트 카드: 차트/표 보기, CSV 다운로드, 기준일 표기 */
export function ChartCard({ title, desc, children, rows, header, filename, legend, source, className, actions, height = 260 }: {
  title: string; desc?: string; children: React.ReactNode; rows: (string | number)[][]; header: string[]; filename: string;
  legend?: { label: string; color: string }[]; source?: string; className?: string; actions?: React.ReactNode; height?: number;
}) {
  const [view, setView] = React.useState<"chart" | "table">("chart");
  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h3 className="text-[15px] font-semibold text-fg">{title}</h3>
          {desc && <p className="mt-0.5 text-[12px] text-muted">{desc}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          {actions}
          <Segmented size="sm" value={view} onChange={setView} options={[{ value: "chart", label: <><BarChart3 />차트</> }, { value: "table", label: <><Table2 />표</> }]} />
          <button onClick={() => downloadText(toCsv([header, ...rows]), `${filename}.csv`, "text/csv;charset=utf-8")} className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-border px-2 text-[12px] text-fg-2 hover:bg-surface-2" aria-label="CSV 다운로드"><Download className="size-3.5" />CSV</button>
        </div>
      </div>
      {legend && view === "chart" && <div className="px-5 pt-3"><Legend items={legend} /></div>}
      <div className="px-3 pt-3 pb-2" style={{ minHeight: height }}>
        {view === "chart" ? <div style={{ height }}>{children}</div> : (
          <div className="max-h-[320px] overflow-auto px-2 scroll-thin">
            <table className="w-full text-[12px]">
              <thead><tr>{header.map((h) => <th key={h} className="sticky top-0 border-b border-border bg-surface py-2 pr-3 text-left font-medium text-muted">{h}</th>)}</tr></thead>
              <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={cn("border-b border-border py-2 pr-3", j > 0 && "num")}>{typeof c === "number" ? c.toLocaleString() : c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
      {source && <div className="border-t border-border px-5 py-2.5 text-[11px] text-muted">{source}</div>}
    </Card>
  );
}
