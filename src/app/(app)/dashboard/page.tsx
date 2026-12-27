"use client";
import * as React from "react";
import { callName } from "@/lib/my-workspace";
import { simulationOutbox } from "@/features/agent/inbox";
import { useApprovalClock } from "@/components/inbox/use-approval-clock";
import { silentActivityHref } from "@/features/agent/silent-activity";
import { briefingItems, unreadNotificationCount } from "@/features/agent/briefing";
import Link from "next/link";
import { ArrowUpRight, Bell, BellOff, CircleAlert, ClipboardCheck, ListChecks, Send } from "lucide-react";
import { useUserData } from "@/stores/data";
import { Card, CardHeader, MockBadge } from "@/components/ui/primitives";
import { RecommendedJobs, RecommendedShort } from "@/components/dashboard/recommended-jobs";
import { Sig } from "@/components/brand/sig";
import { TodayCard } from "@/components/dashboard/today-card";
import { CalendarWidget } from "@/components/dashboard/calendar";
import { NotionNotesCard } from "@/components/dashboard/notion-notes-card";
import { WatchedPostings } from "@/components/dashboard/watched-postings";
import { MailNewsCard } from "@/components/dashboard/mail-news";
import { PolicyNotice } from "@/components/dashboard/policy-notice";
import { buttonVariants } from "@/components/ui/button";
import { useSignedIn } from "@/features/backend/sign-in";
import { entryLink } from "@/lib/entry-navigation";
import { fixJosa } from "@/lib/josa";
import { cn, fmtDate } from "@/lib/utils";

const FUNNEL = [
  { label: "관심 기업", stages: ["관심 기업"] },
  { label: "지원 준비", stages: ["지원 준비"] },
  { label: "지원 완료", stages: ["지원 완료"] },
  { label: "면접 진행", stages: ["서류 합격", "면접 진행"] },
  { label: "최종 합격", stages: ["최종 합격", "처우 협의", "입사 확정"] },
  { label: "종료", stages: ["불합격", "지원 철회"] },
];

/**
 * 홈: 오늘 무엇을 할지만 본다. 브리핑 → (맡긴 실제 공고가 있으면) 지켜보는 공고 → 오늘 할 일·캘린더 → 지원 현황 → 추천 공고.
 * 넓은 화면(xl)에서는 할 일 | 캘린더 | 지원 현황·추천 공고 3칸이다. 추천 공고는 짧은 목록이고, 자세히 보기를 누르면 아래에 펼쳐진다.
 * 준비한 작업·지켜보는 대상·활동 기록은 시그 레이더에, 공고 직접 분석은 직무 탐색에 있다.
 */
export default function DashboardPage() {
  const { d, user } = useUserData();
  const signedIn = useSignedIn();
  const now = useApprovalClock(d.approvals);
  const { awaitingReview, needsAttention: holds, silentCount } = briefingItems(d, now);
  const unread = unreadNotificationCount(d.notifications);
  const lastRun = d.runs[0];
  // 넓은 화면에서 추천 공고 자세히 보기. 다른 화면에서 #recommended-jobs로 오면 펼친 채로 연다
  const [jobsOpen, setJobsOpen] = React.useState(false);
  React.useEffect(() => {
    if (window.location.hash === "#recommended-jobs") void Promise.resolve().then(() => setJobsOpen(true));
  }, []);
  React.useEffect(() => { if (jobsOpen) document.getElementById("recommended-jobs")?.scrollIntoView({ behavior: "smooth" }); }, [jobsOpen]);
  const metrics = [
    { label: "전체 처리", count: d.runs.length, href: "/inbox?tab=activity", icon: ListChecks, tone: "text-fg-2" },
    { label: "검토 대기", count: awaitingReview.length, href: "/inbox?tab=approvals", icon: ClipboardCheck, tone: "text-primary" },
    { label: "추가 확인", count: holds.length, href: "/inbox?tab=activity&filter=attention", icon: CircleAlert, tone: "text-warning" },
    { label: "조용히 넘김", count: silentCount, href: silentActivityHref(), icon: BellOff, tone: "text-fg-2" },
    { label: "보낸 기록", count: simulationOutbox(d.outbox).length, href: "/inbox?tab=outbox#simulation-outbox", icon: Send, tone: "text-fg-2" },
    { label: "안 읽은 알림", count: unread, href: "/inbox?tab=notifications&filter=unread", icon: Bell, tone: "text-fg-2" },
  ];

  const ended = d.applications.filter((a) => ["불합격", "지원 철회"].includes(a.stage)).length;
  const funnel = FUNNEL.map((f) => ({ ...f, n: d.applications.filter((a) => f.stages.includes(a.stage)).length }));
  const max = Math.max(...funnel.map((f) => f.n), 1);

  return (
    <div className="space-y-6">
      {!signedIn && (
        <div className="flex items-center justify-between gap-3 rounded-[12px] border border-primary/20 bg-primary-surface px-4 py-2.5 text-[13px]">
          <span className="min-w-0">{fixJosa(`예시 사용자 ${user.name}(으)로 둘러보는 중이에요.`)}</span>
          <Link href={entryLink("/login", "/dashboard")} className={cn(buttonVariants({ size: "xs" }), "shrink-0")}>로그인</Link>
        </div>
      )}
      <PolicyNotice />
      <section aria-labelledby="briefing-heading">
        <Card className="overflow-hidden">
          <div className="flex items-start gap-4 px-5 py-5 sm:px-6">
            <Sig size={56} mood={awaitingReview.length || holds.length ? "happy" : "calm"} className="hidden shrink-0 sm:block" />
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                <span>{fmtDate(new Date(), "yyyy년 M월 d일 EEEE")}</span>
                <MockBadge label="시뮬레이션" />
              </div>
              <h1 id="briefing-heading" className="mt-1 text-[25px] font-bold tracking-tight md:text-[30px]">{callName(user.name)}님의 커리어 브리핑</h1>
              <p className="mt-1.5 text-[14px] text-fg-2">
                {awaitingReview.length > 0 && <>검토 대기 중인 작업이 <b>{awaitingReview.length}건</b> 있어요. </>}
                {holds.length > 0 && <>추가로 확인할 항목이 <b>{holds.length}건</b> 있어요.</>}
                {!awaitingReview.length && !holds.length && (lastRun ? "지금 검토하거나 추가로 확인할 항목이 없어요." : "아직 처리 기록이 없어요. 새 기록이 생기면 여기에 표시돼요.")}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-px border-t border-border bg-border sm:grid-cols-3 xl:grid-cols-6">
            {metrics.map(({ label, count, href, icon: Icon, tone }) => (
              <Link key={label} href={href} className="group relative min-w-0 bg-surface px-4 py-3.5 transition-colors hover:bg-surface-2 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-primary">
                <span className={cn("flex items-center gap-1.5 text-[12px] font-medium", tone)}><Icon className="size-4 shrink-0" aria-hidden />{label}</span>
                <span className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="num text-2xl font-semibold">{count}<span className="ml-0.5 text-[12px] font-medium text-muted">건</span></span>
                  <ArrowUpRight className="size-4 shrink-0 text-muted group-hover:text-primary" aria-hidden />
                </span>
              </Link>
            ))}
          </div>
        </Card>
      </section>

      <WatchedPostings />
      <MailNewsCard />

      {/* 넓은 화면: 할 일 | 캘린더 | 지원 현황과 추천 공고. 좁은 화면: 할 일 → 캘린더 → 지원 현황 → 추천 공고 */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)] xl:grid-rows-[auto_1fr]">
        <TodayCard className="xl:row-span-2" />
        <Card className="min-w-0 p-3 sm:p-5 xl:row-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-semibold">지원 일정 캘린더</h2><Link href="/applications?view=calendar" className="text-sm text-primary hover:underline">전체 캘린더 열기</Link></div>
          <div id="calendar" className="scroll-mt-24"><CalendarWidget compact short /></div>
        </Card>
        <Card>
          <CardHeader title="지원 현황" desc={`진행 중 ${d.applications.length - ended}건 · 종료 ${ended}건`} action={<Link href="/applications" className="text-[13px] text-primary">전체 보기</Link>} />
          <div className="space-y-2 px-5 pb-5">
            {funnel.map(({ label, stages, n }, i) => (
              <Link key={label} href={`/applications?stage=${encodeURIComponent(stages.join(","))}`} className="group flex items-center gap-3">
                <span className="w-[72px] shrink-0 text-[13px] text-fg-2 group-hover:text-primary">{label}</span>
                <span className="relative h-7 flex-1 overflow-hidden rounded-[8px] bg-surface-2">
                  <span className="absolute inset-y-0 left-0 rounded-[8px] transition-all group-hover:brightness-110" style={{ width: `${Math.max(6, (n / max) * 100)}%`, background: `color-mix(in oklab, var(--primary) ${100 - i * 14}%, var(--surface-2))` }} />
                </span>
                <span className="num w-8 text-right text-[15px] font-semibold">{n}</span>
              </Link>
            ))}
          </div>
        </Card>
        <RecommendedShort now={now} open={jobsOpen} onOpen={() => setJobsOpen(!jobsOpen)} />
      </div>

      <div className={cn(!jobsOpen && "xl:hidden")}><RecommendedJobs now={now} /></div>

      {/* 내 노션 실제 자료 (로컬 전용, 다라만) */}
      {d.userId === "dara" && <NotionNotesCard />}
    </div>
  );
}
