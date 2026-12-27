"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { LoaderCircle, Search } from "lucide-react";
import { companyCards, matchCompany, type CompanyCardInfo } from "@/features/dart/cards";
import { colorOf, DART_INDEX } from "@/features/dart/data";
import { useCompanySearch } from "@/features/dart/use-dart";
import { useUserData } from "@/stores/data";
import { CompanyCards } from "@/components/companies/company-cards";
import { Chip, Input, PageHeader, Segmented, SourceBadge } from "@/components/ui/primitives";
import { fmtDate } from "@/lib/utils";

type View = "card" | "table";

/** 목록에 없는 회사도, DART에 자료를 낸 회사는 모두 이름으로 찾아 같은 카드로 보여 준다. all: 이미 아는 회사, shown: 위에 이미 나온 회사 */
function FromDart({ q, all, shown, view }: { q: string; all: CompanyCardInfo[]; shown: string[]; view: View }) {
  const { on, companies, loading, failed, retry } = useCompanySearch(q);
  if (!on) return q.trim() ? <p className="mt-6 text-[13px] text-muted">두 글자 이상 적으면 DART에서도 찾아요.</p> : null;
  const list = (companies ?? []).filter((x) => !shown.includes(x.id)).map((x): CompanyCardInfo => all.find((c) => c.id === x.id) ?? { ...x, nameEn: "", industry: "", color: colorOf(x.id) });
  return (
    <section aria-labelledby="dart-found" className={shown.length ? "mt-8" : ""}>
      <h2 id="dart-found" className="flex items-center gap-2 text-[16px] font-semibold">DART에서 찾은 회사{loading && <LoaderCircle className="size-4 animate-spin text-primary" aria-label="찾는 중" />}</h2>
      <p className="mt-0.5 mb-3 text-[13px] text-fg-2">한 번 누르면 숫자까지 채워지고, 다음부터 이 목록에 카드로 남아요. 이름이 같은 회사가 있으면 상장한 회사를 먼저 보여 드려요.</p>
      {failed ? <p role="status" className="text-[14px] text-fg-2">지금은 DART에서 찾지 못했어요. <button type="button" onClick={retry} className="font-medium text-primary hover:underline">다시 찾기</button></p>
        : !companies ? <p role="status" className="text-[14px] text-fg-2">DART에서 찾고 있어요. 처음 찾을 때는 10초쯤 걸려요.</p>
        : !list.length ? !loading && <p role="status" className="text-[14px] text-fg-2">{shown.length ? "이 이름으로 찾은 다른 회사는 없어요." : "이 이름으로 찾은 회사가 없어요. 앱이나 서비스 이름이라면 그것을 만든 회사 이름으로 찾아보세요."}</p>
        : <CompanyCards items={list} view={view} />}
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
  const [view, setView] = React.useState<View>("card");
  const all = React.useMemo(() => companyCards(d), [d]);
  const inds = [...new Set(all.map((c) => c.industry).filter(Boolean))];
  const picked = ind && inds.includes(ind) ? ind : null;
  const list = all.filter((c) => matchCompany(c, q) && (!picked || c.industry === picked));
  return (
    <div>
      <PageHeader title="기업 검색" desc="5개년 재무, 사업부, 공시, 채용 의도를 한 화면에서 분석해요. 아래에 없는 회사도 이름으로 찾으면 DART에서 바로 불러와요." eyebrow={<SourceBadge label={`금융감독원 DART 재무·공시 · ${fmtDate(DART_INDEX[0].fetchedAt)} 기준`} />} actions={<Segmented value={view} onChange={setView} options={[{ value: "card", label: "카드" }, { value: "table", label: "표" }]} />} />
      <div className="relative mb-3"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="회사 이름으로 찾기 (예: CJ올리브영, 직방)" className="pl-10" aria-label="기업 검색" /></div>
      <div className="mb-5 flex flex-wrap gap-1.5"><Chip active={!picked} onClick={() => setInd(null)}>전체</Chip>{inds.map((i) => <Chip key={i} active={picked === i} onClick={() => setInd(i)}>{i}</Chip>)}</div>
      <CompanyCards items={list} view={view} />
      <FromDart q={q} all={all} shown={list.map((c) => c.id)} view={view} />
    </div>
  );
}
