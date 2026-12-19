"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Star } from "lucide-react";
import type { Company } from "@/types";
import { Badge, CompanyMark, MockBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useData, useUserData } from "@/stores/data";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function CompanyHeader({ c }: { c: Company }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const path = usePathname();
  const fav = d.favoriteCompanies.includes(c.id);
  const tabs = [["개요", `/companies/${c.id}`], ["재무 분석", `/companies/${c.id}/finance`], ["공시 분석", `/companies/${c.id}/disclosures`], ["심층 리포트", `/companies/${c.id}/report`]];
  return (
    <div className="mb-6">
      <Link href="/companies" className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" />기업 탐색</Link>
      <div className="mb-4 rounded-[10px] border border-warning/30 bg-warning-surface px-4 py-2 text-[12px] text-warning">실제 기업명을 사용한 <b>가상 재무 데이터와 공시 예시</b>입니다. 실제 실적·공시·채용 상태가 아니며 투자 판단에 사용할 수 없습니다.</div>
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <CompanyMark name={c.name} color={c.color} size={56} className="rounded-[14px]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted"><span>{c.nameEn}</span>{c.ticker && <span className="num">· {c.market} {c.ticker}</span>}<Badge size="sm">{c.industry}</Badge><MockBadge /></div>
          <h1 className="mt-1 text-[28px] font-bold tracking-[-0.03em]">{c.name}</h1>
        </div>
        <Button variant={fav ? "soft" : "secondary"} size="sm" onClick={() => { update((dd) => ({ favoriteCompanies: fav ? dd.favoriteCompanies.filter((x) => x !== c.id) : [...dd.favoriteCompanies, c.id] })); toast(fav ? "관심 기업에서 뺐어요." : "관심 기업으로 등록했어요."); }}><Star className={cn(fav && "fill-current")} />{fav ? "관심 기업" : "관심 기업 등록"}</Button>
      </div>
      <div className="mt-5 flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map(([l, h]) => <Link key={h} href={h} className={cn("-mb-px shrink-0 border-b-2 px-3 py-2.5 text-[14px] font-medium", path === h ? "border-fg text-fg" : "border-transparent text-muted hover:text-fg")}>{l}</Link>)}
      </div>
    </div>
  );
}
