"use client";
import * as React from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { GitCompare, Send } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { DECISION_COPY } from "@/features/agent/engine";
import { ApprovalStatusBadge } from "@/components/agents/approval-actions";
import { DecisionBadge } from "@/components/agents/run-view";
import type { Decision } from "@/types";
import { toast } from "sonner";
import { services } from "@/services";
import { COMPANIES } from "@/mocks/companies";
import { DISCLOSURES } from "@/mocks/disclosures";
import { DisclosureBackendCard } from "@/components/agents/disclosure-backend-card";
import type { DisclosureType } from "@/types";
import { CompanyHeader } from "@/components/companies/company-header";
import { CompanyNextStepFor } from "@/components/journey/journey";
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
  const [selection, setSelection] = React.useState<{ entry: string | null; id: string }>();
  const entry = sp.get("id");
  const sel = selection?.entry === entry ? selection?.id : entry;
  const [showBackend, setShowBackend] = React.useState(false);
  const [compare, setCompare] = React.useState(false);
  const { d } = useUserData();
  const sendDisclosure = useData((st) => st.sendDisclosure);
  const [sent, setSent] = React.useState<Record<string, { decision: Decision; reason: string; runId: string }>>({});
  if (!c) return <Empty icon={<Sig mood="concerned" size={56} />} title="기업을 찾을 수 없어요." />;
  const list = (data ?? []).filter((d) => !type || d.type === type);
  const cur = list.find((d) => d.id === sel) ?? list[0];
  const prev = cur?.prevId ? DISCLOSURES.find((d) => d.id === cur.prevId) : undefined;
  return (
    <div>
      <CompanyHeader c={c} />
      <Callout tone="info" className="mb-4" title="자료 출처 · Stable Signal 공시 예시">목록의 날짜와 본문은 시연용이에요. 실제 OpenDART 접수번호와 원문 링크는 제공하지 않아요.</Callout>
      <div className="mb-4 flex flex-wrap gap-1.5"><Chip active={!type} onClick={() => setType(null)}>전체</Chip>{TYPES.map((t) => <Chip key={t} active={type === t} onClick={() => setType(t)}>{t}</Chip>)}</div>
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <Card className="h-fit overflow-hidden">
          {isLoading ? <div className="space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : list.length === 0 ? <Empty title="해당 유형의 공시가 없어요." /> : (
            <ul className="divide-y divide-border">{list.map((x) => (
              <li key={x.id}><button onClick={() => { setSelection({ entry, id: x.id }); setCompare(false); }} className={cn("w-full px-4 py-3 text-left transition hover:bg-surface-2/60", cur?.id === x.id && "bg-primary-surface/50")}><div className="flex items-center gap-2"><Badge size="sm" tone={x.type === "정정공시" ? "warning" : "neutral"}>{x.type}</Badge><span className="num text-[12px] text-muted">{fmtDate(x.date)}</span></div><div className="mt-1 text-[14px] font-medium">{x.title}</div></button></li>
            ))}</ul>
          )}
        </Card>
        {cur && (
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><div className="flex items-center gap-2"><Badge size="sm">{cur.type}</Badge><MockBadge label="가상 공시 예시" /></div><h2 className="mt-2 text-[20px] font-semibold tracking-tight">{cur.title}</h2><div className="mt-1 text-[13px] text-muted">예시 공시일 {fmtDate(cur.date)} · 예시 문서 위치 {cur.location}</div></div>
              <div className="flex flex-wrap gap-2">
                {prev && <Button variant={compare ? "soft" : "secondary"} size="sm" onClick={() => setCompare(!compare)}><GitCompare />이전 공시와 비교</Button>}
                <Button size="sm" onClick={() => { const r = sendDisclosure(cur.id); setSent((x) => ({ ...x, [cur.id]: { decision: r.decision, reason: r.run.reason, runId: r.run.id } })); (r.decision === "ACTION" ? toast.success : r.decision === "HOLD" ? toast.warning : toast)(DECISION_COPY[r.decision], { description: r.run.reason }); }}><Send />예시 공시 이벤트 재생</Button>
              </div>
            </div>
            {(() => {
              const ap = d.approvals.find((a) => a.signal?.type === "disclosure" && a.signal.disclosureId === cur.id);
              const r = sent[cur.id];
              if (!ap && !r) return <p className="mt-3 text-[12px] text-muted">새 공시가 올라온 상황을 재생해요. 지원 중인 직무와 관련 있을 때만 면접 포인트를 만들고, 승인하면 지원 건에 저장돼요. <span className="whitespace-nowrap">(시뮬레이션)</span></p>;
              return (
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-[12px] border border-border bg-surface-2/60 px-4 py-3 text-[13px]">
                  {r && <DecisionBadge d={r.decision} />}
                  {ap && <ApprovalStatusBadge a={ap} />}
                  <span className="min-w-0 flex-1 text-fg-2">{r?.reason ?? ap?.output}</span>
                  {ap && <Link href={ap.status === "승인" && ap.applicationId ? `/applications/${ap.applicationId}?tab=company` : `/inbox?tab=approvals&focus=${ap.id}`} className="text-primary">{ap.status === "승인" ? "지원 건에서 보기" : "승인 요청 보기"}</Link>}
                  {!ap && r && <Link href={`/inbox?tab=activity&run=${r.runId}`} className="text-primary">처리 기록</Link>}
                </div>
              );
            })()}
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
            <div className="mt-6"><div className="mb-2 text-[12px] font-semibold text-muted">예시 공시 본문</div><pre className="max-h-[320px] overflow-auto rounded-[12px] border border-border bg-surface-2 p-4 font-sans text-[13px] leading-relaxed whitespace-pre-wrap scroll-thin">{cur.body}</pre></div>
          </Card>
        )}
      </div>
      <details className="mt-5" onToggle={(event) => { if (event.currentTarget.open) setShowBackend(true); }}>
        <summary className="cursor-pointer text-sm text-muted">백엔드 검증용 무신사 공시 데모</summary>
        {showBackend && <DisclosureBackendCard className="mt-3" />}
      </details>
      <CompanyNextStepFor companyId={c.id} />
    </div>
  );
}
