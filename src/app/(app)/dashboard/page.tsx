"use client";
import { simulationOutbox } from "@/features/agent/inbox";
import { useApprovalClock } from "@/components/inbox/use-approval-clock";
import { silentActivityHref, silentReasonCounts, silentReasons } from "@/features/agent/silent-activity";
import { briefingItems, unreadNotificationCount } from "@/features/agent/briefing";
import Link from "next/link";
import { ArrowUpRight, Bell, BellOff, CircleAlert, ClipboardCheck, ListChecks, Send } from "lucide-react";
import { useUserData } from "@/stores/data";
import { Badge, Card, CardHeader, MockBadge } from "@/components/ui/primitives";
import { RecommendedJobs } from "@/components/dashboard/recommended-jobs";
import { Sig } from "@/components/brand/sig";
import { TodayCard } from "@/components/dashboard/today-card";
import { PreparedWork } from "@/components/dashboard/prepared-work";
import { AnalyzeInput } from "@/components/dashboard/analyze-input";
import { CalendarWidget } from "@/components/dashboard/calendar";
import { PreparationCards } from "@/components/dashboard/preparation-cards";
import { MarketCard } from "@/components/dashboard/market-card";
import { NotionNotesCard } from "@/components/dashboard/notion-notes-card";
import { defaultWatchRules } from "@/features/agent/watch-rules";
import { JOBS } from "@/mocks/jobs";
import { cn, fmtDate, fromNow } from "@/lib/utils";

const FUNNEL = [
  { label: "관심 기업", stages: ["관심 기업"] },
  { label: "지원 준비", stages: ["지원 준비"] },
  { label: "지원 완료", stages: ["지원 완료"] },
  { label: "면접 진행", stages: ["서류 합격", "면접 진행"] },
  { label: "최종 합격", stages: ["최종 합격", "처우 협의", "입사 확정"] },
  { label: "종료", stages: ["불합격", "지원 철회"] },
];

export default function DashboardPage() {
  const { d, user } = useUserData();
  const now = useApprovalClock(d.approvals);
  const { awaitingReview, needsAttention: holds, silentCount } = briefingItems(d, now);
  const unread = unreadNotificationCount(d.notifications);
  const watch = d.watchRules ?? defaultWatchRules;
  const watchedNames = d.monitoredJobs.slice(0, 3).map(id => JOBS.find(item => item.id === id)?.title).filter(Boolean);
  const lastRun = d.runs[0];
  const metrics = [
    { label: "전체 처리", count: d.runs.length, href: "/inbox?tab=activity", icon: ListChecks, tone: "text-fg-2" },
    { label: "검토 대기", count: awaitingReview.length, href: "/inbox?tab=approvals", icon: ClipboardCheck, tone: "text-primary" },
    { label: "추가 확인", count: holds.length, href: "/inbox?tab=activity&filter=attention", icon: CircleAlert, tone: "text-warning" },
    { label: "무알림 종료", count: silentCount, href: silentActivityHref(), icon: BellOff, tone: "text-fg-2" },
    { label: "보낸 기록", count: simulationOutbox(d.outbox).length, href: "/inbox?tab=outbox#simulation-outbox", icon: Send, tone: "text-fg-2" },
    { label: "안 읽은 알림", count: unread, href: "/inbox?tab=notifications&filter=unread", icon: Bell, tone: "text-fg-2" },
  ];

  const silentCounts = silentReasonCounts(d.runs);

  return (
    <div className="space-y-8">
      <section aria-labelledby="briefing-heading">
        <Card className="overflow-hidden">
          <div className="flex items-start gap-4 px-5 py-5 sm:px-6">
            <Sig size={56} mood={awaitingReview.length || holds.length ? "happy" : "calm"} className="hidden shrink-0 sm:block" />
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                <span>{fmtDate(new Date(), "yyyy년 M월 d일 EEEE")}</span>
                <MockBadge label="시뮬레이션" />
              </div>
              <h1 id="briefing-heading" className="mt-1 text-[25px] font-bold tracking-tight md:text-[30px]">{user.name.slice(1)}님의 커리어 브리핑</h1>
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

      <TodayCard />

      {/* 내 노션 실제 자료 (로컬 전용, 다라만) */}
      {d.userId === "dara" && <NotionNotesCard />}

      <PreparedWork awaitingReview={awaitingReview} holds={holds} />

      <Card>
        <CardHeader title="지켜보는 대상" desc="저장한 조건은 예제 이벤트를 실행할 때 적용돼요." action={<Link href="/inbox?tab=watch" className="whitespace-nowrap text-sm font-medium text-primary hover:underline">감시 조건 관리</Link>} />
        <div className="flex flex-wrap gap-2 px-5 pb-3">
          <Badge>관심 공고 {d.monitoredJobs.length}건</Badge><Badge>관심 기업 {d.profile.interestCompanies.length}곳</Badge>
          <Badge>공시 {watch.disclosures ? "켜짐" : "꺼짐"}</Badge><Badge>지원 상태 {watch.applicationUpdates ? "켜짐" : "꺼짐"}</Badge>
          <Badge>마감 {watch.deadlineDays ? `D-${watch.deadlineDays} 이내` : "꺼짐"}</Badge><Badge>제외 기업 {watch.excludedCompanies.length}곳</Badge>
        </div>
        {watchedNames.length > 0 && <p className="px-5 pb-4 text-sm text-fg-2">{watchedNames.join(" · ")}</p>}
      </Card>

      {/* 2. 빠른 직무 분석 */}
      <section>
        <div className="mb-2 text-[13px] font-medium text-fg-2">새로운 채용공고 분석</div>
        <AnalyzeInput variant="bar" />
      </section>

      <PreparationCards />
      <section id="market-experience" className="scroll-mt-24"><MarketCard /></section>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.15fr]">
        {/* 3. 지원 현황 */}
        <Card>
          <CardHeader title="지원 현황" desc={`진행 중 ${d.applications.filter((a) => !["불합격", "지원 철회"].includes(a.stage)).length}건 · 종료 ${d.applications.filter((a) => ["불합격", "지원 철회"].includes(a.stage)).length}건`} action={<Link href="/applications" className="text-[13px] text-primary">전체 보기</Link>} />
          <div className="space-y-2.5 px-5 pb-5">
            {FUNNEL.map((f, i) => {
              const n = d.applications.filter((a) => f.stages.includes(a.stage)).length;
              const max = Math.max(...FUNNEL.map((x) => d.applications.filter((a) => x.stages.includes(a.stage)).length), 1);
              return (
                <Link key={f.label} href={`/applications?stage=${encodeURIComponent(f.stages.join(","))}`} className="group flex items-center gap-3">
                  <span className="w-[72px] shrink-0 text-[13px] text-fg-2">{f.label}</span>
                  <span className="relative h-9 flex-1 overflow-hidden rounded-[8px] bg-surface-2">
                    <span className="absolute inset-y-0 left-0 rounded-[8px] transition-all group-hover:brightness-110" style={{ width: `${Math.max(6, (n / max) * 100)}%`, background: `color-mix(in oklab, var(--primary) ${100 - i * 14}%, var(--surface-2))` }} />
                  </span>
                  <span className="num w-8 text-right text-[15px] font-semibold">{n}</span>
                </Link>
              );
            })}
            <div className="pt-2 text-[12px] text-muted">단계를 누르면 해당 지원 목록으로 이동해요.</div>
          </div>
        </Card>

        <RecommendedJobs now={now} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        {/* 5. 캘린더 */}
        <Card className="min-w-0 p-3 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-semibold">지원 일정 캘린더</h2><Link href="/applications?view=calendar" className="text-sm text-primary hover:underline">전체 캘린더 열기</Link></div>
          <div id="calendar" className="scroll-mt-24"><CalendarWidget compact /></div>
        </Card>
        {/* AI 활동 기록 */}
        <Card id="activity-summary" className="scroll-mt-24">
          <CardHeader icon={<ListChecks className="size-[18px] text-muted" />} title="AI 활동 기록" desc="조용히 종료된 이유를 직접 열어 볼 수 있어요." action={<Link href="/inbox?tab=activity" className="text-[13px] text-primary">전체 기록</Link>} />
          <div className="grid grid-cols-2 gap-px border-y border-border bg-border">
            {silentReasons.slice(0, 4).map(reason => (
              <Link key={reason.id} href={silentActivityHref(reason.id)} className="bg-surface px-5 py-3 hover:bg-surface-2">
                <div className="text-xs text-muted">{reason.label}</div>
                <div className="num mt-1 text-xl font-semibold">{silentCounts[reason.id]}<span className="ml-1 text-xs font-normal text-muted">건</span></div>
              </Link>
            ))}
          </div>
          <ul className="px-5 py-3">
            {d.activities.slice(0, 5).map((a) => (
              <li key={a.id}><Link href={a.runId ? `/inbox?tab=activity&run=${encodeURIComponent(a.runId)}#run-record` : "/inbox?tab=activity"} className="flex items-center gap-2.5 rounded-md px-1 py-2 text-[13px] hover:bg-surface-2">
                <span className={cn("size-1.5 shrink-0 rounded-full", a.decision === "ACTION" ? "bg-primary" : a.decision === "HOLD" ? "bg-warning" : "bg-muted/50")} />
                <span className="min-w-0 flex-1 truncate">{a.title}</span>
                <span className="shrink-0 text-[11px] text-muted">{fromNow(a.at)}</span>
              </Link></li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
