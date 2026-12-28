"use client";
/**
 * 시그 레이더 › 받은 알림. 받은 알림과 승인 대기를 탭 없이 위에서부터 모두 보여 준다(12/28 다라).
 * 같은 주소에서 하나만 여는 화면이 둘 있다: 결과물 하나의 검토 패널(review=1), 전체 처리 기록(tab=activity).
 * 없앤 탭의 옛 주소(outbox, watch)는 받은 알림을 연다.
 */
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowDown, ArrowLeft } from "lucide-react";
import { useUserData } from "@/stores/data";
import { briefingItems } from "@/features/agent/briefing";
import { useBackendState } from "@/features/backend/use-backend";
import { useSpot } from "@/lib/use-spot";
import { PageHeader, SectionTitle, SimBadge } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";
import { NotificationsPanel } from "@/components/inbox/notifications-panel";
import { ApprovalsPanel } from "@/components/inbox/approvals-panel";
import { HoldReview } from "@/components/inbox/work-review";
import { ActivityPanel } from "@/components/inbox/activity-panel";
import { AutoAlerts } from "@/components/inbox/auto-alerts";
import { BackendInbox, PendingRuns, waitingRuns } from "@/components/inbox/backend-inbox";
import { useApprovalClock } from "@/components/inbox/use-approval-clock";

export default function InboxPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}

function Inner() {
  const sp = useSearchParams();
  const { d } = useUserData();
  if (sp.get("tab") === "activity") return <Records />;
  const focus = sp.get("focus");
  if (sp.get("review") === "1" && d.approvals.some((a) => a.id === focus)) return (
    <div>
      <PageHeader title="결과물 검토" desc="시그가 준비한 결과물이에요. 승인하기 전에는 아무것도 보내지 않아요." />
      <ApprovalsPanel key={focus} />
    </div>
  );
  return <Received />;
}

/** 받은 알림 + 승인 대기 */
function Received() {
  const sp = useSearchParams();
  const { d, mine } = useUserData();
  const backend = useBackendState();
  const now = useApprovalClock(d.approvals);
  const focus = sp.get("focus");
  const box = React.useRef<HTMLDivElement>(null);
  useSpot(sp.get("tab") !== "approvals" ? null : focus ? `apr-${focus}` : "approvals", box, focus ? "center" : "start");
  const pending = briefingItems(d, now).awaitingReview.length + waitingRuns(backend.state).length;
  const local = !mine || d.approvals.length > 0; // 로그인한 사람에게는 브라우저에 만든 요청이 있을 때만 그 목록을 보여 준다
  return (
    <div ref={box}>
      <PageHeader title="받은 알림" desc="시그가 보낸 알림과, 내 승인을 기다리는 일을 모았어요. 승인하기 전에는 아무것도 보내지 않아요."
        actions={pending > 0 && <a href="#approvals" className={buttonVariants({ size: "sm", variant: "secondary" })}>승인 대기 {pending}건<ArrowDown /></a>} />
      <div className="space-y-10">
        <AutoAlerts />
        <NotificationsPanel key={sp.get("filter") ?? ""} unreadOnly={sp.get("filter") === "unread"} />
        <section id="approvals" className="scroll-mt-24">
          <SectionTitle desc="시그가 준비한 결과물이에요. 승인할 때 공고가 또 바뀌지 않았는지 다시 확인해요.">
            <span className="inline-flex items-center gap-2"><span>승인 대기{pending > 0 && <span className="num text-primary"> {pending}</span>}</span>{!mine && <SimBadge label="예시 포함" />}</span>
          </SectionTitle>
          <PendingRuns backend={backend} alone={!local} />
          {local && <ApprovalsPanel key={focus ?? ""} />}
        </section>
        <p className="border-t border-border pt-5 text-[13px] text-fg-2">챙길 일이 없어서 알리지 않은 일까지 보고 싶으면 <Link href="/inbox?tab=activity" className="font-medium text-primary hover:underline">전체 처리 기록</Link>을 열어 보세요.</p>
      </div>
    </div>
  );
}

/** 전체 처리 기록. 홈의 '확인할 것'에서 온 보류 하나(review=1)는 그것만 보여 준다 */
function Records() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const hold = sp.get("review") === "1" ? d.runs.find((run) => run.id === sp.get("run") && run.decision === "HOLD") : undefined;
  return (
    <div>
      {!hold && <Link href="/inbox" className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" />받은 알림</Link>}
      <PageHeader title="전체 처리 기록" desc="시그가 살펴보고 판단한 일이에요. 챙길 일이 없어서 알리지 않은 것도 이유와 함께 남아요." />
      {hold ? <HoldReview run={hold} /> : <>
        {sp.get("from") !== "review" && sp.get("filter") !== "silent" && <BackendInbox />}
        {/* 주소의 run·filter 값이 바뀌면 새로 그려 다시 읽는다 */}
        <ActivityPanel key={`${sp.get("run") ?? ""}:${sp.get("filter") ?? ""}:${sp.get("reason") ?? ""}`} />
      </>}
    </div>
  );
}
