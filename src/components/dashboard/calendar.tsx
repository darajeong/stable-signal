"use client";
import Link from "next/link";
import { co, job } from "@/lib/lookup";
import { calendarConflicts, sortCalendar, upcomingCalendar } from "@/features/agent/calendar";
import { seoulDay } from "@/lib/schedule";
import { seoulDisplayDate } from "@/lib/utils";
import * as React from "react";
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarPlus, ChevronLeft, ChevronRight, ExternalLink, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import type { CalendarEvent, CalendarKind } from "@/types";
import { removeFromGoogle, saveToGoogle, useGoogleCalendar, type GoogleItem } from "@/features/backend/google-calendar";
import { useData, useUserData } from "@/stores/data";
import { Button, buttonVariants } from "@/components/ui/button";
import { Callout, Input, NativeSelect, Segmented, Textarea } from "@/components/ui/primitives";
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

type Shown = CalendarEvent | GoogleItem;
const styleOf = (item: Shown) => (item.kind === "구글" ? "bg-surface-3 text-fg-2" : KIND_STYLE[item.kind]);
const why = (error: unknown) => ({ description: error instanceof Error ? error.message : undefined });

/** oneScreen: 넓은 홈 화면에서 스크롤 없이 보이게 칸을 낮추고, 아래 목록은 날짜를 눌렀을 때만 보인다 */
export function CalendarWidget({ initialView = "month", compact, oneScreen }: { initialView?: "month" | "week"; compact?: boolean; oneScreen?: boolean }) {
  const { d } = useUserData();
  const update = useData(s => s.update);
  const agendaId = React.useId();
  const [view, setView] = React.useState<"month" | "week">(initialView);
  const [cursor, setCursor] = React.useState(() => seoulDisplayDate());
  const [edit, setEdit] = React.useState<CalendarEvent>();
  const [detail, setDetail] = React.useState<string>();
  const today = seoulDay();
  const selected = format(cursor, "yyyy-MM-dd");
  const start = startOfWeek(view === "month" ? startOfMonth(cursor) : cursor, { weekStartsOn: 0 });
  const end = endOfWeek(view === "month" ? endOfMonth(cursor) : cursor, { weekStartsOn: 0 });
  const days: Date[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  // '다가오는 일정'이 다음 달로 넘어가도 보이게, 오늘을 보고 있으면 7일 뒤까지 함께 읽는다
  const week = format(addDays(parseISO(today), 7), "yyyy-MM-dd");
  const [from, last] = [format(start, "yyyy-MM-dd"), format(end, "yyyy-MM-dd")];
  const google = useGoogleCalendar(from, from <= today && today <= last && week > last ? week : last);
  const mine = d.calendar.filter(event => event.userId === d.userId);
  const events = sortCalendar<Shown>([...mine, ...google.items]);
  const event = events.find(item => item.id === detail);
  // 여러 날 이어지는 구글 일정은 목록에 한 번만
  const once = (item: Shown) => item.id.replace(/:\d{4}-\d\d-\d\d$/, "");
  const upcoming = upcomingCalendar(events, today).filter((item, i, all) => all.findIndex(other => once(other) === once(item)) === i);
  const agenda = events.filter(item => item.date === selected);
  const collisions = new Map(events.map(item => [item.id, calendarConflicts(item, events)]));

  const blank = (): CalendarEvent => ({ id: uid("cal"), userId: d.userId, title: "", date: selected, kind: "면접", time: "10:00", durationMinutes: 60 });
  const toGoogle = async (item: CalendarEvent) => {
    try {
      const googleId = await saveToGoogle(item);
      update(current => ({ calendar: current.calendar.map(existing => existing.id === item.id ? { ...existing, googleId } : existing) }));
      await google.load();
      toast.success(item.googleId ? "구글 캘린더에서도 바꿨어요." : "구글 캘린더에도 넣었어요.");
    } catch (error) { toast.error("구글 캘린더에는 반영하지 못했어요.", why(error)); }
  };
  const save = (item: CalendarEvent, share: boolean) => {
    update(current => ({
      calendar: current.calendar.some(existing => existing.id === item.id)
        ? current.calendar.map(existing => existing.id === item.id ? item : existing)
        : [...current.calendar, item],
    }));
    setCursor(parseISO(item.date));
    setEdit(undefined);
    setDetail(item.id);
    toast.success("일정을 저장했어요.");
    if (share) void toGoogle(item);
  };

  const move = (direction: number) => setCursor(current => view === "month" ? addMonths(current, direction) : addDays(current, direction * 7));
  const show = (item: Shown) => { setCursor(parseISO(item.date)); setDetail(item.id); };
  const renderRow = (item: Shown, showDate: boolean) => (
    <li key={item.id}>
      <button type="button" onClick={() => show(item)} className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-2 py-2 text-left hover:bg-surface-2">
        <span className="shrink-0 text-xs text-muted">{showDate && format(parseISO(item.date), "M/d", { locale: ko }) + " · "}{item.time || (item.kind === "구글" ? "하루 종일" : "시간 미정")}</span>
        <span className={cn("rounded px-1.5 py-0.5 text-xs", styleOf(item))}>{item.kind}</span>
        <span className="min-w-0 flex-1 break-words text-sm font-medium">{item.title}</span>
        {!!collisions.get(item.id)?.length && <span className="shrink-0 text-xs text-warning">시간 겹침</span>}
      </button>
    </li>
  );

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => move(-1)} aria-label="이전 기간"><ChevronLeft /></Button>
          <div aria-live="polite" className="num text-center text-sm font-semibold">
            {view === "month" ? format(cursor, "yyyy년 M월", { locale: ko }) : `${format(start, "M/d")}–${format(end, "M/d")}`}
          </div>
          <Button variant="ghost" size="icon-sm" onClick={() => move(1)} aria-label="다음 기간"><ChevronRight /></Button>
          <Button variant="ghost" size="xs" onClick={() => setCursor(seoulDisplayDate())}>오늘</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented size="sm" value={view} onChange={setView} options={[{ value: "month", label: "월간" }, { value: "week", label: "주간" }]} />
          {google.can && <Button size="xs" variant="secondary" onClick={() => google.connect().catch(error => toast.error("구글 연결을 시작하지 못했어요.", why(error)))}><CalendarPlus />구글 연결</Button>}
          {google.on && <Button size="xs" variant="secondary" aria-pressed={!google.hidden} title={google.hidden ? "구글 일정 보이기" : "구글 일정 감추기"} onClick={google.toggle}>{google.hidden ? <EyeOff /> : <Eye />}구글 일정</Button>}
          <Button size="xs" variant="secondary" onClick={() => setEdit(blank())}><Plus />일정 등록</Button>
        </div>
      </div>
      {google.failed && <p className="mb-2 text-right text-xs text-warning">구글 일정을 불러오지 못했어요. <button type="button" className="font-medium underline" onClick={() => void google.load()}>다시 불러오기</button></p>}
      <div aria-label="캘린더 날짜" className="grid grid-cols-7 overflow-hidden rounded-xl border border-border">
        {["일", "월", "화", "수", "목", "금", "토"].map(name => <div key={name} className="border-b border-border bg-surface-2 py-1.5 text-center text-xs text-muted">{name}</div>)}
        {days.map(day => {
          const date = format(day, "yyyy-MM-dd");
          const items = events.filter(item => item.date === date);
          const limit = view === "week" ? 4 : 2;
          return (
            <div key={date} className={cn("min-w-0 border-b border-r border-border p-0.5 sm:p-1", oneScreen ? "sm:min-h-16 xl:min-h-16" : compact ? "sm:min-h-16 xl:min-h-[5.5rem]" : "sm:min-h-20",
              !isSameMonth(day, cursor) && view === "month" && "bg-surface-2/40 text-muted")}>
              <button type="button" aria-pressed={date === selected} aria-current={date === today ? "date" : undefined}
                aria-label={`${format(day, "M월 d일")} 일정 ${items.length}건`}
                onClick={() => setCursor(day)}
                className={cn("flex min-h-9 w-full min-w-0 flex-col items-center justify-center rounded-md text-xs hover:bg-surface-2 sm:min-h-7", oneScreen && "xl:min-h-6",
                  date === selected && "bg-primary-surface font-semibold text-primary")}>
                {format(day, "d")}
                {!!items.length && <span className="size-1 rounded-full bg-primary sm:hidden" aria-hidden="true" />}
              </button>
              <div className="hidden space-y-0.5 sm:block">
                {items.slice(0, limit).map(item => (
                  <button key={item.id} onClick={() => show(item)} title={item.title}
                    className={cn("block w-full truncate rounded px-1 py-0.5 text-left text-[11px]", styleOf(item))}>
                    {item.time && <span className="mr-1">{item.time}</span>}{item.title}
                  </button>
                ))}
                {items.length > limit && <button onClick={() => { setCursor(day); window.setTimeout(() => document.getElementById(agendaId)?.scrollIntoView({ block: "nearest" })); }} className="px-1 text-xs text-primary">+{items.length - limit}개</button>}
              </div>
            </div>
          );
        })}
      </div>
      {/* 홈에서는 오늘 일정이 없으면 빈 칸을 보여 주지 않는다. 다른 날짜를 누르면 나온다 */}
      {(!compact || agenda.length > 0 || selected !== today) && <section id={agendaId} aria-label="선택한 날짜 일정" className="mt-4 rounded-lg bg-surface-2/50 p-3">
        <h3 className="text-sm font-semibold">{format(cursor, "M월 d일 EEEE", { locale: ko })} 일정</h3>
        {agenda.length ? <ul className="mt-1">{agenda.map(item => renderRow(item, false))}</ul>
          : <p className="mt-1 text-xs text-muted">선택한 날짜에 등록된 일정이 없어요.</p>}
      </section>}
      <section aria-label="다가오는 일정" className={cn("mt-4 border-t border-border pt-3", oneScreen && "xl:hidden")}>
        <h3 className="text-sm font-semibold">다가오는 일정 <span className="font-normal text-muted">· 오늘부터 7일 뒤까지</span></h3>
        {upcoming.length ? <ul className="mt-1">{upcoming.map(item => renderRow(item, true))}</ul>
          : <p className="mt-1 text-xs text-muted">다가오는 일정이 없어요.</p>}
      </section>
      {edit ? <EventDialog key={edit.id} ev={edit} events={events} google={google.on} isNew={!mine.some(item => item.id === edit.id)}
        onClose={() => setEdit(undefined)} onSave={save} onDelete={id => {
          update(current => ({ calendar: current.calendar.filter(item => item.id !== id) }));
          setEdit(undefined);
          setDetail(undefined);
          toast.success("일정을 삭제했어요.");
          if (google.on && edit.googleId) removeFromGoogle(edit.googleId).then(google.load, error => toast.error("구글 캘린더에서는 지우지 못했어요. 구글에서 직접 지워 주세요.", why(error)));
        }} /> : event && (
        <Dialog open onOpenChange={open => { if (!open) setDetail(undefined); }}>
          <DialogContent title={event.title} desc="일정 상세" size="sm" footer={<>
            <Button variant="secondary" size="sm" onClick={() => setDetail(undefined)}>닫기</Button>
            {event.kind === "구글" ? event.link.startsWith("https://www.google.com/calendar/") && <a href={event.link} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}><ExternalLink />구글에서 열기</a> : <>
              {google.on && !event.googleId && <Button variant="secondary" size="sm" onClick={() => { setDetail(undefined); void toGoogle(event); }}><CalendarPlus />구글에 넣기</Button>}
              <Button size="sm" onClick={() => setEdit(event)}>일정 수정</Button>
            </>}
          </>}>
            <p className="text-sm">{format(parseISO(event.date), "yyyy년 M월 d일 EEEE", { locale: ko })} · {event.time || (event.kind === "구글" ? "하루 종일" : "시간 미정")}</p>
            <p className="mt-1 text-sm text-muted">{event.kind === "구글" ? "내 구글 캘린더" : event.kind}{event.kind !== "구글" && event.googleId && " · 구글 캘린더에도 있어요"}{event.durationMinutes && event.time ? ` · ${event.durationMinutes}분` : ""}</p>
            {event.memo && <p className="mt-3 whitespace-pre-wrap break-words text-sm">{event.memo}</p>}
            {!!collisions.get(event.id)?.length && <Callout className="mt-3" tone="warning" title="시간이 겹치는 일정이 있어요">{collisions.get(event.id)?.map(item => item.title).join(" · ")}</Callout>}
            {event.applicationId && <Link href={`/applications/${event.applicationId}`} className="mt-3 inline-block text-sm text-primary hover:underline">연결된 지원 건 열기</Link>}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function EventDialog({ ev, events, google, onClose, onSave, onDelete, isNew }: {
  ev: CalendarEvent; events: Shown[]; google: boolean; onClose: () => void;
  onSave: (event: CalendarEvent, share: boolean) => void; onDelete: (id: string) => void; isNew: boolean;
}) {
  const { d } = useUserData();
  const [f, setF] = React.useState(ev);
  const [share, setShare] = React.useState(isNew || !!ev.googleId);
  const applications = d.applications.filter((app) => app.userId === d.userId && (app.id === f.applicationId || !["불합격", "지원 철회", "입사 확정"].includes(app.stage)));
  const formId = React.useId();
  const conflicts = calendarConflicts(f, events);
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent title={isNew ? "일정 등록" : "일정 수정"} desc="날짜와 시간은 한국 시간 기준이에요." size="sm" footer={<>
        {!isNew && <Button variant="danger-soft" size="sm" className="mr-auto" onClick={() => onDelete(f.id)}><Trash2 />삭제</Button>}
        <Button variant="secondary" size="sm" onClick={onClose}>취소</Button>
        <Button size="sm" form={formId} type="submit">{conflicts.length ? "겹쳐도 저장" : "저장"}</Button>
      </>}>
        <form id={formId} className="space-y-4" onSubmit={event => {
          event.preventDefault();
          if (!f.title.trim()) { toast.error("일정 제목을 입력해 주세요."); return; }
          onSave({ ...f, title: f.title.trim(), durationMinutes: f.time ? f.durationMinutes : undefined }, google && share);
        }}>
          <label className="block text-sm font-medium">제목<Input className="mt-1" required value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            <label className="min-w-0 text-sm font-medium">날짜<Input className="mt-1 w-full min-w-0" type="date" required value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
            <label className="min-w-0 text-sm font-medium">시간<Input className="mt-1 w-full min-w-0" type="time" value={f.time ?? ""} onChange={e => setF({ ...f, time: e.target.value })} /></label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium">유형<NativeSelect className="mt-1 w-full" value={f.kind}
              onChange={e => setF({ ...f, kind: e.target.value as CalendarKind, durationMinutes: e.target.value === "면접" ? f.durationMinutes ?? 60 : undefined })}>
              {(Object.keys(KIND_STYLE) as CalendarKind[]).map(kind => <option key={kind}>{kind}</option>)}
            </NativeSelect></label>
            <label className="text-sm font-medium">소요 시간(분)<Input className="mt-1" type="number" min={1} max={1440} disabled={!f.time} value={f.durationMinutes ?? ""}
              onChange={e => setF({ ...f, durationMinutes: e.target.value ? Number(e.target.value) : undefined })} /></label>
          </div>
          {(f.kind === "면접" || f.kind === "입사") && <label className="block text-sm font-medium">연결할 지원 공고<NativeSelect className="mt-1 w-full" value={f.applicationId ?? ""} onChange={(event) => setF({ ...f, applicationId: event.target.value || undefined })}><option value="">연결하지 않음</option>{applications.map((app) => <option key={app.id} value={app.id}>{co(app.companyId)?.name ?? app.companyId} · {job(app.jobId)?.title ?? app.jobId}</option>)}</NativeSelect></label>}
          <label className="block text-sm font-medium">메모<Textarea className="mt-1" rows={3} value={f.memo ?? ""} onChange={e => setF({ ...f, memo: e.target.value })} /></label>
          {google && (ev.googleId ? <p className="text-xs text-muted">구글 캘린더에도 있는 일정이에요. 고치거나 삭제하면 구글에서도 똑같이 바뀌어요.</p>
            : <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={share} onChange={e => setShare(e.target.checked)} className="size-4 accent-[var(--primary)]" />내 구글 캘린더에도 넣기</label>)}
          {!!conflicts.length && <Callout tone="warning" title="시간이 겹치는 일정이 있어요">{conflicts.map(item => item.title).join(" · ")}</Callout>}
        </form>
      </DialogContent>
    </Dialog>
  );
}
