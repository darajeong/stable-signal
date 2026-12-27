"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, LoaderCircle, Search, Star } from "lucide-react";
import { COMPANIES } from "@/mocks/companies";
import { DART_INDEX, dartSummary, isCorpCode, pctText, ratios, shortWon, type DartSummary } from "@/features/dart/data";
import { useCompanySearch } from "@/features/dart/use-dart";
import { JOBS } from "@/mocks/jobs";
import { useUserData } from "@/stores/data";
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

/** 갖춰 둔 회사 말고도, DART에 자료를 낸 회사는 모두 이름으로 찾아 연다. shown: 위에 이미 나온 회사 */
function FromDart({ q, shown }: { q: string; shown: string[] }) {
  const { on, companies, loading, failed, retry } = useCompanySearch(q);
  if (!on) return q.trim() ? <p className="mt-6 text-[13px] text-muted">두 글자 이상 적으면 DART에서도 찾아요.</p> : null;
  const list = (companies ?? []).filter((x) => !shown.includes(x.id));
  return (
    <section aria-labelledby="dart-found" className="mt-8">
      <h2 id="dart-found" className="flex items-center gap-2 text-[16px] font-semibold">DART에서 찾은 회사{loading && <LoaderCircle className="size-4 animate-spin text-primary" aria-label="찾는 중" />}</h2>
      <p className="mt-0.5 mb-3 text-[13px] text-fg-2">누르면 5년치 재무제표와 공시를 지금 바로 불러와요. 이름이 같은 회사가 있으면 상장한 회사를 먼저 보여 드려요.</p>
      {failed ? <p role="status" className="text-[14px] text-fg-2">지금은 DART에서 찾지 못했어요. <button type="button" onClick={retry} className="font-medium text-primary hover:underline">다시 찾기</button></p>
        : !companies ? <p role="status" className="text-[14px] text-fg-2">DART에서 찾고 있어요. 처음 찾을 때는 10초쯤 걸려요.</p>
        : !list.length ? !loading && <p role="status" className="text-[14px] text-fg-2">{shown.length ? "이 이름으로 찾은 다른 회사는 없어요." : "이 이름으로 찾은 회사가 없어요. 앱이나 서비스 이름이라면 그것을 만든 회사 이름으로 찾아보세요."}</p>
        : <Card><ul className="divide-y divide-border">{list.map((x) => (
          <li key={x.id}><Link href={`/companies/${x.id}`} className="group flex items-center gap-3 px-5 py-3 hover:bg-surface-2/50">
            <CompanyMark name={x.name} color="var(--chart-1)" size={32} className="rounded-[8px]" />
            <span className="min-w-0 flex-1 truncate text-[14px] font-medium group-hover:text-primary">{x.name}</span>
            <Badge size="sm" tone={x.stockCode ? "primary" : "outline"}>{x.stockCode ? `상장 ${x.stockCode}` : "비상장"}</Badge>
            <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />
          </Link></li>
        ))}</ul></Card>}
    </section>
  );
}

export default function CompaniesPage() {
  return <React.Suspense><Companies /></React.Suspense>;
}

function Companies() {
  const { d } = useUserData();
  const [q, setQ] = React.useState(useSearchParams().get("q") ?? "");
  const [ind, setInd] = React.useState<string | null>(null);
  const [view, setView] = React.useState<"card" | "table">("card");
  const inds = [...new Set(COMPANIES.map((c) => c.industry))];
  const found = COMPANIES.map((c) => ({ ...c, dart: dartSummary(c.id)! })).filter((c) => c.dart);
  const starred = d.favoriteCompanies.filter(isCorpCode).map((id) => ({ id, name: d.companyNames?.[id] ?? "" })).filter((x) => x.name);
  const list = found.filter((c) => (!q || (c.name + c.nameEn + c.dart.products.join()).toLowerCase().includes(q.toLowerCase())) && (!ind || c.industry === ind));
  return (
    <div>
      <PageHeader title="기업 검색" desc="5개년 재무, 사업부, 공시, 채용 의도를 한 화면에서 분석해요. 아래에 없는 회사도 이름으로 찾으면 DART에서 바로 불러와요." eyebrow={<SourceBadge label={`금융감독원 DART 재무·공시 · ${fmtDate(DART_INDEX[0].fetchedAt)} 기준`} />} actions={<Segmented value={view} onChange={setView} options={[{ value: "card", label: "카드" }, { value: "table", label: "표" }]} />} />
      <div className="relative mb-3"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="회사 이름으로 찾기 (예: 크래프톤, 삼성SDS)" className="pl-10" aria-label="기업 검색" /></div>
      <div className="mb-5 flex flex-wrap gap-1.5"><Chip active={!ind} onClick={() => setInd(null)}>전체</Chip>{inds.map((i) => <Chip key={i} active={ind === i} onClick={() => setInd(i)}>{i}</Chip>)}</div>
      {starred.length > 0 && !q && <p className="-mt-2 mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]"><span className="inline-flex items-center gap-1 text-muted"><Star className="size-3.5 fill-warning text-warning" aria-hidden />별표한 회사</span>{starred.map((x) => <Link key={x.id} href={`/companies/${x.id}`} className="font-medium text-primary hover:underline">{x.name}</Link>)}</p>}
      {!list.length ? null : view === "card" ? (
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
      <FromDart q={q} shown={list.map((c) => c.id)} />
    </div>
  );
}
