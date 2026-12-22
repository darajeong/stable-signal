"use client";
import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");
const plus = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const dayLabel = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short", timeZone: "UTC" });
const MINUTES = [0, 10, 20, 30, 40, 50];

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
/** 오전·오후와 1~12시 → 0~23시 */
export const to24 = (hour: number, pm: boolean) => (hour % 12) + (pm ? 12 : 0);

const cell = "num inline-flex h-7 items-center justify-center rounded-[7px] text-[12px] transition disabled:opacity-30 disabled:pointer-events-none";
const on = "bg-primary font-semibold text-primary-fg";
const off = "text-fg-2 hover:bg-primary-surface hover:text-primary";

/** 날짜와 시각 고르기. value는 한국 시각 'YYYY-MM-DDTHH:mm' */
export function WhenPicker({ value, today, onChange, disabled }: { value: string; today: string; onChange: (value: string) => void; disabled?: boolean }) {
  const [open, setOpen] = React.useState<"날짜" | "시각" | null>(null);
  const [day, clock] = value.split("T");
  const [hour, minute] = clock.split(":").map(Number);
  const [month, setMonth] = React.useState(day.slice(0, 7));
  const pm = hour >= 12;
  const setTime = (h: number, m: number) => onChange(`${day}T${pad(h)}:${pad(m)}`);
  const setDay = (d: string) => { onChange(`${d}T${clock}`); setMonth(d.slice(0, 7)); setOpen(null); };
  const toggle = (which: "날짜" | "시각") => { setOpen(open === which ? null : which); setMonth(day.slice(0, 7)); };
  const field = (which: "날짜" | "시각") => cn("inline-flex h-9 items-center gap-1.5 rounded-[8px] border px-2.5 text-[13px] text-fg transition [&>svg]:size-3.5 [&>svg]:text-muted", open === which ? "border-primary bg-primary-surface/50" : "border-border bg-surface hover:border-primary/50");

  return (
    <div className="mt-1">
      <div className="grid grid-cols-[1.25fr_1fr] gap-1.5">
        <button type="button" disabled={disabled} aria-expanded={open === "날짜"} aria-label={`날짜 ${dayLabel.format(new Date(`${day}T00:00:00Z`))}`} onClick={() => toggle("날짜")} className={field("날짜")}><CalendarDays />{dayLabel.format(new Date(`${day}T00:00:00Z`))}</button>
        <button type="button" disabled={disabled} aria-expanded={open === "시각"} aria-label={`시각 ${pm ? "오후" : "오전"} ${hour % 12 || 12}시 ${minute}분`} onClick={() => toggle("시각")} className={field("시각")}><Clock />{pm ? "오후" : "오전"} {hour % 12 || 12}:{pad(minute)}</button>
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

      {open === "시각" && (
        <div className="mt-1.5 rounded-[10px] border border-border p-2.5">
          <div className="grid grid-cols-2 gap-0.5 rounded-[8px] bg-surface-2 p-0.5">
            {[false, true].map((x) => <button key={String(x)} type="button" aria-pressed={pm === x} onClick={() => setTime(to24(hour, x), minute)} className={cn("h-7 rounded-[6px] text-[12px]", pm === x ? "bg-surface font-semibold text-primary shadow-sm" : "text-muted hover:text-fg")}>{x ? "오후" : "오전"}</button>)}
          </div>
          <div className="mt-2 text-[11px] text-muted">시</div>
          <div className="mt-0.5 grid grid-cols-6 gap-0.5">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => <button key={h} type="button" aria-label={`${h}시`} aria-pressed={(hour % 12 || 12) === h} onClick={() => setTime(to24(h, pm), minute)} className={cn(cell, (hour % 12 || 12) === h ? on : off)}>{h}</button>)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-muted">분
            <label className="inline-flex items-center gap-1">직접 입력
              <input inputMode="numeric" aria-label="분 직접 입력" value={pad(minute)} onFocus={(e) => e.target.select()} onChange={(e) => { const m = Number(e.target.value.replace(/\D/g, "").slice(-2)); if (m < 60) setTime(hour, m); }} className="num h-6 w-9 rounded-[6px] border border-border bg-surface text-center text-[12px] text-fg outline-none focus:border-primary" />
            </label>
          </div>
          <div className="mt-0.5 grid grid-cols-6 gap-0.5">
            {MINUTES.map((m) => <button key={m} type="button" aria-label={`${m}분`} aria-pressed={minute === m} onClick={() => { setTime(hour, m); setOpen(null); }} className={cn(cell, minute === m ? on : off)}>{pad(m)}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}
