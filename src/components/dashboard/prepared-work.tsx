"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, Sparkles } from "lucide-react";
import type { AgentRun, ApprovalRequest } from "@/types";
import { useUserData } from "@/stores/data";
import { approvalReviewHref, holdReviewHref } from "@/features/agent/review";
import { approvalForDisplay } from "@/features/agent/inbox";
import { useApprovalClock } from "@/components/inbox/use-approval-clock";
import { SAMSUNG_GBS } from "@/features/samsung-gbs";
import { ApprovalStatusBadge } from "@/components/agents/approval-actions";
import { ApprovalMark, SignalTypeBadge } from "@/components/agents/signal-detail";
import { Sig } from "@/components/brand/sig";
import { Badge, Card, CardHeader, Chip, Empty, MockBadge } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";

const filters = ["전체", "검토 대기", "추가 확인", "나중에 확인"] as const;
const previewCount = 3;

const priority = (jobId?: string) => jobId === "lg-tvod" ? 0 : jobId === SAMSUNG_GBS ? 1 : 2;

type Work = { type: "approval"; value: ApprovalRequest } | { type: "hold"; value: AgentRun };

export function PreparedWork({ awaitingReview, holds }: { awaitingReview: ApprovalRequest[]; holds: AgentRun[] }) {
  const { d } = useUserData();
  const [filter, setFilter] = useState<(typeof filters)[number]>("전체");
  const [expanded, setExpanded] = useState(false);
  const now = useApprovalClock(d.approvals);
  const later = d.approvals.filter(approval => approvalForDisplay(approval, d.knownVersions, now).status === "나중에");
  const approvalItems = (approvals: ApprovalRequest[]): Work[] => approvals.map(value => ({ type: "approval", value }));
  const holdItems: Work[] = holds.map(value => ({ type: "hold", value }));
  const reviewItems = approvalItems(awaitingReview);
  const laterItems = approvalItems(later);
  const byFilter = {
    전체: [...reviewItems, ...holdItems, ...laterItems],
    "검토 대기": reviewItems,
    "추가 확인": holdItems,
    "나중에 확인": laterItems,
  };
  const items = byFilter[filter].sort((a, b) => priority(a.value.jobId) - priority(b.value.jobId));
  const samsung = [...awaitingReview, ...later, ...d.approvals].find(a => a.jobId === SAMSUNG_GBS && a.kind === "지원 전략서");
  const samsungRun = d.runs.find(r => r.jobId === SAMSUNG_GBS);
  let samsungHref = `/jobs/${SAMSUNG_GBS}`;
  if (samsung) samsungHref = approvalReviewHref(samsung.id, true);
  else if (samsungRun?.decision === "HOLD") samsungHref = holdReviewHref(samsungRun.id);
  else if (samsungRun) samsungHref = `/inbox?tab=activity&run=${encodeURIComponent(samsungRun.id)}`;

  return (
    <section id="prepared-work" aria-label="시그가 준비한 작업" className="scroll-mt-24">
      <Card className="overflow-hidden">
        <CardHeader icon={<Sparkles className="size-[18px] text-primary" />} title="시그가 준비한 작업" desc="공고에서 달라진 점과 검토할 결과물을 확인하세요." action={<MockBadge label="시뮬레이션" />} />
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 pb-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="작업 상태">
            {filters.map(label => (
              <Chip key={label} active={filter === label} onClick={() => { setFilter(label); setExpanded(false); }}>
                {label} <span className="num text-muted">{byFilter[label].length}</span>
              </Chip>
            ))}
          </div>
          <Link href={samsungHref} className={buttonVariants({ size: "sm", variant: "secondary" })}>
            {samsung ? "삼성전자 전략서 보기" : samsungRun ? "삼성전자 처리 기록 보기" : "삼성전자 공고 보기"}<ArrowRight aria-hidden />
          </Link>
        </div>
        {items.length === 0 ? (
          <Empty icon={<Sig size={52} mood="calm" />} title={filter === "전체" ? "지금 확인할 작업이 없어요." : `${filter} 항목이 없어요.`}
            desc={filter === "전체" ? "새로 검토하거나 확인할 내용이 생기면 여기에 표시돼요." : "다른 상태를 선택해 작업을 확인할 수 있어요."} />
        ) : (
          <ul className="divide-y divide-border">
            {(expanded ? items : items.slice(0, previewCount)).map(item => (
              <li key={item.value.id} className="px-5 py-4">
                {item.type === "approval" ? <ApprovalPreview approval={item.value} /> : <HoldPreview run={item.value} />}
              </li>
            ))}
          </ul>
        )}
        {items.length > previewCount && (
          <div className="border-t border-border px-5 py-3 text-center">
            <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}
              className={buttonVariants({ size: "sm", variant: "ghost" })}>
              {!expanded && <ArrowDown aria-hidden />}{expanded ? "접기" : `${items.length - previewCount}건 더 보기`}
            </button>
          </div>
        )}
      </Card>
    </section>
  );
}

function ApprovalPreview({ approval }: { approval: ApprovalRequest }) {
  const diff = approval.diff?.[0];
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
      <div className="min-w-0">
        <div className="flex items-start gap-3">
          <ApprovalMark a={approval} size={36} />
          <div className="min-w-0">
            <h3 className="break-keep text-[15px] font-semibold">{approval.title}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
              <span>{approval.kind}</span><ApprovalStatusBadge a={approval} /><SignalTypeBadge a={approval} />
            </div>
          </div>
        </div>
        <p className="mt-3 text-[13px] text-fg-2">{approval.change}</p>
        {diff && (
          <div className="mt-3 rounded-lg bg-surface-2 p-3">
            <div className="mb-2 text-[12px] font-medium text-fg-2">{diff.field}</div>
            <dl className="grid gap-2 text-[13px] sm:grid-cols-2">
              <div><dt className="text-[11px] text-muted">변경 전</dt><dd className="break-words text-fg-2">{diff.before}</dd></div>
              <div><dt className="text-[11px] text-primary">변경 후</dt><dd className="break-words font-medium">{diff.after}</dd></div>
            </dl>
          </div>
        )}
      </div>
      <Link href={approvalReviewHref(approval.id, true)} aria-label={`${approval.title} ${approval.kind} 검토하기`}
        className={buttonVariants({ size: "sm", variant: "secondary" })}>검토하기<ArrowRight aria-hidden /></Link>
    </div>
  );
}

function HoldPreview({ run }: { run: AgentRun }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><h3 className="text-[15px] font-semibold">{run.title}</h3><Badge tone="warning" size="sm">추가 확인</Badge></div>
        <p className="mt-1 text-[13px] text-fg-2">{run.reason}</p>
      </div>
      <Link href={holdReviewHref(run.id)} className={buttonVariants({ size: "sm", variant: "secondary" })}>확인 항목 보기<ArrowRight aria-hidden /></Link>
    </div>
  );
}
