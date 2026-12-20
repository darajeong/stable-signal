"use client";
import * as React from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { ArrowRight, Bookmark, BookmarkCheck, CircleAlert, Clock, ListChecks, Radar, Sparkles } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, CardHeader, CompanyMark, Empty, MockBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { ApprovalActions, ApprovalStatusBadge } from "@/components/agents/approval-actions";
import { AnalyzeInput } from "@/components/dashboard/analyze-input";
import { CalendarWidget } from "@/components/dashboard/calendar";
import { EveCard } from "@/components/dashboard/eve-card";
import { DeadlineCard } from "@/components/dashboard/deadline-card";
import { MarketCard } from "@/components/dashboard/market-card";
import { NotionNotesCard } from "@/components/dashboard/notion-notes-card";
import { ApprovalMark, SignalTypeBadge, isDocSignal } from "@/components/agents/signal-detail";
import { co, job } from "@/lib/lookup";
import { matchJob } from "@/features/analysis";
import { latestVersion } from "@/features/agent/engine";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { cn, dday, fromNow } from "@/lib/utils";
import { toast } from "sonner";

const FUNNEL = [
  { label: "관심 기업", stages: ["관심 기업"] },
  { label: "지원 준비", stages: ["지원 준비"] },
  { label: "지원 완료", stages: ["지원 완료"] },
  { label: "면접 진행", stages: ["서류 합격", "면접 진행"] },
  { label: "최종 합격", stages: ["최종 합격", "처우 협의", "입사 확정"] },
];

export default function DashboardPage() {
  const { d, user } = useUserData();
  const update = useData((s) => s.update);
  const pending = d.approvals.filter((a) => a.status === "대기" || a.status === "나중에");
  const holds = d.runs.filter((r) => r.decision === "HOLD" && !d.approvals.some((a) => a.runId === r.id)).filter((r, i, arr) => arr.findIndex((x) => x.jobId === r.jobId && x.title.split(" · ")[0] === r.title.split(" · ")[0]) === i);
  const lastRun = d.runs[0];
  const newJobs = d.runs.filter((r) => r.decision !== "SILENT" && Date.now() - new Date(r.createdAt).getTime() < 3 * 86400_000).length;

  const recs = React.useMemo(() => {
    const applied = new Set(d.applications.filter((a) => a.stage !== "관심 기업").map((a) => a.jobId));
    return JOBS.filter((j) => !applied.has(j.id))
      .map((j) => {
        const v = latestVersion(d, j.id);
        const m = matchJob({ jobId: j.id, userId: d.userId, roleKey: j.roleKey, version: v, projects: d.projects, profile: d.profile });
        const relevant = d.profile.desiredRoles.some((r) => ROLES[j.roleKey].name.includes(r) || r.includes(ROLES[j.roleKey].name));
        return { j, v, m, score: m.requiredMet / m.requiredTotal + (relevant ? 0.5 : 0) + (d.profile.interestCompanies.includes(j.companyId) ? 0.2 : 0) };
      })
      .sort((a, b) => b.score - a.score).slice(0, 4);
  }, [d]);

  const stats = {
    checked: d.runs.length,
    dup: d.runs.filter((r) => r.reasonCode === "DUPLICATE_EVENT" || r.reasonCode === "STALE_VERSION").length,
    irrelevant: d.runs.filter((r) => r.reasonCode === "NOT_RELEVANT" || r.reasonCode === "ALREADY_APPLIED" || (r.decision === "SILENT" && r.reasonCode.startsWith("PREF_"))).length,
    action: d.runs.filter((r) => r.decision === "ACTION").length,
    hold: d.runs.filter((r) => r.decision === "HOLD").length,
  };

  return (
    <div className="space-y-8">
      {/* 개인화 헤더 */}
      <section className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="flex items-start gap-4">
          <Sig size={56} mood="happy" className="hidden shrink-0 sm:block" />
          <div>
            <div className="text-[13px] text-muted">{format(new Date(), "yyyy년 M월 d일 EEEE", { locale: ko })} · 최근 분석 {lastRun ? fromNow(lastRun.createdAt) : "-"}</div>
            <h1 className="mt-1 text-[26px] font-bold tracking-[-0.03em] md:text-[30px]">{user.name.slice(1)}님, 오늘도 한 걸음 더 가까워졌어요.</h1>
            <p className="mt-1.5 text-[15px] text-fg-2">오늘 확인할 새로운 기회가 <b className="text-fg">{newJobs}건</b> 있고, 검토가 필요한 지원서가 <b className="text-fg">{pending.length}건</b> 있어요.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href="/demo"><Button variant="secondary" size="sm"><Radar />공고 이벤트 시뮬레이터</Button></Link>
          <Link href="/inbox?tab=approvals"><Button size="sm">승인 요청 {pending.length}건<ArrowRight /></Button></Link>
        </div>
      </section>

      {/* 내 노션 실제 자료 (로컬 전용, 다라만) */}
      {d.userId === "dara" && <NotionNotesCard />}

      {/* 1. AI가 준비한 작업 */}
      <section>
        <Card className="overflow-hidden">
          <CardHeader icon={<Sparkles className="size-[18px] text-primary" />} title="AI가 준비한 작업" desc="공고 변화를 감지해 근거와 함께 준비했어요. 승인 전까지 아무것도 외부로 나가지 않아요." action={<MockBadge label="시뮬레이션" />} />
          {pending.length + holds.length === 0 ? (
            <Empty icon={<Sig size={56} mood="calm" />} title="추가로 필요한 작업이 없어요." desc="새로운 공고 변화가 생기면 먼저 알려드릴게요." />
          ) : (
            <div className="overflow-x-auto scroll-thin">
              <table className="w-full min-w-[860px] text-[14px]">
                <thead><tr className="border-y border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="px-5 py-2.5 font-medium">기업</th><th className="px-3 py-2.5 font-medium">변경 내용</th><th className="px-3 py-2.5 font-medium">AI 결과물</th><th className="px-3 py-2.5 font-medium">상태</th><th className="px-5 py-2.5 text-right font-medium">작업</th></tr></thead>
                <tbody>
                  {pending.map((a) => {
                    const c = co(a.companyId);
                    return (
                      <tr key={a.id} className="border-b border-border last:border-0 hover:bg-surface-2/40">
                        <td className="px-5 py-4"><div className="flex items-center gap-3"><ApprovalMark a={a} size={34} /><div><div className="font-semibold">{isDocSignal(a) ? a.title.split(" · ")[0] : c.name}</div><div className="max-w-[260px] truncate text-[12px] text-muted">{isDocSignal(a) ? a.title.split(" · ").slice(1).join(" · ") : `${job(a.jobId).title} · v${a.jobVersion}`}</div></div></div></td>
                        <td className="max-w-[280px] px-3 py-4 text-fg-2">{a.change}</td>
                        <td className="px-3 py-4"><div className="flex items-center gap-1.5 font-medium">{a.kind}<SignalTypeBadge a={a} /></div><div className="text-[12px] text-muted">{fromNow(a.createdAt)}</div></td>
                        <td className="px-3 py-4"><ApprovalStatusBadge a={a} /></td>
                        <td className="px-5 py-4"><ApprovalActions a={a} compact /></td>
                      </tr>
                    );
                  })}
                  {holds.map((r) => {
                    const c = co(job(r.jobId).companyId);
                    return (
                      <tr key={r.id} className="border-b border-border last:border-0 hover:bg-surface-2/40">
                        <td className="px-5 py-4"><div className="flex items-center gap-3">{r.title.startsWith(c.name) ? <CompanyMark name={c.name} color={c.color} size={34} /> : <span className="inline-flex size-[34px] shrink-0 items-center justify-center rounded-[10px] bg-warning-surface text-warning" aria-hidden><CircleAlert className="size-4" /></span>}<div><div className="font-semibold">{r.title.startsWith(c.name) ? c.name : r.title.split(" · ")[0]}</div><div className="max-w-[260px] truncate text-[12px] text-muted">{r.title.startsWith(c.name) ? job(r.jobId).title : r.title.split(" · ").slice(1).join(" · ")}</div></div></div></td>
                        <td className="max-w-[280px] px-3 py-4 text-fg-2">{r.reason}</td>
                        <td className="px-3 py-4"><div className="font-medium">추가 확인 항목</div><div className="text-[12px] text-muted">{r.evidenceRetries ? `근거 재검색 ${r.evidenceRetries}/2` : r.title.split(" · ")[0]}</div></td>
                        <td className="px-3 py-4"><Badge tone="warning" size="sm"><CircleAlert />확인 필요</Badge></td>
                        <td className="px-5 py-4 text-right"><Link href={`/inbox?tab=activity&run=${r.id}`}><Button size="xs" variant="secondary">AI 처리 과정 보기</Button></Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      {/* 2. 빠른 직무 분석 */}
      <section>
        <div className="mb-2 text-[13px] font-medium text-fg-2">새로운 채용공고 분석</div>
        <AnalyzeInput variant="bar" />
      </section>

      {/* 사건 7 · 마감 D-3 알림 (실제 백엔드) */}
      <section><DeadlineCard /></section>

      {/* 사건 8 · 면접 전날 브리핑 (실제 백엔드) */}
      <section><EveCard /></section>

      {/* 사건 3 · 숨은 강점 */}
      <section><MarketCard /></section>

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
            <div className="pt-2 text-[12px] text-muted">카드를 끌어 단계를 바꾸면 관련 AI 작업(면접 패키지, 처우 비교)이 자동으로 준비돼요.</div>
          </div>
        </Card>

        {/* 4. 맞춤 추천 공고 */}
        <Card>
          <CardHeader title="맞춤 추천 공고" desc="합격 확률 대신, 필수요건과 연결되는 실제 경험을 근거로 추천해요." action={<Link href="/jobs" className="text-[13px] text-primary">공고 검색</Link>} />
          <ul className="divide-y divide-border px-5 pb-2">
            {recs.map(({ j, v, m }) => {
              const c = co(j.companyId);
              const fav = d.favoriteJobs.includes(j.id);
              const top = m.topProjects[0];
              return (
                <li key={j.id} className="py-3.5">
                  <div className="flex items-start gap-3">
                    <CompanyMark name={c.name} color={c.color} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Link href={`/jobs/${j.id}/preview`} className="font-semibold hover:text-primary">{c.name} · {v.title}</Link>
                        <Badge size="sm" tone="outline">경력 {j.careerMin}년+</Badge>
                        <Badge size="sm" tone={dday(j.deadline) === "마감" ? "neutral" : "error"}><Clock />{dday(j.deadline)}</Badge>
                      </div>
                      <p className="mt-1 text-[13px] text-fg-2"><b className="font-medium text-fg">{top?.project.name ?? "등록된 프로젝트"}</b> 경험이 필수요건 {m.requiredTotal}개 중 <b className="num text-primary">{m.requiredMet}개</b>와 연결됩니다.</p>
                      <div className="mt-1.5 flex flex-wrap gap-1">{j.keywords.slice(0, 4).map((k) => <span key={k} className="rounded-[5px] bg-surface-2 px-1.5 py-0.5 text-[11px] text-fg-2">{k}</span>)}</div>
                    </div>
                    <button onClick={() => { update((dd) => ({ favoriteJobs: fav ? dd.favoriteJobs.filter((x) => x !== j.id) : [...dd.favoriteJobs, j.id] })); toast(fav ? "즐겨찾기에서 뺐어요." : "즐겨찾기에 추가했어요."); }} className="rounded-[8px] p-1.5 text-muted hover:bg-surface-2" aria-label="즐겨찾기">
                      {fav ? <BookmarkCheck className="size-[18px] text-primary" /> : <Bookmark className="size-[18px]" />}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        {/* 5. 캘린더 */}
        <Card className="p-5">
          <div className="mb-3 text-[16px] font-semibold">마감일 · 면접 캘린더</div>
          <CalendarWidget compact />
        </Card>
        {/* AI 활동 기록 */}
        <Card>
          <CardHeader icon={<ListChecks className="size-[18px] text-muted" />} title="AI 활동 기록" desc="SILENT 결과는 알림 없이 기록만 남겨요." action={<Link href="/inbox?tab=activity" className="text-[13px] text-primary">전체 기록</Link>} />
          <div className="grid grid-cols-2 gap-px border-y border-border bg-border">
            {[["확인한 공고", stats.checked], ["중복 제외", stats.dup], ["관련 없음·지원 완료 제외", stats.irrelevant], ["개인화 분석 결과", stats.action], ["근거 부족 등 보류", stats.hold]].map(([l, v], i) => (
              <div key={l as string} className={cn("bg-surface px-5 py-4", i === 4 && "col-span-2")}><div className="text-[12px] text-muted">{l}</div><div className="num mt-1 text-[22px] font-bold">{v}<span className="ml-0.5 text-[13px] font-medium text-muted">건</span></div></div>
            ))}
          </div>
          <ul className="px-5 py-3">
            {d.activities.slice(0, 5).map((a) => (
              <li key={a.id} className="flex items-center gap-2.5 py-2 text-[13px]">
                <span className={cn("size-1.5 shrink-0 rounded-full", a.decision === "ACTION" ? "bg-primary" : a.decision === "HOLD" ? "bg-warning" : "bg-muted/50")} />
                <span className="min-w-0 flex-1 truncate">{a.title}</span>
                <span className="shrink-0 text-[11px] text-muted">{fromNow(a.at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
