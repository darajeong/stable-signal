"use client";
import * as React from "react";
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import type { CalendarEvent, CalendarKind } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect, Segmented, Textarea } from "@/components/ui/primitives";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { cn, uid } from "@/lib/utils";
import { toast } from "sonner";

export const KIND_STYLE: Record<CalendarKind, string> = {
  마감: "bg-error-surface text-error",
  면접: "bg-primary-surface text-primary",
  과제: "bg-warning-surface text-warning",
  처우: "bg-success-surface text-success",
  입사: "bg-info-surface text-info",
};

export function CalendarWidget({ initialView = "month", compact }: { initialView?: "month" | "week"; compact?: boolean }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [view, setView] = React.useState<"month" | "week">(initialView);
  const [cursor, setCursor] = React.useState(new Date());
  const [edit, setEdit] = React.useState<CalendarEvent | null>(null);
  const events = d.calendar;

  const start = view === "month" ? startOfWeek(startOfMonth(cursor), { weekStartsOn: 0 }) : startOfWeek(cursor, { weekStartsOn: 0 });
  const end = view === "month" ? endOfWeek(endOfMonth(cursor), { weekStartsOn: 0 }) : endOfWeek(cursor, { weekStartsOn: 0 });
  const days: Date[] = [];
  for (let x = start; x <= end; x = addDays(x, 1)) days.push(x);

  const save = (e: CalendarEvent) => {
    update((dd) => ({ calendar: dd.calendar.some((c) => c.id === e.id) ? dd.calendar.map((c) => (c.id === e.id ? e : c)) : [...dd.calendar, e] }));
    toast.success("일정을 저장했어요.");
    setEdit(null);
  };
  const remove = (id: string) => { update((dd) => ({ calendar: dd.calendar.filter((c) => c.id !== id) })); toast("일정을 삭제했어요."); setEdit(null); };
  const blank = (date: Date): CalendarEvent => ({ id: uid("cal"), userId: d.userId, title: "", date: format(date, "yyyy-MM-dd"), kind: "면접", time: "10:00" });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => setCursor(view === "month" ? addMonths(cursor, -1) : addDays(cursor, -7))} aria-label="이전"><ChevronLeft /></Button>
          <div className="num min-w-[110px] text-center text-[14px] font-semibold">{format(cursor, view === "month" ? "yyyy년 M월" : "M월 d일 주", { locale: ko })}</div>
          <Button variant="ghost" size="icon-sm" onClick={() => setCursor(view === "month" ? addMonths(cursor, 1) : addDays(cursor, 7))} aria-label="다음"><ChevronRight /></Button>
          <Button variant="ghost" size="xs" onClick={() => setCursor(new Date())}>오늘</Button>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Segmented size="sm" value={view} onChange={setView} options={[{ value: "month", label: "월간" }, { value: "week", label: "주간" }]} />
          <Button size="xs" variant="secondary" onClick={() => setEdit(blank(new Date()))}><Plus />일정 등록</Button>
        </div>
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-[12px] border border-border">
        {["일", "월", "화", "수", "목", "금", "토"].map((w, i) => <div key={w} className={cn("border-b border-border bg-surface-2 py-1.5 text-center text-[11px] font-medium text-muted", i === 0 && "text-error/80")}>{w}</div>)}
        {days.map((day) => {
          const evs = events.filter((e) => isSameDay(parseISO(e.date), day));
          const today = isSameDay(day, new Date());
          return (
            <div key={day.toISOString()} onDoubleClick={() => setEdit(blank(day))} className={cn("group relative border-r border-b border-border p-1.5 [&:nth-child(7n)]:border-r-0", view === "week" ? "min-h-[140px]" : compact ? "min-h-[72px]" : "min-h-[92px]", view === "month" && !isSameMonth(day, cursor) && "bg-surface-2/50 text-muted")}>
              <div className="flex items-center justify-between">
                <span className={cn("num inline-flex size-6 items-center justify-center rounded-full text-[12px]", today && "bg-primary font-semibold text-primary-fg")}>{format(day, "d")}</span>
                <button onClick={() => setEdit(blank(day))} className="opacity-0 transition group-hover:opacity-100" aria-label="이 날짜에 일정 추가"><Plus className="size-3.5 text-muted" /></button>
              </div>
              <div className="mt-1 space-y-1">
                {evs.slice(0, view === "week" ? 6 : 2).map((e) => (
                  <button key={e.id} onClick={() => setEdit(e)} className={cn("block w-full truncate rounded-[5px] px-1.5 py-0.5 text-left text-[11px] font-medium", KIND_STYLE[e.kind])} title={e.title}>
                    {e.time && <span className="num mr-1 opacity-75">{e.time}</span>}{e.title}
                  </button>
                ))}
                {evs.length > (view === "week" ? 6 : 2) && <div className="px-1 text-[10px] text-muted">+{evs.length - 2}개</div>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-3">
        {(Object.keys(KIND_STYLE) as CalendarKind[]).map((k) => <span key={k} className="inline-flex items-center gap-1.5 text-[11px] text-muted"><span className={cn("size-2 rounded-full", KIND_STYLE[k].split(" ")[0])} style={{ filter: "saturate(3)" }} />{k}</span>)}
      </div>
      <EventDialog ev={edit} onClose={() => setEdit(null)} onSave={save} onDelete={remove} isNew={!!edit && !events.some((e) => e.id === edit.id)} />
    </div>
  );
}

function EventDialog({ ev, onClose, onSave, onDelete, isNew }: { ev: CalendarEvent | null; onClose: () => void; onSave: (e: CalendarEvent) => void; onDelete: (id: string) => void; isNew: boolean }) {
  const [f, setF] = React.useState<CalendarEvent | null>(ev);
  React.useEffect(() => setF(ev), [ev]);
  if (!f) return null;
  return (
    <Dialog open={!!ev} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={isNew ? "일정 등록" : "일정 수정"} size="sm" footer={<>
        {!isNew && <Button variant="danger-soft" size="sm" className="mr-auto" onClick={() => onDelete(f.id)}><Trash2 />삭제</Button>}
        <Button variant="secondary" size="sm" onClick={onClose}>취소</Button>
        <Button size="sm" onClick={() => { if (!f.title.trim()) { toast.error("일정 제목을 입력해 주세요."); return; } onSave(f); }}>저장</Button>
      </>}>
        <div className="space-y-4">
          <div><Label htmlFor="ev-title">제목</Label><Input id="ev-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="예: 네이버 1차 면접" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="ev-date">날짜</Label><Input id="ev-date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
            <div><Label htmlFor="ev-time">시간</Label><Input id="ev-time" type="time" value={f.time ?? ""} onChange={(e) => setF({ ...f, time: e.target.value })} /></div>
          </div>
          <div><Label htmlFor="ev-kind">유형</Label>
            <NativeSelect id="ev-kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as CalendarKind })}>
              <option value="마감">지원 마감</option><option value="면접">면접</option><option value="과제">과제 제출</option><option value="처우">처우 협의</option><option value="입사">입사 예정</option>
            </NativeSelect>
          </div>
          <div><Label htmlFor="ev-memo">메모</Label><Textarea id="ev-memo" rows={3} value={f.memo ?? ""} onChange={(e) => setF({ ...f, memo: e.target.value })} /></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
