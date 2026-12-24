"use client";
/**
 * 관심 기업 고르기: 회사 이름을 검색해서 추가하고, 목록에 없으면 직접 추가한다.
 * - 공고 데이터가 있는 회사는 바로 알림 대상, 이름만 있는 회사·직접 추가한 회사는 '공고 연결 전'으로 표시
 * - 아래에 공고가 있는 회사를 빠른 추가 버튼으로 보여 준다
 */
import * as React from "react";
import { Plus, X } from "lucide-react";
import { searchCatalog } from "@/mocks/catalog";
import { COMPANY_DIRECTORY, hasPostings, interestLabel, isNameKey, nameKey } from "@/mocks/company-directory";
import { cn } from "@/lib/utils";

/** plain: 공고 연결 상태를 빼고 회사 이름만 보여 준다 (처음 안내) */
export function CompanyPicker({ id, value, onChange, plain }: { id?: string; value: string[]; onChange: (v: string[]) => void; plain?: boolean }) {
  const [text, setText] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [hi, setHi] = React.useState(0);
  const listId = React.useId();
  const taken = (key: string) => value.includes(key) || value.some((v) => interestLabel(v) === interestLabel(key));
  const hits = searchCatalog(COMPANY_DIRECTORY, text, 8).map((c) => c as (typeof COMPANY_DIRECTORY)[number]).filter((c) => !taken(c.key));
  const typed = text.trim();
  const free = typed && !COMPANY_DIRECTORY.some((c) => c.name === typed) && !taken(nameKey(typed)) ? typed : "";
  const options = [...hits.map((c) => ({ key: c.key, label: c.name, sub: c.group, linked: c.linked })), ...(free ? [{ key: nameKey(free), label: free, sub: undefined, linked: false, free: true }] : [])] as { key: string; label: string; sub?: string; linked: boolean; free?: boolean }[];

  const add = (key: string) => { if (!taken(key)) onChange([...value, key]); setText(""); setHi(0); setOpen(false); };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" && options.length) { e.preventDefault(); setOpen(true); setHi((h) => (h + 1) % options.length); }
    else if (e.key === "ArrowUp" && options.length) { e.preventDefault(); setHi((h) => (h - 1 + options.length) % options.length); }
    else if (e.key === "Enter") { if (!typed) return; e.preventDefault(); const o = options[hi] ?? options[0]; if (o) add(o.key); }
    else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
  };
  const quick = COMPANY_DIRECTORY.filter((c) => c.linked && !isNameKey(c.key) && !taken(c.key));

  return (
    <div>
      <div className="relative">
        <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-[10px] border border-border bg-surface px-2 py-1.5 focus-within:border-primary focus-within:ring-4 focus-within:ring-[var(--ring)]">
          {value.map((v) => (
            <span key={v} className="inline-flex h-7 items-center gap-1 rounded-[7px] bg-surface-2 pr-1 pl-2.5 text-[13px]">
              {interestLabel(v)}
              {!plain && !hasPostings(v) && <span className="text-[11px] text-muted" title="이 회사의 공고 데이터가 아직 연결되지 않았어요. 공고가 올라오면 알려 드려요.">· 공고 연결 전</span>}
              <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="rounded p-0.5 text-muted hover:text-fg" aria-label={`${interestLabel(v)} 빼기`}><X className="size-3" /></button>
            </span>
          ))}
          <input id={id} value={text} role="combobox" aria-expanded={open && options.length > 0} aria-controls={listId} aria-autocomplete="list"
            aria-activedescendant={open && options[hi] ? `${listId}-${hi}` : undefined}
            onChange={(e) => { setText(e.target.value); setHi(0); setOpen(true); }} onFocus={() => text && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)} onKeyDown={onKey}
            placeholder={value.length ? "회사 더 찾기" : "회사 이름 검색 (예: 오늘의집, 카카오뱅크)"} className="h-7 min-w-[180px] flex-1 bg-transparent px-1 text-[14px] outline-none placeholder:text-muted" />
        </div>
        {open && options.length > 0 && (
          <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-[12px] border border-border bg-surface p-1 shadow-[var(--shadow-lg)]">
            {options.map((o, i) => (
              <li key={o.key} id={`${listId}-${i}`} role="option" aria-selected={i === hi} onMouseDown={(e) => { e.preventDefault(); add(o.key); }} onMouseEnter={() => setHi(i)}
                className={cn("flex cursor-pointer items-center gap-2 rounded-[8px] px-2.5 py-2 text-[13.5px]", i === hi ? "bg-primary-surface text-primary" : "text-fg")}>
                {o.free ? <span className="inline-flex items-center gap-1 text-fg-2"><Plus className="size-3.5" />&lsquo;{o.label}&rsquo; 직접 추가</span> : <>
                  <span className="font-medium">{o.label}</span>{o.sub && <span className="text-[12px] text-muted">{o.sub}</span>}
                  {!plain && <span className={cn("ml-auto text-[11px]", o.linked ? "text-success" : "text-muted")}>{o.linked ? "공고 있음" : "공고 연결 전"}</span>}
                </>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {quick.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
          <span className="text-muted">{plain ? "바로 추가:" : "공고 있는 회사:"}</span>
          {quick.map((c) => <button key={c.key} type="button" onClick={() => add(c.key)} className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-border px-2 py-0.5 text-fg-2 hover:border-primary hover:text-primary"><Plus className="size-3" />{c.name}</button>)}
        </div>
      )}
    </div>
  );
}
