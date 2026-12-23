"use client";
import { simulationOutbox } from "@/features/agent/inbox";
import { useApprovalClock } from "@/components/inbox/use-approval-clock";
import { briefingItems, unreadNotificationCount } from "@/features/agent/briefing";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, CheckCircle2, ListChecks, Radar, Send } from "lucide-react";
import { useUserData } from "@/stores/data";
import { PageHeader } from "@/components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlay";
import { NotificationsPanel } from "@/components/inbox/notifications-panel";
import { ApprovalsPanel } from "@/components/inbox/approvals-panel";
import { WatchPanel } from "@/components/inbox/watch-panel";
import { OutboxPanel } from "@/components/inbox/outbox-panel";
import { HoldReview } from "@/components/inbox/work-review";
import { ActivityPanel } from "@/components/inbox/activity-panel";
import { AutoAlerts } from "@/components/inbox/auto-alerts";
import { RadarSwitch } from "@/components/inbox/radar-switch";
import { BackendInbox } from "@/components/inbox/backend-inbox";

const TABS = ["notifications", "approvals", "outbox", "activity", "watch"] as const;
type Tab = (typeof TABS)[number];

export default function InboxPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}

/** 시그 레이더 — 받은 알림 · 승인 대기 · 보낸 기록 · 전체 처리 기록을 한 화면에서 */
function Inner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { d } = useUserData();
  const fromUrl = sp.get("tab") as Tab | null;
  const tab: Tab = fromUrl && TABS.includes(fromUrl) ? fromUrl : "notifications";
  const review = sp.get("review") === "1";
  const focusedHold = review ? d.runs.find(run => run.id === sp.get("run") && run.decision === "HOLD") : undefined;
  const focusedApproval = review && d.approvals.some(approval => approval.id === sp.get("focus"));
  const go = (t: string, q?: Record<string, string>) => {
    const params = new URLSearchParams({ tab: t, ...(q ?? {}) });
    router.replace(`/inbox?${params.toString()}`, { scroll: false });
  };
  const unread = unreadNotificationCount(d.notifications);
  const now = useApprovalClock(d.approvals);
  const pending = briefingItems(d, now).awaitingReview.length;
  const count = (n: number, tone: "primary" | "muted" = "muted") => n > 0 && <span className={tone === "primary" ? "num ml-1 rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-fg" : "num ml-1 text-[11px] text-muted"}>{n}</span>;

  return (
    <div>
      <PageHeader title="시그 레이더" desc="시그가 공고 변경·합격·마감 소식을 지켜보다가, 챙길 일이 생기면 알리고 결과물을 준비해요. 승인한 것만 보낸 기록에 남아요." actions={<RadarSwitch current="alerts" />} />
      <Tabs value={tab} onValueChange={(v) => go(v)}>
        <TabsList>
          <TabsTrigger value="notifications"><Bell className="mr-1.5 size-4" />받은 알림{count(unread, "primary")}</TabsTrigger>
          <TabsTrigger value="approvals"><CheckCircle2 className="mr-1.5 size-4" />승인 대기{count(pending, "primary")}</TabsTrigger>
          <TabsTrigger value="outbox"><Send className="mr-1.5 size-4" />보낸 기록{count(simulationOutbox(d.outbox).length)}</TabsTrigger>
          <TabsTrigger value="activity"><ListChecks className="mr-1.5 size-4" />전체 처리 기록{count(d.runs.length)}</TabsTrigger>
          <TabsTrigger value="watch"><Radar className="mr-1.5 size-4" />지켜보는 대상</TabsTrigger>
        </TabsList>
        <div className="pt-6">
          {/* 탭을 바꿀 때마다 새로 그려 URL의 focus·run 값을 다시 읽는다 */}
          <TabsContent value="notifications">{tab === "notifications" && <><AutoAlerts /><NotificationsPanel key={sp.get("filter") ?? ""} unreadOnly={sp.get("filter") === "unread"} /></>}</TabsContent>
          <TabsContent value="approvals">{tab === "approvals" && <>{!focusedApproval && <BackendInbox tab="approvals" />}<ApprovalsPanel key={sp.get("focus") ?? ""} /></>}</TabsContent>
          <TabsContent value="outbox">{tab === "outbox" && <><BackendInbox tab="outbox" /><OutboxPanel key={sp.get("approval") ?? ""} approvalId={sp.get("approval") ?? undefined} /></>}</TabsContent>
          <TabsContent value="activity">{tab === "activity" && <>{focusedHold ? <HoldReview run={focusedHold} /> : <>{sp.get("from") !== "review" && sp.get("filter") !== "silent" && <BackendInbox tab="activity" />}<ActivityPanel key={`${sp.get("run") ?? ""}:${sp.get("filter") ?? ""}:${sp.get("reason") ?? ""}`} /></>}</>}</TabsContent>
          <TabsContent value="watch">{tab === "watch" && <WatchPanel />}</TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
