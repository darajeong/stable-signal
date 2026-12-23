"use client";
import { fixJosa } from "@/lib/josa";
import Link from "next/link";
import { ArrowRight, TrendingUp } from "lucide-react";
import { useUserData } from "@/stores/data";
import { Badge, Card, CardHeader, Progress, SimBadge } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";
import { ApprovalStatusBadge } from "@/components/agents/approval-actions";
import { approvalForDisplay } from "@/features/agent/inbox";
import { approvalReviewHref } from "@/features/agent/review";
import { useApprovalClock } from "@/components/inbox/use-approval-clock";
import { DecisionBadge } from "@/components/agents/run-view";
import { fromNow } from "@/lib/utils";

/** 홈에서 최신 경험 제안과 상태를 확인한다. */
export function MarketCard() {
  const { d } = useUserData();
  const now = useApprovalClock(d.approvals);
  const latest = d.approvals.find(a => a.signal?.type === "market");
  const request = latest && approvalForDisplay(latest, d.knownVersions, now);
  const signal = request?.signal?.type === "market" ? request.signal : undefined;
  const pending = request?.status === "대기" || request?.status === "나중에";
  const lastRun = d.runs.find(run => run.title.startsWith("숨은 강점"));

  return (
    <Card className="overflow-hidden">
      <CardHeader icon={<TrendingUp className="size-[18px] text-primary" />} title="요즘 뜨는 경험"
        desc="관심 직무의 최근 예제 공고 최대 5건과 내 경력기술서를 비교한 결과예요." action={<SimBadge />} />
      <div className="px-5 pb-5">
        {request && signal ? (
          <div className="rounded-xl border border-border p-4">
            <div className="flex flex-wrap items-center gap-2"><ApprovalStatusBadge a={request} /><Badge tone="primary" size="sm">{signal.label}</Badge>
              <span className="text-sm text-fg-2">예제 공고 {signal.window}건 중 <b>{signal.hits}건</b>이 필수로 요구</span>
            </div>
            <Progress value={(signal.hits / Math.max(1, signal.window)) * 100} className="mt-2.5" />
            <p className="mt-3 text-sm text-fg-2">
              {request.status === "승인" ? fixJosa(`‘${signal.projectName}’을(를) ${signal.resumeTitle} 첫 프로젝트로 반영했어요.`)
                : pending ? fixJosa(`‘${signal.projectName}’을(를) ${signal.resumeTitle} 앞부분으로 옮기는 제안이에요.`)
                : "이 제안의 검토가 종료됐어요."}
            </p>
            <Link href={request.status === "승인" ? `/studio/resume?doc=${encodeURIComponent(signal.resumeId)}&mode=edit` : approvalReviewHref(request.id) + "&from=market"}
              className="mt-2 inline-flex items-center gap-1 text-sm text-primary hover:underline">
              {request.status === "승인" ? "경력기술서 열기" : pending ? "제안 검토하기" : "이전 제안 보기"}<ArrowRight className="size-3.5" />
            </Link>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-xl bg-surface-2/60 p-4">
            <Sig size={40} mood="calm" className="shrink-0" />
            <div className="min-w-0 text-sm text-fg-2">
              {lastRun ? (
                <>
                  <div className="mb-1 flex flex-wrap items-center gap-2"><DecisionBadge d={lastRun.decision} code={lastRun.reasonCode} /><span className="text-xs text-muted">{fromNow(lastRun.createdAt)}</span></div>
                  <p>{lastRun.reason}</p>
                </>
              ) : <p>아직 분석 결과가 없어요. 예제 비교 결과가 생기면 여기에 표시돼요.</p>}
              <Link href="/demo#backend-execution" className="mt-2 inline-block text-sm text-primary hover:underline">데모에서 예제 비교 보기</Link>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
