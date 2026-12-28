"use client";
/** 지원 현황의 카드와 단계 칸. 화면(applications/page.tsx)과 기능 안내의 그림(tour/pictures.tsx)이 같이 쓴다 */
import Link from "next/link";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Clock, GripVertical, Sparkles, Star } from "lucide-react";
import { Badge, CompanyMark, NativeSelect } from "@/components/ui/primitives";
import { applicationDeadline } from "@/features/application-status";
import { co, job } from "@/lib/lookup";
import { cn, fmtDate, fromNow } from "@/lib/utils";
import { APP_STAGES, type AppStage, type Application } from "@/types";

const STAGE_DOT: Record<AppStage, string> = { "관심 기업": "bg-muted", "지원 준비": "bg-info", "지원 완료": "bg-primary", "서류 합격": "bg-primary", "면접 진행": "bg-warning", "최종 합격": "bg-success", "처우 협의": "bg-success", "입사 확정": "bg-success", 불합격: "bg-error", "지원 철회": "bg-muted" };

/** plain: 끌기 손잡이 없이 (휴대폰 리스트) */
export function AppCard({ a, overlay, plain, onMove }: { a: Application; overlay?: boolean; plain?: boolean; onMove?: (id: string, stage: AppStage) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: a.id });
  const c = co(a.companyId); const j = job(a.jobId);
  return (
    <div ref={setNodeRef} className={cn("rounded-[12px] border border-border bg-surface p-3 shadow-[var(--shadow-sm)] transition active:cursor-grabbing", isDragging && !overlay && "opacity-30", overlay && "rotate-2 shadow-pop")}>
      <div className="flex items-start gap-2.5">
        {!overlay && !plain && <button type="button" {...attributes} {...listeners} className="cursor-grab touch-none rounded p-1 text-muted active:cursor-grabbing" aria-label={`${j.title} 카드 끌기`}><GripVertical className="size-4" /></button>}
        <CompanyMark name={c.name} color={c.color} size={28} className="rounded-[8px]" />
        <div className="min-w-0 flex-1"><div className="flex items-center gap-1 text-[13px] font-semibold">{c.name}{a.starred && <Star className="size-3 fill-warning text-warning" />}</div><Link href={`/applications/${a.id}`} onPointerDown={(e) => e.stopPropagation()} className="block truncate text-[12px] text-fg-2 hover:text-primary">{j.title}</Link></div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Badge size="sm" tone={applicationDeadline(a) === "접수 마감" ? "neutral" : "outline"}><Clock />{fmtDate(a.deadline, "M/d")} · {applicationDeadline(a)}</Badge>
        {a.aiStatus !== "최신" && <Badge size="sm" tone={a.aiStatus === "확인 필요" ? "warning" : "primary"}><Sparkles />{a.aiStatus}</Badge>}
        <span className="ml-auto text-[11px] text-muted">{fromNow(a.updatedAt)}</span>
      </div>
      {onMove && <NativeSelect value={a.stage} onChange={e => onMove(a.id, e.target.value as AppStage)} className="mt-2 h-8 w-full text-xs" aria-label={`${j.title} 지원 단계 변경`}>
        {APP_STAGES.map(stage => <option key={stage}>{stage}</option>)}
      </NativeSelect>}
    </div>
  );
}

export function Column({ stage, apps, onMove }: { stage: AppStage; apps: Application[]; onMove: (id: string, stage: AppStage) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <div ref={setNodeRef} className={cn("flex w-[260px] min-w-0 shrink-0 flex-col rounded-[14px] md:w-auto border border-border bg-surface-2/60 transition", isOver && "border-primary bg-primary-surface/40")}>
      <div className="flex items-center gap-2 px-3 pt-3 pb-2"><span className={cn("size-2 rounded-full", STAGE_DOT[stage])} /><span className="text-[13px] font-semibold">{stage}</span><span className="num ml-auto text-[12px] text-muted">{apps.length}</span></div>
      <div className="flex min-h-[120px] flex-1 flex-col gap-2 px-2 pb-3">{apps.map((a) => <AppCard key={a.id} a={a} onMove={onMove} />)}{!apps.length && <div className="rounded-[10px] border border-dashed border-border py-6 text-center text-[12px] text-muted">여기로 끌어 놓기</div>}</div>
    </div>
  );
}
