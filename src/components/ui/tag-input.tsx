"use client";
import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export function TagInput({ value, onChange, placeholder = "입력 후 Enter", suggestions = [], limit = 8, className, id }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; suggestions?: string[]; /** 아래에 보여 줄 추천 수 */ limit?: number; className?: string; id?: string }) {
  const [text, setText] = React.useState("");
  const add = (t: string) => { const v = t.trim(); if (v && !value.includes(v)) onChange([...value, v]); setText(""); };
  const rest = suggestions.filter((s) => !value.includes(s)).slice(0, limit);
  return (
    <div className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-[10px] border border-border bg-surface px-2 py-1.5 focus-within:border-primary focus-within:ring-4 focus-within:ring-[var(--ring)]">
        {value.map((v) => <span key={v} className="inline-flex h-7 items-center gap-1 rounded-[7px] bg-surface-2 pr-1 pl-2.5 text-[13px]">{v}<button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="rounded p-0.5 text-muted hover:text-fg" aria-label={`${v} 삭제`}><X className="size-3" /></button></span>)}
        <input id={id} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === ",") && !e.nativeEvent.isComposing) { e.preventDefault(); add(text); } else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1)); }} onBlur={() => text && add(text)} placeholder={value.length ? "" : placeholder} className="h-7 min-w-[120px] flex-1 bg-transparent px-1 text-[14px] outline-none placeholder:text-muted" />
      </div>
      {rest.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1">{rest.map((s) => <button type="button" key={s} onClick={() => add(s)} className={cn("rounded-full border border-dashed border-border px-2 py-0.5 text-[11px] text-muted hover:border-primary hover:text-primary")}>+ {s}</button>)}</div>}
    </div>
  );
}
