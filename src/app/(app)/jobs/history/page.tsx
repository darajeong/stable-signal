"use client";
/** 직무 탐색 > 분석 기록: 저장한 분석과 최근 분석. 카드를 누르면 바로 직무 체험이 열린다. */
import * as React from "react";
import Link from "next/link";
import { Bookmark, History, Search, Sparkles } from "lucide-react";
import { Badge, Card, Empty, Input, PageHeader, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { RecordCard, useAllRecords, useRecordSave } from "@/components/jobs/job-records";

export default function JobHistoryPage() {
  const all = useAllRecords();
  const { isSaved } = useRecordSave();
  const saved = all.filter((r) => isSaved(r));
  const recent = [...all].filter((r) => r.at).sort((a, b) => b.at.localeCompare(a.at));
  const [view, setView] = React.useState<"saved" | "recent">(saved.length ? "saved" : "recent");
  const [q, setQ] = React.useState("");
  const [kind, setKind] = React.useState<"all" | "catalog" | "custom">("all");
  const base = view === "saved" ? saved : recent;
  const list = base.filter((r) => (kind === "all" || r.kind === kind) && (!q || `${r.companyName} ${r.title}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <PageHeader
        title="분석 기록"
        desc="공고 검색에서 연 공고와 JD를 직접 입력해 분석한 공고가 여기에 쌓여요. 누르면 바로 직무 체험이 열리고, 적합도 분석으로도 이어져요."
        eyebrow={<><Badge tone="primary">저장 {saved.length}</Badge><Badge tone="outline">최근 {recent.length}</Badge></>}
        actions={<><Link href="/jobs"><Button variant="secondary" size="sm"><Search />공고 검색</Button></Link><Link href="/jobs/analyze"><Button size="sm"><Sparkles />공고 분석</Button></Link></>}
      />
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-center">
        <Segmented value={view} onChange={setView} options={[{ value: "saved", label: <><Bookmark />저장한 분석 {saved.length}</> }, { value: "recent", label: <><History />최근 분석 {recent.length}</> }]} />
        <Segmented value={kind} onChange={setKind} options={[{ value: "all", label: "전체" }, { value: "catalog", label: "공고 검색" }, { value: "custom", label: "JD 직접 입력" }]} />
        <div className="relative md:ml-auto md:w-[280px]"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="기업명, 직무명" className="pl-10" aria-label="분석 기록 검색" /></div>
      </div>
      {list.length === 0 ? (
        <Card>
          <Empty
            icon={<Sig size={60} mood="thinking" />}
            title={base.length ? "조건에 맞는 기록이 없어요." : view === "saved" ? "저장한 분석이 없어요." : "아직 분석한 공고가 없어요."}
            desc={base.length ? "검색어나 종류를 바꿔 보세요." : view === "saved" ? "공고 분석 결과나 공고 상세에서 '저장하기'를 누르면 여기에 모여요." : "공고를 검색하거나 JD를 붙여넣어 분석하면 자동으로 기록돼요."}
            action={!base.length ? <div className="flex gap-2"><Link href="/jobs"><Button size="sm" variant="secondary">공고 검색</Button></Link><Link href="/jobs/analyze"><Button size="sm">공고 분석</Button></Link></div> : undefined}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((r) => <RecordCard key={r.id} r={r} />)}</div>
      )}
      <p className="mt-6 text-[12px] text-muted">저장하지 않은 기록은 최근 30개까지 남아요. 기록은 이 브라우저에만 저장돼요.</p>
    </div>
  );
}
