"use client";
import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");
const plus = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const dayLabel = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short", timeZone: "UTC" });

/** 그 달의 칸. 일요일부터 시작하고, 다른 달 자리는 비운다 */
export function monthCells(month: string): (string | null)[] {
  const first = new Date(`${month}-01T00:00:00Z`);
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return [...Array<null>(first.getUTCDay()).fill(null), ...Array.from({ length: last }, (_, i) => `${month}-${pad(i + 1)}`)];
}
export function shiftMonth(month: string, by: number): string {
  const first = new Date(`${month}-01T00:00:00Z`);
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + by, 1)).toISOString().slice(0, 7);
}
/** 30분 간격 시각 목록 'HH:mm'. 말로 정한 13:10 같은 시각은 제자리에 끼워 넣어 그대로 고를 수 있게 한다 */
export function timeOptions(clock: string): string[] {
  const half = Array.from({ length: 48 }, (_, i) => `${pad(Math.floor(i / 2))}:${i % 2 ? "30" : "00"}`);
  return half.includes(clock) ? half : [...half, clock].sort();
}
/** '13:10' → '오후 1:10' */
export function clockLabel(clock: string): string {
  const [hour, minute] = clock.split(":").map(Number);
  return `${hour >= 12 ? "오후" : "오전"} ${hour % 12 || 12}:${pad(minute)}`;
}

const cell = "num inline-flex h-7 items-center justify-center rounded-[7px] text-[12px] transition disabled:opacity-30 disabled:pointer-events-none";
const on = "bg-primary font-semibold text-primary-fg";
const off = "text-fg-2 hover:bg-primary-surface hover:text-primary";

/** 날짜와 시각 고르기. value는 한국 시각 'YYYY-MM-DDTHH:mm' */
export function WhenPicker({ value, today, onChange, disabled }: { value: string; today: string; onChange: (value: string) => void; disabled?: boolean }) {
  const [open, setOpen] = React.useState<"날짜" | "시각" | null>(null);
  const [day, clock] = value.split("T");
  const [month, setMonth] = React.useState(day.slice(0, 7));
  const timeRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const setDay = (d: string) => { onChange(`${d}T${clock}`); setMonth(d.slice(0, 7)); setOpen(null); };
  const toggle = (which: "날짜" | "시각") => { setOpen(open === which ? null : which); setMonth(day.slice(0, 7)); };
  const field = (which: "날짜" | "시각") => cn("inline-flex h-9 items-center gap-1.5 rounded-[8px] border px-2.5 text-[13px] text-fg transition [&>svg]:size-3.5 [&>svg]:text-muted", open === which ? "border-primary bg-primary-surface/50" : "border-border bg-surface hover:border-primary/50");

  // 목록을 열면 지금 고른 시각이 가운데 보이게 하고, 바깥을 누르면 닫는다
  React.useEffect(() => {
    if (open !== "시각") return;
    const list = listRef.current;
    const now = list?.querySelector<HTMLElement>("[aria-selected=true]");
    if (list && now) {
      list.scrollTop = now.offsetTop - (list.clientHeight - now.offsetHeight) / 2;
      now.focus({ preventScroll: true });
      list.scrollIntoView({ block: "nearest" });
    }
    const away = (e: PointerEvent) => { if (!timeRef.current?.contains(e.target as Node)) setOpen(null); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const closeTime = () => { setOpen(null); timeRef.current?.querySelector("button")?.focus(); };
  const onTimeKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); closeTime(); return; }
    const step = e.key === "ArrowDown" ? "nextElementSibling" : e.key === "ArrowUp" ? "previousElementSibling" : null;
    if (!step) return;
    e.preventDefault();
    (document.activeElement?.[step] as HTMLElement | null)?.focus();
  };

  return (
    <div className="mt-1">
      <div className="grid grid-cols-[1.25fr_1fr] gap-1.5">
        <button type="button" disabled={disabled} aria-expanded={open === "날짜"} aria-label={`날짜 ${dayLabel.format(new Date(`${day}T00:00:00Z`))}`} onClick={() => toggle("날짜")} className={field("날짜")}><CalendarDays />{dayLabel.format(new Date(`${day}T00:00:00Z`))}</button>
        <div ref={timeRef} className="relative">
          <button type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open === "시각"} aria-label={`시각 ${clockLabel(clock)}`} onClick={() => toggle("시각")} className={cn(field("시각"), "w-full")}><Clock />{clockLabel(clock)}</button>
          {open === "시각" && (
            <div ref={listRef} role="listbox" aria-label="시각 고르기" onKeyDown={onTimeKey} className="absolute inset-x-0 top-full z-10 mt-1 max-h-[178px] overflow-y-auto overscroll-contain rounded-[10px] border border-border bg-surface p-1 shadow-pop scroll-thin">
              {timeOptions(clock).map((t) => <button key={t} type="button" role="option" aria-selected={t === clock} onClick={() => { onChange(`${day}T${t}`); closeTime(); }} className={cn("num block h-[34px] w-full rounded-[7px] px-2.5 text-left text-[13px] outline-none transition", t === clock ? "bg-primary-surface font-semibold text-primary" : "text-fg-2 hover:bg-surface-2 focus:bg-surface-2")}>{clockLabel(t)}</button>)}
            </div>
          )}
        </div>
      </div>

      {open === "날짜" && (
        <div className="mt-1.5 rounded-[10px] border border-border p-2.5">
          <div className="mb-2 grid grid-cols-3 gap-1.5">
            {["오늘", "내일", "모레"].map((name, i) => <button key={name} type="button" onClick={() => setDay(plus(today, i))} className={cn("h-7 rounded-full border text-[12px]", day === plus(today, i) ? "border-primary bg-primary-surface font-medium text-primary" : "border-border text-fg-2 hover:border-primary/50")}>{name}</button>)}
          </div>
          <div className="mb-1 flex items-center justify-between">
            <button type="button" aria-label="이전 달" disabled={month <= today.slice(0, 7)} onClick={() => setMonth(shiftMonth(month, -1))} className="rounded-[6px] p-1 text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30"><ChevronLeft className="size-4" /></button>
            <span className="text-[12.5px] font-semibold text-fg">{Number(month.slice(0, 4))}년 {Number(month.slice(5))}월</span>
            <button type="button" aria-label="다음 달" onClick={() => setMonth(shiftMonth(month, 1))} className="rounded-[6px] p-1 text-muted hover:bg-surface-2 hover:text-fg"><ChevronRight className="size-4" /></button>
          </div>
          <div className="grid grid-cols-7 gap-y-0.5 text-center">
            {[..."일월화수목금토"].map((w) => <span key={w} className="pb-1 text-[11px] text-muted">{w}</span>)}
            {monthCells(month).map((d, i) => d
              ? <button key={d} type="button" aria-label={dayLabel.format(new Date(`${d}T00:00:00Z`))} aria-pressed={d === day} disabled={d < today} onClick={() => setDay(d)} className={cn(cell, d === day ? on : off, d === today && d !== day && "font-semibold text-primary")}>{Number(d.slice(8))}</button>
              : <span key={`빈칸${i}`} />)}
          </div>
        </div>
      )}
    </div>
  );
}
