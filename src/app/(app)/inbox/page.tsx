"use client";
/**
 * 받은 알림. 헤더의 종 버튼 › 전체 보기로 들어온다(상단 메뉴 '시그 레이더'는 12/28 다라가 뺐다).
 * - 승인 대기는 승인할 일이 있을 때만 알림 아래에 붙는다. 승인하러 온 주소(tab=approvals)면 비어 있어도 보여 준다
 * - 전체 처리 기록(tab=activity)은 따로 열린다. 들어가는 곳은 환경설정 › 승인 및 실행 이력
 * - review=1은 결과물 하나, 확인할 일 하나만 보여 준다. 없앤 탭의 옛 주소(outbox, watch)는 받은 알림을 연다
 */
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useUserData } from "@/stores/data";
import { briefingItems } from "@/features/agent/briefing";
import { useBackendState } from "@/features/backend/use-backend";
import { useSpot } from "@/lib/use-spot";
import { PageHeader, SimBadge } from "@/components/ui/primitives";
import { JumpBar, Sec, type SecDef } from "@/components/jobs/sections";
import { NotificationsPanel } from "@/components/inbox/notifications-panel";
import { ApprovalsPanel } from "@/components/inbox/approvals-panel";
import { HoldReview } from "@/components/inbox/work-review";
import { ActivityPanel } from "@/components/inbox/activity-panel";
import { AutoAlerts } from "@/components/inbox/auto-alerts";
import { BackendInbox, PendingRuns, waitingRuns } from "@/components/inbox/backend-inbox";
import { useApprovalClock } from "@/components/inbox/use-approval-clock";

const RECEIVED: SecDef = { id: "received", label: "받은 알림" };
const APPROVALS: SecDef = { id: "approvals", label: "승인 대기", desc: "시그가 준비한 결과물이에요. 승인할 때 공고가 또 바뀌지 않았는지 다시 확인해요." };

export default function InboxPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}

function Inner() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const focus = sp.get("focus");
  if (sp.get("review") === "1") {
    const hold = d.runs.find((run) => run.id === sp.get("run") && run.decision === "HOLD");
    if (hold) return <div><PageHeader title="확인할 일" desc="정보가 빠져서 시그가 멈춘 일이에요. 무엇이 필요한지 적어 두었어요." /><HoldReview run={hold} /></div>;
    if (d.approvals.some((a) => a.id === focus)) return <div><PageHeader title="결과물 검토" desc="시그가 준비한 결과물이에요. 승인하기 전에는 아무것도 보내지 않아요." /><ApprovalsPanel key={focus} /></div>;
  }
  return sp.get("tab") === "activity" ? <Records /> : <Received />;
}

function Received() {
  const sp = useSearchParams();
  const { d, mine } = useUserData();
  const backend = useBackendState();
  const now = useApprovalClock(d.approvals);
  const focus = sp.get("focus"), filter = sp.get("filter"), asked = sp.get("tab") === "approvals";
  const pending = briefingItems(d, now).awaitingReview.length + waitingRuns(backend.state).length;
  const later = d.approvals.some((a) => a.status === "나중에" && Date.parse(a.expiresAt) > now);
  const approvals = asked || later || pending > 0;
  const requests = !mine || d.approvals.length > 0; // 로그인한 사람에게는 이 브라우저에서 생긴 요청이 있을 때만 그 목록을 보여 준다
  const box = React.useRef<HTMLDivElement>(null);
  useSpot(asked ? (focus ? `apr-${focus}` : "sec-approvals") : null, box, { block: focus ? "center" : "start", again: sp.toString() });
  return (
    <div ref={box}>
      <PageHeader title="받은 알림" desc="시그가 보낸 알림을 모았어요. 승인할 일이 생기면 여기에 함께 보여 드려요." />
      {approvals && <JumpBar items={[RECEIVED, { ...APPROVALS, label: pending ? `${APPROVALS.label} ${pending}` : APPROVALS.label }]} className="-mt-4 mb-5" />}
      <div className="space-y-12">
        <section id="sec-received" aria-label={RECEIVED.label} className="scroll-mt-[calc(var(--app-header)+69px)] space-y-10">
          <AutoAlerts />
          <NotificationsPanel key={filter ?? ""} unreadOnly={filter === "unread"} />
        </section>
        {approvals && <Sec s={{ ...APPROVALS, badge: mine ? undefined : <SimBadge label="예시 포함" /> }}>
          <PendingRuns backend={backend} alone={!requests} />
          {requests && <ApprovalsPanel key={focus ?? ""} />}
        </Sec>}
      </div>
    </div>
  );
}

/** 전체 처리 기록 */
function Records() {
  const sp = useSearchParams();
  const { d, mine } = useUserData();
  const backend = useBackendState();
  const run = sp.get("run"), filter = sp.get("filter");
  const runs = !mine || d.runs.length > 0; // 로그인한 사람에게는 이 브라우저에서 생긴 기록이 있을 때만 그 목록을 보여 준다
  const box = React.useRef<HTMLDivElement>(null);
  useSpot(run && runs ? "run-record" : null, box, { block: "start", again: sp.toString() });
  return (
    <div ref={box}>
      <Link href="/settings#history" className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" />환경설정</Link>
      <PageHeader title="전체 처리 기록" desc="시그가 살펴보고 판단한 일이에요. 챙길 일이 없어서 알리지 않은 것도 이유와 함께 남아요." eyebrow={!mine && <SimBadge label="예시 포함" />} />
      {sp.get("from") !== "review" && filter !== "silent" && <BackendInbox backend={backend} alone={!runs} />}
      {/* 주소의 run·filter 값이 바뀌면 새로 그려 다시 읽는다 */}
      {runs && <ActivityPanel key={`${run ?? ""}:${filter ?? ""}:${sp.get("reason") ?? ""}`} />}
    </div>
  );
}
