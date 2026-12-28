"use client";
/** 기업 검색의 회사 목록. 갖춰 둔 회사든 DART에서 찾은 회사든 같은 카드(또는 표의 한 줄)로 보인다 */
import Link from "next/link";
import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";
import { FavoriteStar } from "@/components/companies/favorite-star";
import { Badge, Card, CompanyMark } from "@/components/ui/primitives";
import type { CompanyCardInfo } from "@/features/dart/cards";
import { pctText, ratios, shortWon, type DartSummary } from "@/features/dart/data";
import { JOBS } from "@/mocks/jobs";
import { cn } from "@/lib/utils";
import { useUserData } from "@/stores/data";

/** 카드 오른쪽 위 미니 그래프: 5개년 매출. 세로축을 데이터 범위에 맞춰 오르내림이 보이게, 마우스를 올리면 연도별 매출 */
function RevenueSpark({ years }: { years: DartSummary["years"] }) {
  const data = years.map((x) => ({ year: x.year, v: x.revenue }));
  const first = years[0].year, last = years[years.length - 1].year;
  return (
    <div className="w-24 shrink-0 text-right" role="img" aria-label={`매출 추이 ${first}~${last}년: ${data.map((x) => `${x.year}년 ${shortWon(x.v)}`).join(", ")}`}>
      <div className="h-10">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 4, right: 3, bottom: 3, left: 3 }}>
            <YAxis hide domain={["dataMin", "dataMax"]} />
            <Tooltip
              cursor={false}
              allowEscapeViewBox={{ x: true, y: true }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as { year: number; v: number } | undefined;
                return active && p ? <div className="rounded-[6px] border border-border bg-surface px-2 py-1 text-[11px] whitespace-nowrap shadow-pop"><span className="text-muted">{p.year}</span> <b className="num font-semibold">{shortWon(p.v)}</b></div> : null;
              }}
            />
            <Line dataKey="v" stroke="var(--chart-1)" strokeWidth={2} dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-0.5 text-[10.5px] whitespace-nowrap text-muted">매출 추이 {String(first).slice(2)}–{String(last).slice(2)}년</div>
    </div>
  );
}

const stockOf = (c: CompanyCardInfo) => (c.dart ? [c.dart.market, c.dart.stockCode].filter(Boolean).join(" ") : c.stockCode === undefined ? "" : c.stockCode ? `상장 ${c.stockCode}` : "비상장");
/** 숫자가 없는 까닭: 아직 열지 않았거나, 열었지만 DART에 재무제표가 없다 */
const emptyText = (c: CompanyCardInfo) => (c.dart ? "DART에 재무제표 숫자가 없는 회사예요." : "누르면 5년치 재무제표와 공시를 지금 불러와요.");

export function CompanyCards({ items, view }: { items: CompanyCardInfo[]; view: "card" | "table" }) {
  const { mine } = useUserData();
  if (!items.length) return null;
  if (view === "table") return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-[13px]">
        <thead><tr className="border-b border-border text-left text-[12px] text-muted">{["기업", "산업", "매출(억원)", "성장률", "영업이익률", "부채비율", "ROE"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{items.map((c) => {
          const y = c.dart?.years.at(-1), r = y && ratios(y, c.dart!.years.at(-2));
          return (
            <tr key={c.id} className="border-b border-border last:border-0 hover:bg-surface-2/50">
              <td className="px-4 py-3"><div className="-my-1 flex items-center gap-0.5"><Link href={`/companies/${c.id}`} className="flex items-center gap-2 font-medium hover:text-primary"><CompanyMark name={c.name} color={c.color} size={24} className="rounded-[6px]" />{c.name}</Link><FavoriteStar id={c.id} name={c.name} /></div></td>
              <td className="px-4 py-3 text-fg-2">{c.industry || stockOf(c) || "-"}</td>
              {y && r ? <>
                <td className="num px-4 py-3">{Math.round(y.revenue).toLocaleString()}<span className="ml-1 text-[11px] text-muted">{y.year}</span></td>
                <td className={cn("num px-4 py-3", (r.growth ?? 0) >= 0 ? "text-success" : "text-error")}>{pctText(r.growth, 1, true)}</td>
                <td className="num px-4 py-3">{pctText(r.opMargin)}</td><td className="num px-4 py-3">{pctText(r.debtRatio, 0)}</td><td className="num px-4 py-3">{pctText(r.roe)}</td>
              </> : <td colSpan={5} className="px-4 py-3 text-muted">{emptyText(c)}</td>}
            </tr>
          );
        })}</tbody>
      </table>
    </Card>
  );
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map((c) => {
        const y = c.dart?.years.at(-1), r = y && ratios(y, c.dart!.years.at(-2)), jobs = mine ? [] : JOBS.filter((j) => j.companyId === c.id);
        return (
          <Card key={c.id} className="group relative h-full p-5 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]">
            <div className="flex items-start gap-3">
              <CompanyMark name={c.name} color={c.color} size={42} />
              <div className="min-w-0 flex-1">
                <div className="-my-1 flex items-center gap-0.5 font-semibold"><Link href={`/companies/${c.id}`} className="truncate group-hover:text-primary after:absolute after:inset-0 after:rounded-[inherit]">{c.name}</Link><FavoriteStar id={c.id} name={c.name} className="relative z-10" /></div>
                <div className="mt-0.5 text-[12px] text-muted">{[c.industry, stockOf(c)].filter(Boolean).join(" · ")}</div>
              </div>
              {y && <Link href={`/companies/${c.id}`} tabIndex={-1} className="relative z-10"><RevenueSpark years={c.dart!.years} /></Link>}
            </div>
            {c.dart?.summary && <p className="mt-3 line-clamp-2 text-[13px] text-fg-2">{c.dart.summary}</p>}
            {y && r ? (
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-[12px]">
                <div><div className="text-muted">매출({y.year})</div><div className="num mt-0.5 font-semibold">{shortWon(y.revenue)}</div></div>
                <div><div className="text-muted">성장률</div><div className={cn("num mt-0.5 font-semibold", (r.growth ?? 0) >= 0 ? "text-success" : "text-error")}>{pctText(r.growth, 1, true)}</div></div>
                <div><div className="text-muted">영업이익률</div><div className="num mt-0.5 font-semibold">{pctText(r.opMargin)}</div></div>
              </div>
            ) : <p className="mt-4 border-t border-border pt-3 text-[13px] text-muted">{emptyText(c)}</p>}
            {jobs.length > 0 && <div className="mt-3 flex flex-wrap gap-1">{jobs.map((j) => <Badge key={j.id} size="sm" tone="outline">{j.title}</Badge>)}</div>}
          </Card>
        );
      })}
    </div>
  );
}
