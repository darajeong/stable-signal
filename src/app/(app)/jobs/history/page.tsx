"use client";
/** 직무 탐색 > 관심 공고: 공고 검색·공고 직접 분석에서 저장한 공고만 모아 본다. 카드를 누르면 입사 후 미리보기부터 열린다. */
import * as React from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Card, Empty, Input, PageHeader, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { RecordCard, recordVia, useAllRecords, useRecordSave } from "@/components/jobs/job-records";
import { SavedReport } from "@/components/jobs/saved-report";

export default function SavedJobsPage() {
  const all = useAllRecords();
  const { isSaved } = useRecordSave();
  const saved = all.filter((r) => isSaved(r));
  const [q, setQ] = React.useState("");
  const [kind, setKind] = React.useState<"all" | "search" | "direct">("all");
  const list = saved.filter((r) => (kind === "all" || recordVia(r) === kind) && (!q || `${r.companyName} ${r.title}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <PageHeader title="관심 공고" desc="공고 검색이나 공고 직접 분석에서 저장한 공고예요. 누르면 입사 후 미리보기부터 열리고, 나와의 적합도도 바로 볼 수 있어요." />
      {saved.length > 0 && <SavedReport records={saved} />}
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-center">
        <Segmented value={kind} onChange={setKind} options={[{ value: "all", label: "전체" }, { value: "search", label: "검색한 공고" }, { value: "direct", label: "직접 분석한 공고" }]} />
        <div className="relative md:ml-auto md:w-[280px]"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="기업명, 직무명" className="pl-10" aria-label="관심 공고 검색" /></div>
      </div>
      {list.length === 0 ? (
        <Card>
          <Empty
            icon={<Sig size={60} mood="thinking" />}
            title={saved.length ? "조건에 맞는 공고가 없어요." : "아직 저장한 공고가 없어요."}
            desc={saved.length ? "검색어나 종류를 바꿔 보세요." : "공고 카드나 분석 결과에서 책갈피(저장)를 누르면 여기에 모여요."}
            action={!saved.length ? <div className="flex gap-2"><Link href="/jobs"><Button size="sm" variant="secondary">공고 검색</Button></Link><Link href="/jobs/analyze"><Button size="sm">공고 직접 분석</Button></Link></div> : undefined}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((r) => <RecordCard key={r.id} r={r} />)}</div>
      )}
      <p className="mt-6 text-[12px] text-muted">저장한 공고는 이 브라우저에 남아요.</p>
    </div>
  );
}
