"use client";
/**
 * 직접 입력도 되고, 목록에서 고를 수도 있는 칸 (회사명·직무).
 * 칸을 누르면 후보가 펼쳐지고, 글자를 치면 거른다. 목록에 없으면 친 그대로 쓴다.
 */
import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ComboOption { value: string; label: string; hint?: string }

export function ComboInput({ id, value, onChange, onPick, options, placeholder, className }: {
  id?: string;
  value: string;
  /** 직접 칠 때 */
  onChange: (text: string) => void;
  /** 목록에서 고를 때 */
  onPick: (o: ComboOption) => void;
  options: ComboOption[];
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState(false);
  const q = value.trim().toLowerCase();
  const shown = (typed && q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options).slice(0, 12);
  const listId = `${id ?? "combo"}-list`;
  return (
    <div className={cn("relative", className)}>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onFocus={() => { setOpen(true); setTyped(false); }}
        onBlur={() => setOpen(false)}
        onChange={(e) => { onChange(e.target.value); setTyped(true); setOpen(true); }}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        className="h-11 w-full rounded-[10px] border border-border bg-surface pr-9 pl-3.5 text-[14px] outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15"
      />
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
      {open && (
        <ul id={listId} role="listbox" className="absolute top-full right-0 left-0 z-30 mt-1 max-h-[280px] overflow-auto rounded-[10px] border border-border bg-surface p-1 shadow-pop">
          {shown.map((o) => (
            <li key={o.value} role="option" aria-selected={o.label === value}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); onPick(o); setOpen(false); }} className={cn("flex w-full items-center gap-2 rounded-[7px] px-2.5 py-2 text-left text-[13px] hover:bg-surface-2", o.label === value && "bg-primary-surface/60")}>
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.hint && <span className="shrink-0 text-[11px] text-muted">{o.hint}</span>}
              </button>
            </li>
          ))}
          {value.trim() && !options.some((o) => o.label === value.trim()) && (
            <li className="px-2.5 py-2 text-[12px] text-muted">목록에 없으면 &lsquo;{value.trim()}&rsquo; 그대로 써요.</li>
          )}
          {!shown.length && !value.trim() && <li className="px-2.5 py-2 text-[12px] text-muted">직접 입력해 주세요.</li>}
        </ul>
      )}
    </div>
  );
}
