"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { DndContext, DragOverlay, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { CalendarDays, KanbanSquare, List, Plus } from "lucide-react";
import { APP_STAGES, type AppStage, type Application } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, CompanyMark, Empty, NativeSelect, PageHeader, Segmented } from "@/components/ui/primitives";
import { approvalReviewHref } from "@/features/agent/review";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { AppCard, Column } from "@/components/applications/board";
import { CalendarWidget } from "@/components/dashboard/calendar";
import { RunView } from "@/components/agents/run-view";
import type { AgentRun } from "@/types";
import { tellPassed } from "@/features/backend/alerts";
import { ApplicationForm } from "@/components/applications/application-form";
import { useMoveMine } from "@/components/applications/use-move";
import { Sig } from "@/components/brand/sig";
import { appInfo, co } from "@/lib/lookup";
import { latestVersion } from "@/features/agent/engine";
import { JOBS } from "@/mocks/jobs";
import { applicationDeadline } from "@/features/application-status";
import { cn, fmtDate, fromNow } from "@/lib/utils";
import { toast } from "sonner";

export default function ApplicationsPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
function Inner() {
  const sp = useSearchParams();
  const { d, user, mine } = useUserData();
  const moveMine = useMoveMine();
  const move = useData((s) => s.moveApplication);
  const update = useData((s) => s.update);
  // 홈에서 단계(예: 면접 진행 = 서류 합격,면접 진행)를 눌러 들어오면 그 단계만 리스트로 보여 준다.
  const stageParam = sp.get("stage");
  const calendarView = sp.get("view") === "calendar";
  const listView = sp.get("view") === "list";
  // 휴대폰에서는 칸반이 한 칸씩만 보여서 리스트로 먼저 연다
  const [view, setView] = React.useState<"kanban" | "list" | "calendar">(() => calendarView ? "calendar" : (listView || stageParam || window.matchMedia("(max-width: 767px)").matches) ? "list" : "kanban");
  const [active, setActive] = React.useState<string | null>(null);
  const [run, setRun] = React.useState<AgentRun | null>(null);
  const [addOpen, setAddOpen] = React.useState(false);
  const [newJob, setNewJob] = React.useState(JOBS[0].id);
  const [filter, setFilter] = React.useState<string>(stageParam ?? "전체");
  React.useEffect(() => {
    setFilter(stageParam ?? "전체");
    if (calendarView) setView("calendar");
    else if (listView || stageParam) setView("list");
  }, [stageParam, calendarView, listView]);
  const inFilter = (a: Application) => filter === "전체" || filter.split(",").includes(a.stage);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const doMove = (id: string, stage: AppStage) => {
    if (mine) { const a = d.applications.find((x) => x.id === id); if (a) moveMine(a, stage); return; }
    const r = move(id, stage);
    if (!r) return;
    if (r.decision === "ACTION") { toast.success(`${stage} 단계로 이동했어요.`, { description: `${r.run.reason} 승인 요청에서 확인하세요.` }); setRun(r.run); if (stage === "서류 합격") void tellPassed(apps.find((a) => a.id === id)!, user.name); }
    else toast(`${stage} 단계로 이동했어요.`, { description: r.run.reason });
  };
  const onEnd = (e: DragEndEvent) => { setActive(null); if (e.over) doMove(String(e.active.id), e.over.id as AppStage); };
  const apps = d.applications;
  return (
    <div>
      <PageHeader title="지원 현황" desc={mine ? "지원할 공고와 지원한 공고를 단계별로 모아 두세요. 단계는 카드를 끌거나 골라서 바꿔요." : "카드의 단계 선택이나 드래그로 이동하세요. 필요한 준비 작업은 예제 이벤트로 기록돼요."}
        actions={<><Segmented value={view} onChange={setView} options={[{ value: "kanban", label: <><KanbanSquare />칸반</> }, { value: "list", label: <><List />리스트</> }, { value: "calendar", label: <><CalendarDays />캘린더</> }]} /><Button size="sm" onClick={() => setAddOpen(true)}><Plus />지원 건 추가</Button></>} />
      {mine && !apps.length && view !== "calendar" && <Card><Empty icon={<Sig mood="thinking" size={60} />} title="아직 넣은 지원 건이 없어요." desc="지원할 공고나 이미 지원한 공고를 넣으면 마감일과 면접, 결과까지 한곳에서 챙길 수 있어요." action={<div className="flex flex-wrap justify-center gap-2"><Button size="sm" onClick={() => setAddOpen(true)}><Plus />지원 건 추가</Button><Link href="/jobs" className={buttonVariants({ size: "sm", variant: "secondary" })}>공고 찾기</Link></div>} /></Card>}
      {view === "kanban" && (!mine || apps.length > 0) && (
        <DndContext sensors={sensors} onDragStart={(e: DragStartEvent) => setActive(String(e.active.id))} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
          {/* 휴대폰은 옆으로 밀어 보고, 넓은 화면은 열 단계를 두 줄로 놓아 한눈에 보인다 */}
          <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 scroll-thin md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:grid-cols-5">
            {APP_STAGES.map((s) => <Column key={s} stage={s} apps={apps.filter((a) => a.stage === s)} onMove={doMove} />)}
          </div>
          <DragOverlay>{active ? <AppCard a={apps.find((a) => a.id === active)!} overlay /> : null}</DragOverlay>
        </DndContext>
      )}
      {view === "list" && (!mine || apps.length > 0) && (
        <Card className="overflow-x-auto">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3"><span className="text-[13px] text-muted">단계</span><NativeSelect value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 w-[160px]" aria-label="지원 단계 필터"><option>전체</option>{filter.includes(",") && <option value={filter}>{filter.split(",").join(" · ")}</option>}{APP_STAGES.map((s) => <option key={s}>{s}</option>)}</NativeSelect></div>
          <div className="space-y-2 p-3 md:hidden">{apps.filter(inFilter).map((a) => <AppCard key={a.id} a={a} plain onMove={doMove} />)}</div>
          <table className="hidden w-full min-w-[860px] text-[13px] md:table">
            <thead><tr className="border-b border-border text-left text-[12px] text-muted">{["기업 · 직무", "단계", ...(mine ? ["마감"] : ["공고 버전", "마감", "AI 상태"]), "최근 업데이트", ""].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
            <tbody>{apps.filter(inFilter).map((a) => { const c = appInfo(a); return (
              <tr key={a.id} className="border-b border-border last:border-0 hover:bg-surface-2/40">
                <td className="px-4 py-3"><Link href={`/applications/${a.id}`} className="flex items-center gap-2.5"><CompanyMark name={c.name} color={c.color} size={28} className="rounded-[8px]" /><div><div className="font-semibold hover:text-primary">{c.name}</div><div className="text-[12px] text-muted">{c.title}</div></div></Link></td>
                <td className="px-4 py-3"><NativeSelect value={a.stage} onChange={(e) => doMove(a.id, e.target.value as AppStage)} className="h-8 w-[130px] text-[12px]" aria-label={`${c.title} 지원 단계 변경`}>{APP_STAGES.map((s) => <option key={s}>{s}</option>)}</NativeSelect></td>
                {!mine && <td className="num px-4 py-3">v{a.jobVersion}{(d.knownVersions[a.jobId] ?? 1) > a.jobVersion && <Badge size="sm" tone="warning" className="ml-1.5">최신 v{d.knownVersions[a.jobId]}</Badge>}</td>}
                <td className="px-4 py-3">{a.deadline && fmtDate(a.deadline)}<p className="text-xs text-muted">{applicationDeadline(a)}</p></td>
                {!mine && <td className="px-4 py-3"><Badge size="sm" tone={a.aiStatus === "최신" ? "success" : a.aiStatus === "확인 필요" ? "warning" : "primary"}>{a.aiStatus}</Badge></td>}
                <td className="px-4 py-3 text-muted">{fromNow(a.updatedAt)}</td>
                <td className="px-4 py-3 text-right"><Link href={`/applications/${a.id}`}><Button size="xs" variant="secondary">{mine ? "열기" : "작업 공간"}</Button></Link></td>
              </tr>
            ); })}</tbody>
          </table>
          {!apps.some(inFilter) && <p className="p-4 text-sm text-muted">이 단계의 지원 건이 없어요.</p>}
        </Card>
      )}
      {view === "calendar" && <Card className="min-w-0 p-3 sm:p-5"><CalendarWidget /></Card>}

      <Dialog open={!!run} onOpenChange={(o) => !o && setRun(null)}>
        <DialogContent title="관련 AI 작업을 준비했어요" desc="상태 변경 이벤트로 실행된 에이전트 기록이에요 (시뮬레이션)" size="lg" footer={<><Button variant="secondary" size="sm" onClick={() => setRun(null)}>닫기</Button>{run?.approvalId && <Link href={approvalReviewHref(run.approvalId)} className={buttonVariants({ size: "sm" })}>승인 요청 보기</Link>}</>}>
          {run && <RunView run={run} live speed={2} />}
        </DialogContent>
      </Dialog>
      {mine && <ApplicationForm open={addOpen} onClose={() => setAddOpen(false)} />}
      <Dialog open={addOpen && !mine} onOpenChange={setAddOpen}>
        <DialogContent title="지원 건 추가" desc="같은 기업의 다른 직무는 별도 지원 건으로 관리돼요." size="sm" footer={<Button size="sm" onClick={() => {
          if (d.applications.some((a) => a.jobId === newJob)) { toast.error("이미 등록된 지원 건이에요."); return; }
          const j = JOBS.find((x) => x.id === newJob)!; const now = new Date().toISOString();
          update((dd) => ({ applications: [{ id: `app-${dd.userId}-${j.id}`, userId: dd.userId, jobId: j.id, companyId: j.companyId, stage: "관심 기업", jobVersion: latestVersion(dd, j.id).version, createdAt: now, updatedAt: now, deadline: latestVersion(dd, j.id).deadline, starred: false, notes: "", history: [{ at: now, to: "관심 기업" }], aiStatus: "최신", hrMails: [] }, ...dd.applications] }));
          toast.success("지원 건과 작업 공간을 만들었어요."); setAddOpen(false);
        }}>추가</Button>}>
          <NativeSelect value={newJob} onChange={(e) => setNewJob(e.target.value)} aria-label="공고 선택">{JOBS.map((j) => <option key={j.id} value={j.id}>{co(j.companyId).name} · {j.title}</option>)}</NativeSelect>
        </DialogContent>
      </Dialog>
    </div>
  );
}
