"use client";
import * as React from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { GitCompare } from "lucide-react";
import { services } from "@/services";
import { COMPANIES } from "@/mocks/companies";
import { DISCLOSURES } from "@/mocks/disclosures";
import type { DisclosureType } from "@/types";
import { CompanyHeader } from "@/components/companies/company-header";
import { Badge, Callout, Card, Chip, Empty, MockBadge, Skeleton } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { cn, fmtDate } from "@/lib/utils";

const TYPES: DisclosureType[] = ["사업보고서", "분기보고서", "반기보고서", "정정공시", "주요경영사항", "신규사업·투자"];

export default function DisclosuresPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
function Inner() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const c = COMPANIES.find((x) => x.id === id);
  const { data, isLoading } = useQuery({ queryKey: ["dis", id], queryFn: () => services.dart.listDisclosures(id), enabled: !!c });
  const [type, setType] = React.useState<DisclosureType | null>(null);
  const [sel, setSel] = React.useState<string | null>(sp.get("id"));
  const [compare, setCompare] = React.useState(false);
  if (!c) return <Empty icon={<Sig mood="concerned" size={56} />} title="기업을 찾을 수 없어요." />;
  const list = (data ?? []).filter((d) => !type || d.type === type);
  const cur = (data ?? []).find((d) => d.id === sel) ?? list[0];
  const prev = cur?.prevId ? DISCLOSURES.find((d) => d.id === cur.prevId) : undefined;
  return (
    <div>
      <CompanyHeader c={c} />
      <Callout tone="info" className="mb-4" title="OpenDART 연동 준비 완료(인터페이스 분리)">현재는 DartService의 Mock 구현이 공시 예시를 제공해요. 실제 접수번호·원문 링크는 생성하지 않아요.</Callout>
      <div className="mb-4 flex flex-wrap gap-1.5"><Chip active={!type} onClick={() => setType(null)}>전체</Chip>{TYPES.map((t) => <Chip key={t} active={type === t} onClick={() => setType(t)}>{t}</Chip>)}</div>
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <Card className="h-fit overflow-hidden">
          {isLoading ? <div className="space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : list.length === 0 ? <Empty title="해당 유형의 공시가 없어요." /> : (
            <ul className="divide-y divide-border">{list.map((x) => (
              <li key={x.id}><button onClick={() => { setSel(x.id); setCompare(false); }} className={cn("w-full px-4 py-3 text-left transition hover:bg-surface-2/60", cur?.id === x.id && "bg-primary-surface/50")}><div className="flex items-center gap-2"><Badge size="sm" tone={x.type === "정정공시" ? "warning" : "neutral"}>{x.type}</Badge><span className="num text-[12px] text-muted">{fmtDate(x.date)}</span></div><div className="mt-1 text-[14px] font-medium">{x.title}</div></button></li>
            ))}</ul>
          )}
        </Card>
        {cur && (
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><div className="flex items-center gap-2"><Badge size="sm">{cur.type}</Badge><MockBadge label="가상 공시 예시" /></div><h2 className="mt-2 text-[20px] font-semibold tracking-tight">{cur.title}</h2><div className="mt-1 text-[13px] text-muted">공시일 {fmtDate(cur.date)} · 원문 위치: {cur.location}</div></div>
              {prev && <Button variant={compare ? "soft" : "secondary"} size="sm" onClick={() => setCompare(!compare)}><GitCompare />이전 공시와 비교</Button>}
            </div>
            {compare && prev ? (
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {[prev, cur].map((x, i) => <div key={x.id} className={cn("rounded-[12px] border p-4", i === 1 ? "border-primary/40" : "border-border")}><div className="text-[12px] font-semibold text-muted">{i === 0 ? "이전" : "현재"} · {x.title}</div><ul className="mt-2 space-y-1.5 text-[13px]">{x.changes.map((ch) => <li key={ch}>• {ch}</li>)}</ul><p className="mt-3 text-[13px] text-fg-2">{x.summary}</p></div>)}
              </div>
            ) : (
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div className="rounded-[12px] bg-surface-2 p-4 md:col-span-2"><div className="text-[12px] font-semibold text-muted">핵심 요약</div><p className="mt-1 text-[14px] leading-relaxed">{cur.summary}</p></div>
                <div><div className="text-[12px] font-semibold text-muted">주요 변경사항</div><ul className="mt-1.5 space-y-1 text-[14px]">{cur.changes.map((ch) => <li key={ch}>• {ch}</li>)}</ul></div>
                <div><div className="text-[12px] font-semibold text-muted">관련 사업부</div><div className="mt-1.5 text-[14px]">{cur.segment}</div><div className="mt-3 text-[12px] font-semibold text-muted">지원 직무와의 연관성</div><div className="mt-1.5 text-[14px]">{cur.jobRelevance}</div></div>
                <div className="md:col-span-2"><div className="text-[12px] font-semibold text-muted">면접에서 활용할 포인트</div><ul className="mt-1.5 space-y-1 text-[14px]">{cur.interviewPoints.map((pt) => <li key={pt} className="flex gap-2"><span className="text-primary">✦</span>{pt}</li>)}</ul></div>
              </div>
            )}
            <div className="mt-6"><div className="mb-2 text-[12px] font-semibold text-muted">원문 미리보기</div><pre className="max-h-[320px] overflow-auto rounded-[12px] border border-border bg-surface-2 p-4 font-sans text-[13px] leading-relaxed whitespace-pre-wrap scroll-thin">{cur.body}</pre></div>
          </Card>
        )}
      </div>
    </div>
  );
}
