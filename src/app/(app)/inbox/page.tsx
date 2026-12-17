"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, CheckCircle2, ListChecks, Send } from "lucide-react";
import { useUserData } from "@/stores/data";
import { PageHeader, SimBadge } from "@/components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlay";
import { NotificationsPanel } from "@/components/inbox/notifications-panel";
import { ApprovalsPanel } from "@/components/inbox/approvals-panel";
import { OutboxPanel } from "@/components/inbox/outbox-panel";
import { ActivityPanel } from "@/components/inbox/activity-panel";
import { BackendInbox } from "@/components/inbox/backend-inbox";

const TABS = ["notifications", "approvals", "outbox", "activity"] as const;
type Tab = (typeof TABS)[number];

export default function InboxPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}

/** 알림·발송 — 받은 알림 · 승인 대기 · 보낸 기록 · 전체 처리 기록을 한 화면에서 */
function Inner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { d } = useUserData();
  const fromUrl = sp.get("tab") as Tab | null;
  const tab: Tab = fromUrl && TABS.includes(fromUrl) ? fromUrl : "notifications";
  const go = (t: string, q?: Record<string, string>) => {
    const params = new URLSearchParams({ tab: t, ...(q ?? {}) });
    router.replace(`/inbox?${params.toString()}`, { scroll: false });
  };
  const unread = d.notifications.filter((n) => !n.read).length;
  const pending = d.approvals.filter((a) => a.status === "대기" || a.status === "나중에").length;
  const count = (n: number, tone: "primary" | "muted" = "muted") => n > 0 && <span className={tone === "primary" ? "num ml-1 rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-fg" : "num ml-1 text-[11px] text-muted"}>{n}</span>;

  return (
    <div>
      <PageHeader title="알림·발송" desc="AI가 보낸 알림을 확인하고, 결과물을 승인·거절하고, 승인된 것만 발송 기록에 남아요. 실제 이메일·외부 발송은 일어나지 않아요." eyebrow={<SimBadge />} />
      <Tabs value={tab} onValueChange={(v) => go(v)}>
        <TabsList>
          <TabsTrigger value="notifications"><Bell className="mr-1.5 size-4" />받은 알림{count(unread, "primary")}</TabsTrigger>
          <TabsTrigger value="approvals"><CheckCircle2 className="mr-1.5 size-4" />승인 대기{count(pending, "primary")}</TabsTrigger>
          <TabsTrigger value="outbox"><Send className="mr-1.5 size-4" />보낸 기록{count(d.outbox.length)}</TabsTrigger>
          <TabsTrigger value="activity"><ListChecks className="mr-1.5 size-4" />전체 처리 기록{count(d.runs.length)}</TabsTrigger>
        </TabsList>
        <div className="pt-6">
          {/* 탭을 바꿀 때마다 새로 그려 URL의 focus·run 값을 다시 읽는다 */}
          <TabsContent value="notifications">{tab === "notifications" && <NotificationsPanel onGo={go} />}</TabsContent>
          <TabsContent value="approvals">{tab === "approvals" && <><BackendInbox tab="approvals" /><ApprovalsPanel key={sp.get("focus") ?? ""} /></>}</TabsContent>
          <TabsContent value="outbox">{tab === "outbox" && <><BackendInbox tab="outbox" /><OutboxPanel /></>}</TabsContent>
          <TabsContent value="activity">{tab === "activity" && <><BackendInbox tab="activity" /><ActivityPanel key={sp.get("run") ?? ""} /></>}</TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
