"use client";
import { approvalForDisplay, outboxHref, simulationOutbox } from "@/features/agent/inbox";
import { useApprovalClock } from "./use-approval-clock";
import Link from "next/link";
import { approvalReviewHref } from "@/features/agent/review";
import { WorkReview } from "./work-review";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useUserData } from "@/stores/data";
import type { ApprovalStatus } from "@/types";
import { Card, Chip, Empty, SectionTitle, SimBadge } from "@/components/ui/primitives";
import { ApprovalActions, ApprovalStatusBadge, DiffTable } from "@/components/agents/approval-actions";
import { ApprovalMark, SignalSummary, SignalTypeBadge } from "@/components/agents/signal-detail";
import { Sig } from "@/components/brand/sig";
import { cn, fmtDateTime, fromNow } from "@/lib/utils";

export function ApprovalsPanel() {
  const sp = useSearchParams();
  const focus = sp.get("focus");
  const { d } = useUserData();
  const now = useApprovalClock(d.approvals);
  const approvals = d.approvals.map(a => approvalForDisplay(a, d.knownVersions, now));
  const sentIds = new Set(simulationOutbox(d.outbox).map(row => row.approvalId));
  const focused = approvals.find((a) => a.id === focus);
  const [f, setF] = React.useState<"전체" | ApprovalStatus>(focused && focused.status !== "대기" ? "전체" : "대기");
  React.useEffect(() => { if (focus) document.getElementById(`apr-${focus}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [focus]);
  if (focused && sp.get("review") === "1") return <WorkReview key={focused.id} approval={focused} fromHome={sp.get("from") === "home"} fromMarket={sp.get("from") === "market"} showTrace={sp.get("process") === "1"} />;
  const list = approvals.filter((a) => f === "전체" || a.status === f);
  const counts = (s: ApprovalStatus) => approvals.filter((a) => a.status === s).length;
  return (
    <div>
      <SectionTitle desc="예시 공고로 준비한 결과물이에요. 승인하기 전에는 아무 데도 보내지 않고, 승인할 때 공고가 또 바뀌지 않았는지 다시 확인해요.">
        <span className="inline-flex items-center gap-2">예시 승인 요청<SimBadge label="예시" /></span>
      </SectionTitle>
      <div className="mb-4 flex flex-wrap gap-1.5">{(["대기", "나중에", "승인", "거절", "무효화", "만료", "전체"] as const).map((s) => <Chip key={s} active={f === s} onClick={() => setF(s)}>{s === "무효화" ? "최신 변경으로 무효화" : s}{s !== "전체" && <span className="num text-[11px] opacity-70">{counts(s)}</span>}</Chip>)}</div>
      {list.length === 0 ? <Card><Empty icon={<Sig size={64} mood="calm" />} title="해당 상태의 승인 요청이 없어요." desc="새 공고 변화가 감지되면 여기로 모아 드릴게요." /></Card> : (
        <div className="space-y-3">
          {list.map((a) => { return (
            <Card key={a.id} id={`apr-${a.id}`} className={cn("p-5", focus === a.id && "border-primary ring-2 ring-[var(--ring)]", (a.status === "무효화" || a.status === "만료" || a.status === "거절") && "opacity-75")}>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                <ApprovalMark a={a} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-[15px] font-semibold">{a.title}</span><ApprovalStatusBadge a={a} /><SignalTypeBadge a={a} />{(!a.signal || a.signal.type === "retry") && <span className="text-[12px] text-muted">공고 v{a.jobVersion}</span>}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-[14px]"><Sparkles className="size-4 text-primary" /><b className="font-medium">{a.kind}</b><span className="text-fg-2">· {a.output}</span></div>
                  <p className="mt-1 text-[13px] text-fg-2">{a.change}</p>
                  {a.signal ? <SignalSummary a={a} /> : a.diff && <div className="mt-3 max-w-2xl rounded-[12px] border border-border p-3"><DiffTable a={a} /></div>}
                  <div className="mt-3 text-[12px] text-muted">생성 {fromNow(a.createdAt)} · 기한 {fmtDateTime(a.expiresAt)}{a.deferredAt && ` · 나중에 확인 ${fmtDateTime(a.deferredAt)}`}{a.decidedAt && ` · ${a.status} ${fmtDateTime(a.decidedAt)}`}{a.status === "만료" && !a.decidedAt && ` · 만료 ${fmtDateTime(a.expiresAt)}`}{a.invalidatedBy && " · 새 버전 요청으로 대체됨"}{a.outbox && ` · 승인 시 ${a.outbox.channel} → ${a.outbox.to}`}</div>
                </div>
                <div className="space-y-2">
                  {sentIds.has(a.id) && <Link href={outboxHref(a.id)} className="block text-sm font-medium text-success hover:underline">이 요청의 보낸 기록 보기</Link>}
                  <Link href={approvalReviewHref(a.id)} className="inline-block text-sm font-medium text-primary hover:underline">검토 패널 열기</Link>
                  {a.signal && <ApprovalActions a={a} />}
                </div>
              </div>
            </Card>
          ); })}
        </div>
      )}
    </div>
  );
}
