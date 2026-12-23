"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeft, Star } from "lucide-react";
import type { Company } from "@/types";
import { Badge, CompanyMark, SourceBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useData, useUserData } from "@/stores/data";
import { JOBS } from "@/mocks/jobs";
import { withJob } from "@/features/job-journey";
import { dartSummary } from "@/features/dart/data";
import { cn, fmtDate } from "@/lib/utils";
import { toast } from "sonner";
import { CompanyJobNote, JourneyBar, useJourney } from "@/components/journey/journey";

/** 주소의 ?job= 공고 기준 (기업 화면 위 막대·이름 아래 문구·탭 주소 유지). 주소를 읽으므로 Suspense 안에서만 쓴다 */
function JourneyTop({ c }: { c: Company }) {
  const j = useJourney();
  return j && j.company.id === c.id ? <JourneyBar j={j} current="company" /> : null;
}
function JobNote({ c }: { c: Company }) {
  const j = useJourney();
  return j && j.company.id === c.id ? <CompanyJobNote j={j} /> : null;
}
function Tabs({ c }: { c: Company }) {
  const path = usePathname();
  const sp = useSearchParams();
  const job = JOBS.find((item) => item.id === sp.get("job") && item.companyId === c.id);
  const tabs = [["개요", `/companies/${c.id}`], ["재무 분석", `/companies/${c.id}/finance`], ["공시 분석", `/companies/${c.id}/disclosures`], ["심층 리포트", `/companies/${c.id}/report`]];
  return (
    <nav aria-label="기업 분석 메뉴" className="mt-5 flex gap-1 overflow-x-auto overflow-y-hidden scroll-thin border-b border-border">
      {tabs.map(([l, h]) => <Link key={h} href={withJob(h, job?.id)} aria-current={path === h ? "page" : undefined} className={cn("-mb-px shrink-0 border-b-2 px-3 py-2.5 text-[14px] font-medium", path === h ? "border-fg text-fg" : "border-transparent text-muted hover:text-fg")}>{l}</Link>)}
    </nav>
  );
}

/** at: 화면에 보이는 자료를 DART에서 받은 날. live면 지금 받은 것 */
export function CompanyHeader({ c, at, live = false }: { c: Company; at?: string; live?: boolean }) {
  const dart = dartSummary(c.id);
  const day = at ?? dart?.fetchedAt;
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const fav = d.favoriteCompanies.includes(c.id);
  return (
    <div className="mb-6">
      <React.Suspense fallback={null}><JourneyTop c={c} /></React.Suspense>
      <Link href="/companies" className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" />기업 검색</Link>
      <div className="mb-4 rounded-[10px] border border-border bg-surface-2/60 px-4 py-2 text-[12px] text-fg-2"><b>재무 숫자와 공시는 금융감독원 DART 자료</b>이고, 분석 글은 ChatGPT가 공시 원문을 읽고 썼어요. 채용공고는 예제예요. 투자 판단에는 쓰지 마세요.</div>
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <CompanyMark name={c.name} color={c.color} size={56} className="rounded-[14px]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted"><span>{c.nameEn}</span>{dart && <span className="num">· {dart.market}{dart.stockCode && ` ${dart.stockCode}`}</span>}<Badge size="sm">{c.industry}</Badge>{day && <SourceBadge label={live ? `DART 실시간 · ${fmtDate(day)}` : `DART · ${fmtDate(day)} 기준`} />}</div>
          <h1 className="mt-1 text-[28px] font-bold tracking-[-0.03em]">{c.name}</h1>
          <React.Suspense fallback={null}><JobNote c={c} /></React.Suspense>
        </div>
        <Button variant={fav ? "soft" : "secondary"} size="sm" onClick={() => { update((dd) => ({ favoriteCompanies: fav ? dd.favoriteCompanies.filter((x) => x !== c.id) : [...dd.favoriteCompanies, c.id] })); toast(fav ? "관심 기업에서 뺐어요." : "관심 기업으로 등록했어요."); }}><Star className={cn(fav && "fill-current")} />{fav ? "관심 기업" : "관심 기업 등록"}</Button>
      </div>
      <React.Suspense fallback={null}><Tabs c={c} /></React.Suspense>
    </div>
  );
}
