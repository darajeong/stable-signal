"use client";
/**
 * 시그 레이더 › 받은 알림. 받은 알림, 승인 대기, 전체 처리 기록을 한 페이지에서 차례로 보여 준다(12/28 다라).
 * 위의 이름 줄(항목 바로가기)은 공고 상세·기업 분석과 같은 것이다. 누르면 그 자리로 간다.
 * 옛 주소(tab=approvals, tab=activity)는 그 자리에서 열린다. review=1은 결과물 하나, 확인할 일 하나만 보여 준다.
 * 없앤 탭의 옛 주소(outbox, watch)는 맨 위에서 열린다.
 */
import * as React from "react";
import { useSearchParams } from "next/navigation";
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
const RECORDS: SecDef = { id: "activity", label: "전체 처리 기록", desc: "시그가 살펴보고 판단한 일이에요. 챙길 일이 없어서 알리지 않은 것도 이유와 함께 남아요." };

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
  return <Radar />;
}

function Radar() {
  const sp = useSearchParams();
  const { d, mine } = useUserData();
  const backend = useBackendState();
  const now = useApprovalClock(d.approvals);
  const tab = sp.get("tab"), focus = sp.get("focus"), run = sp.get("run"), filter = sp.get("filter");
  // 로그인한 사람에게는 이 브라우저에서 생긴 것이 있을 때만 그 목록을 보여 준다. 게스트에게는 늘 예시가 있다
  const requests = !mine || d.approvals.length > 0, runs = !mine || d.runs.length > 0;
  const spot = tab === "approvals" ? (focus ? `apr-${focus}` : "sec-approvals") : tab === "activity" ? (run && runs ? "run-record" : "sec-activity") : null;
  const box = React.useRef<HTMLDivElement>(null);
  useSpot(spot, box, { block: focus ? "center" : "start", again: sp.toString() });
  const pending = briefingItems(d, now).awaitingReview.length + waitingRuns(backend.state).length;
  const badge = mine ? undefined : <SimBadge label="예시 포함" />;
  return (
    <div ref={box}>
      <PageHeader title="받은 알림" desc="시그가 보낸 알림과 내 승인을 기다리는 일, 지금까지 처리한 기록을 모았어요. 승인하기 전에는 아무것도 보내지 않아요." />
      <JumpBar items={[RECEIVED, { ...APPROVALS, label: pending ? `${APPROVALS.label} ${pending}` : APPROVALS.label }, RECORDS]} className="-mt-4 mb-5" />
      <div className="space-y-12">
        <section id="sec-received" aria-label={RECEIVED.label} className="scroll-mt-[calc(var(--app-header)+69px)] space-y-10">
          <AutoAlerts />
          <NotificationsPanel key={filter ?? ""} unreadOnly={filter === "unread"} />
        </section>
        <Sec s={{ ...APPROVALS, badge }}>
          <PendingRuns backend={backend} alone={!requests} />
          {requests && <ApprovalsPanel key={focus ?? ""} />}
        </Sec>
        <Sec s={{ ...RECORDS, badge }}>
          {sp.get("from") !== "review" && filter !== "silent" && <BackendInbox backend={backend} alone={!runs} />}
          {/* 주소의 run·filter 값이 바뀌면 새로 그려 다시 읽는다 */}
          {runs && <ActivityPanel key={`${run ?? ""}:${filter ?? ""}:${sp.get("reason") ?? ""}`} />}
        </Sec>
      </div>
    </div>
  );
}
