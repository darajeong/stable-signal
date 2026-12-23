"use client";
import * as React from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { COMPANIES } from "@/mocks/companies";
import { DART_INDEX, dartSummary, pctText, ratios, shortWon, type DartSummary } from "@/features/dart/data";
import { JOBS } from "@/mocks/jobs";
import { FavoriteStar } from "@/components/companies/favorite-star";
import { Badge, Card, Chip, CompanyMark, Input, PageHeader, Segmented, SourceBadge } from "@/components/ui/primitives";
import { cn, fmtDate } from "@/lib/utils";
import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";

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

export default function CompaniesPage() {
  const [q, setQ] = React.useState("");
  const [ind, setInd] = React.useState<string | null>(null);
  const [view, setView] = React.useState<"card" | "table">("card");
  const inds = [...new Set(COMPANIES.map((c) => c.industry))];
  const found = COMPANIES.map((c) => ({ ...c, dart: dartSummary(c.id)! })).filter((c) => c.dart);
  const list = found.filter((c) => (!q || (c.name + c.nameEn + c.dart.products.join()).toLowerCase().includes(q.toLowerCase())) && (!ind || c.industry === ind));
  return (
    <div>
      <PageHeader title="기업 검색" desc="5개년 재무, 사업부, 공시, 채용 의도를 한 화면에서 분석해요." eyebrow={<SourceBadge label={`금융감독원 DART 재무·공시 · ${fmtDate(DART_INDEX[0].fetchedAt)} 기준`} />} actions={<Segmented value={view} onChange={setView} options={[{ value: "card", label: "카드" }, { value: "table", label: "표" }]} />} />
      <div className="relative mb-3"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="기업명, 제품, 서비스" className="pl-10" aria-label="기업 검색" /></div>
      <div className="mb-5 flex flex-wrap gap-1.5"><Chip active={!ind} onClick={() => setInd(null)}>전체</Chip>{inds.map((i) => <Chip key={i} active={ind === i} onClick={() => setInd(i)}>{i}</Chip>)}</div>
      {view === "card" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => {
            const y = c.dart.years.at(-1)!; const r = ratios(y, c.dart.years.at(-2));
            return (
              <Card key={c.id} className="group relative h-full p-5 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]">
                <div className="flex items-start gap-3"><CompanyMark name={c.name} color={c.color} size={42} /><div className="min-w-0 flex-1"><div className="-my-1 flex items-center gap-0.5 font-semibold"><Link href={`/companies/${c.id}`} className="truncate group-hover:text-primary after:absolute after:inset-0 after:rounded-[inherit]">{c.name}</Link><FavoriteStar id={c.id} name={c.name} className="relative z-10" /></div><div className="text-[12px] text-muted">{c.industry} · {c.dart.market}{c.dart.stockCode ? ` ${c.dart.stockCode}` : ""}</div></div>
                  <Link href={`/companies/${c.id}`} tabIndex={-1} className="relative z-10"><RevenueSpark years={c.dart.years} /></Link>
                </div>
                <p className="mt-3 line-clamp-2 text-[13px] text-fg-2">{c.dart.summary}</p>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-[12px]">
                  <div><div className="text-muted">매출({y.year})</div><div className="num mt-0.5 font-semibold">{shortWon(y.revenue)}</div></div>
                  <div><div className="text-muted">성장률</div><div className={cn("num mt-0.5 font-semibold", (r.growth ?? 0) >= 0 ? "text-success" : "text-error")}>{pctText(r.growth, 1, true)}</div></div>
                  <div><div className="text-muted">영업이익률</div><div className="num mt-0.5 font-semibold">{pctText(r.opMargin)}</div></div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">{JOBS.filter((j) => j.companyId === c.id).map((j) => <Badge key={j.id} size="sm" tone="outline">{j.title}</Badge>)}</div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead><tr className="border-b border-border text-left text-[12px] text-muted">{["기업", "산업", "매출(억원)", "성장률", "영업이익률", "부채비율", "ROE"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>{list.map((c) => { const y = c.dart.years.at(-1)!; const r = ratios(y, c.dart.years.at(-2)); return (
              <tr key={c.id} className="border-b border-border last:border-0 hover:bg-surface-2/50"><td className="px-4 py-3"><div className="-my-1 flex items-center gap-0.5"><Link href={`/companies/${c.id}`} className="flex items-center gap-2 font-medium hover:text-primary"><CompanyMark name={c.name} color={c.color} size={24} className="rounded-[6px]" />{c.name}</Link><FavoriteStar id={c.id} name={c.name} /></div></td><td className="px-4 py-3 text-fg-2">{c.industry}</td><td className="num px-4 py-3">{Math.round(y.revenue).toLocaleString()}</td><td className={cn("num px-4 py-3", (r.growth ?? 0) >= 0 ? "text-success" : "text-error")}>{pctText(r.growth, 1, true)}</td><td className="num px-4 py-3">{pctText(r.opMargin)}</td><td className="num px-4 py-3">{pctText(r.debtRatio, 0)}</td><td className="num px-4 py-3">{pctText(r.roe)}</td></tr>
            ); })}</tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
