"use client";
/**
 * 자동완성 태그 입력 (보유 기술·자격증). 채용 사이트 이력서처럼 몇 글자 치면 정해진 이름이 아래에 뜬다.
 * - 한글 발음·줄임말로도 찾는다 ('파' → Python, '컴활' → 컴퓨터활용능력)
 * - ↑↓로 고르고 Enter, Esc로 닫기. 목록에 없으면 적은 그대로 추가 (마지막 줄)
 * - 적은 값이 목록의 다른 이름과 같으면 정식 이름으로 바꿔 넣는다 ('구글 애널리틱스 자격' → GAIQ(Google Analytics 인증))
 */
import * as React from "react";
import { Plus, X } from "lucide-react";
import { canonical, searchCatalog, type CatalogItem } from "@/mocks/catalog";
import { cn } from "@/lib/utils";

export function CatalogTagInput({ id, value, onChange, list, label = (c) => c.name, placeholder = "몇 글자 입력하면 목록이 떠요", describe }: {
  id?: string;
  value: string[];
  onChange: (v: string[]) => void;
  list: CatalogItem[];
  /** 목록에서 고른 항목을 저장할 문자열 */
  label?: (c: CatalogItem) => string;
  placeholder?: string;
  /** 목록 한 줄의 보조 설명 (예: 발급기관) */
  describe?: (c: CatalogItem) => string | undefined;
}) {
  const [text, setText] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [hi, setHi] = React.useState(0);
  const listId = React.useId();
  const has = (v: string) => value.some((x) => x.toLowerCase() === v.toLowerCase());
  const hits = React.useMemo(() => searchCatalog(list, text).filter((c) => !has(label(c))), [list, text, value]); // eslint-disable-line react-hooks/exhaustive-deps
  const free = text.trim() && !hits.some((c) => label(c).toLowerCase() === text.trim().toLowerCase()) ? text.trim() : "";
  const options = [...hits.map((c) => ({ key: label(c), item: c as CatalogItem | null })), ...(free ? [{ key: free, item: null }] : [])];

  const add = (v: string) => {
    const val = canonical(list, v, label) ?? v.trim();
    if (val && !has(val)) onChange([...value, val]);
    setText(""); setHi(0); setOpen(false);
  };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" && options.length) { e.preventDefault(); setOpen(true); setHi((h) => (h + 1) % options.length); }
    else if (e.key === "ArrowUp" && options.length) { e.preventDefault(); setHi((h) => (h - 1 + options.length) % options.length); }
    else if (e.key === "Enter" || e.key === ",") { if (!text.trim()) return; e.preventDefault(); add(options[hi]?.key ?? text); }
    else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
  };

  return (
    <div className="relative">
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-[10px] border border-border bg-surface px-2 py-1.5 focus-within:border-primary focus-within:ring-4 focus-within:ring-[var(--ring)]">
        {value.map((v) => <span key={v} className="inline-flex h-7 items-center gap-1 rounded-[7px] bg-surface-2 pr-1 pl-2.5 text-[13px]">{v}<button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="rounded p-0.5 text-muted hover:text-fg" aria-label={`${v} 삭제`}><X className="size-3" /></button></span>)}
        <input
          id={id} value={text} role="combobox" aria-expanded={open && options.length > 0} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={open && options[hi] ? `${listId}-${hi}` : undefined}
          onChange={(e) => { setText(e.target.value); setHi(0); setOpen(true); }}
          onFocus={() => text && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKey}
          placeholder={value.length ? "" : placeholder}
          className="h-7 min-w-[140px] flex-1 bg-transparent px-1 text-[14px] outline-none placeholder:text-muted"
        />
      </div>
      {open && options.length > 0 && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-[12px] border border-border bg-surface p-1 shadow-[var(--shadow-lg)]">
          {options.map((o, i) => (
            <li key={o.key} id={`${listId}-${i}`} role="option" aria-selected={i === hi}
              onMouseDown={(e) => { e.preventDefault(); add(o.key); }} onMouseEnter={() => setHi(i)}
              className={cn("flex cursor-pointer items-center gap-2 rounded-[8px] px-2.5 py-2 text-[13.5px]", i === hi ? "bg-primary-surface text-primary" : "text-fg")}>
              {o.item ? (
                <>
                  <span className="font-medium">{o.item.name}</span>
                  {(describe?.(o.item) ?? o.item.group) && <span className="truncate text-[12px] text-muted">{describe?.(o.item) ?? o.item.group}</span>}
                </>
              ) : (
                <span className="inline-flex items-center gap-1 text-fg-2"><Plus className="size-3.5" />&lsquo;{o.key}&rsquo; 그대로 추가</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
