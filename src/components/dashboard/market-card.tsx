"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, RefreshCw, TrendingUp } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, CardHeader, Progress, SimBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { ApprovalActions } from "@/components/agents/approval-actions";
import { SignalDialog } from "@/components/agents/signal-detail";
import { DecisionBadge } from "@/components/agents/run-view";
import { DECISION_COPY } from "@/features/agent/engine";
import { fromNow } from "@/lib/utils";
import { toast } from "sonner";

/** 홈 · 사건 3 '요즘 뜨는 내 경험(숨은 강점)' 카드 */
export function MarketCard() {
  const { d, user } = useUserData();
  const checkMarket = useData((s) => s.checkMarket);
  const [open, setOpen] = React.useState(false);
  const pending = d.approvals.find((a) => a.signal?.type === "market" && (a.status === "대기" || a.status === "나중에"));
  const lastRun = d.runs.find((r) => r.title.startsWith("숨은 강점"));
  const s = pending?.signal?.type === "market" ? pending.signal : undefined;
  // 가장 최근 실행이 승인까지 끝났으면 반영 완료 상태로 보여준다
  const doneAp = lastRun?.approvalId ? d.approvals.find((a) => a.id === lastRun.approvalId && a.status === "승인") : undefined;
  const done = doneAp?.signal?.type === "market" ? doneAp.signal : undefined;

  const run = () => {
    const r = checkMarket();
    (r.decision === "ACTION" ? toast.success : r.decision === "HOLD" ? toast.warning : toast)(DECISION_COPY[r.decision], { description: r.run.reason });
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader icon={<TrendingUp className="size-[18px] text-primary" />} title="요즘 뜨는 내 경험" desc="최근 관심 직무 공고가 자주 찾는 경험이 경력기술서 앞쪽에 잘 드러나는지 확인해요." action={<SimBadge />} />
      <div className="px-5 pb-5">
        {s && pending ? (
          <div className="rounded-[12px] border border-primary/40 bg-primary-surface/40 p-4">
            <div className="flex flex-wrap items-center gap-2"><Badge tone="primary" size="sm">{s.label}</Badge><span className="text-[13px] text-fg-2">최근 공고 {s.window}건 중 <b className="num text-fg">{s.hits}건</b>이 필수로 요구</span></div>
            <Progress value={(s.hits / Math.max(1, s.window)) * 100} className="mt-2.5" />
            <p className="mt-3 text-[14px]"><b className="font-semibold">{s.projectName}</b>이(가) {s.resumeTitle}에서 {s.fromIndex < 0 ? "빠져 있어요" : `${s.fromIndex + 1}번째에 있어요`}. 첫 번째 프로젝트로 올려 보세요.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button size="xs" variant="secondary" onClick={() => setOpen(true)}>수정안 자세히<ArrowRight /></Button>
              <div className="ml-auto"><ApprovalActions a={pending} compact /></div>
            </div>
            <SignalDialog a={pending} open={open} onOpenChange={setOpen} />
          </div>
        ) : (
          <div className="flex items-start gap-4 rounded-[12px] bg-surface-2/60 p-4">
            <Sig size={44} mood={done ? "happy" : lastRun?.decision === "HOLD" ? "concerned" : "calm"} className="shrink-0" />
            <div className="min-w-0 flex-1">
              {done ? (
                <>
                  <div className="flex flex-wrap items-center gap-2"><Badge tone="success" size="sm">반영 완료</Badge><span className="text-[12px] text-muted">{doneAp?.decidedAt ? fromNow(doneAp.decidedAt) : ""}</span></div>
                  <p className="mt-1.5 text-[13px] text-fg-2"><b className="font-medium text-fg">{done.projectName}</b>을(를) {done.resumeTitle} 첫 번째 프로젝트로 올렸어요. ({done.label} {done.hits}/{done.window}건)</p>
                  <Link href={`/studio/resume?doc=${done.resumeId}&mode=edit`} className="mt-1 inline-flex items-center gap-1 text-[12px] text-primary">경력기술서 열기<ArrowRight className="size-3" /></Link>
                </>
              ) : lastRun ? (
                <>
                  <div className="flex flex-wrap items-center gap-2"><DecisionBadge d={lastRun.decision} code={lastRun.reasonCode} /><span className="text-[12px] text-muted">{fromNow(lastRun.createdAt)}</span></div>
                  <p className="mt-1.5 text-[13px] text-fg-2">{lastRun.reason}</p>
                  {lastRun.steps[0] && <p className="mt-1 text-[12px] text-muted">{lastRun.steps[0].doneLabel}</p>}
                </>
              ) : (
                <p className="text-[13px] text-fg-2">{user.name.slice(1)}님이 관심 있는 직무의 최근 공고 5건을 모아, 자주 나오는 요건과 경력기술서 순서를 비교해 드릴게요.</p>
              )}
              <Button size="xs" className="mt-3" onClick={run}><RefreshCw />{lastRun ? "다시 확인하기" : "지금 확인하기"}</Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
