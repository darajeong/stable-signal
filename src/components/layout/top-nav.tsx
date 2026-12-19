"use client";
/**
 * 대시보드 상단 메뉴 8개(헤더 둘째 줄)와 그 아래 하위 탭 줄. 메뉴 구성은 lib/nav.ts의 NAV.
 * - 상단 메뉴는 누르면 그 메뉴의 첫 화면으로 간다. 지금 페이지가 속한 메뉴에 밑줄.
 * - 더보기(hoverMenu)만 마우스를 올리면 하위 항목이 더보기 가운데 아래에 가로로 뜬다.
 *   글자는 진한 회색, 마우스를 올린 항목만 검정. 지금 페이지 항목은 굵게(목록 위에 마우스가 있으면 색은 회색으로 양보).
 *   휴대폰에서는 탭으로 열고 닫고, 키보드는 초점이 들어오면 열리고 Esc로 닫는다.
 */
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, navChild, navSection, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";

const underline = "after:absolute after:bottom-0 after:h-[2px] after:rounded-full after:bg-fg after:transition-opacity";
const CLOSE_DELAY = 140;

function topClass(on: boolean) {
  return cn(
    "relative flex shrink-0 items-center px-3 text-[14px] font-medium whitespace-nowrap transition-colors outline-offset-[-2px]",
    underline, "after:inset-x-3",
    on ? "text-fg after:opacity-100" : "text-fg-2 after:opacity-0 hover:text-fg",
  );
}

/** 더보기: 마우스를 올리면 바로 아래에 하위 항목이 가로로 뜬다 */
function HoverMenu({ item, on }: { item: NavItem; on: boolean }) {
  const path = usePathname();
  const [open, setOpen] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const rootRef = React.useRef<HTMLLIElement>(null);
  const pointer = React.useRef("mouse");
  const panelId = React.useId();
  const here = navChild(path, item)?.href;
  const show = () => { clearTimeout(timer.current); setOpen(true); };
  const hideSoon = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), CLOSE_DELAY); };

  // 페이지가 바뀌면 닫는다
  const [lastPath, setLastPath] = React.useState(path);
  if (lastPath !== path) { setLastPath(path); setOpen(false); }

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); rootRef.current?.querySelector<HTMLElement>("[data-top]")?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  React.useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <li
      ref={rootRef}
      className="flex lg:relative"
      onPointerEnter={(e) => { if (e.pointerType === "mouse") show(); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") hideSoon(); }}
      onFocus={(e) => { if (e.target.matches(":focus-visible")) show(); }}
      onBlur={(e) => { if (!rootRef.current?.contains(e.relatedTarget as Node)) hideSoon(); }}
    >
      <Link
        href={item.href}
        data-top
        aria-current={on ? "page" : undefined}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(topClass(on), open && "text-fg")}
        onPointerDown={(e) => { pointer.current = e.pointerType; }}
        onClick={(e) => {
          // 휴대폰(탭)에서는 첫 탭에 목록을 열고, 한 번 더 누르면 닫는다
          if (pointer.current !== "mouse") { e.preventDefault(); setOpen((v) => !v); }
        }}
      >
        {item.label}
      </Link>
      {/* PC: 더보기 바로 아래. 휴대폰: 메뉴 줄이 옆으로 밀리는 칸이라 헤더 바로 아래 전체 폭 (헤더의 흐림 효과가 위치 기준이 된다) */}
      <div id={panelId} className={cn("z-40 pt-1.5 max-lg:fixed max-lg:inset-x-3 max-lg:top-full lg:absolute lg:top-full lg:left-1/2 lg:-translate-x-1/2", !open && "hidden")}>
        <ul className="group/menu flex animate-fade-in flex-wrap items-center gap-0.5 rounded-[12px] border border-border bg-surface p-1.5 shadow-pop lg:flex-nowrap" aria-label={`${item.label} 메뉴`}>
          {item.children!.map((c) => {
            const cur = here === c.href;
            return (
              <li key={c.href}>
                <Link
                  href={c.href}
                  aria-current={cur ? "page" : undefined}
                  className={cn(
                    "block rounded-[8px] px-3 py-1.5 text-[14px] whitespace-nowrap transition-colors outline-offset-[-2px]",
                    "text-fg-2 group-hover/menu:text-fg-2 hover:!text-fg focus-visible:!text-fg",
                    cur && "font-semibold text-fg",
                  )}
                >
                  {c.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </li>
  );
}

export function TopNav({ className }: { className?: string }) {
  const path = usePathname();
  const current = navSection(path);
  const listRef = React.useRef<HTMLUListElement>(null);
  // 좁은 화면에서 옆으로 밀리는 줄이면, 지금 메뉴가 보이게 맞춰 둔다
  React.useEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [path]);
  return (
    <nav aria-label="주요 메뉴" className={className}>
      <ul ref={listRef} className="no-scrollbar flex h-full items-stretch overflow-x-auto lg:overflow-visible">
        {NAV_ITEMS.map((item) => {
          const on = current?.label === item.label;
          if (item.hoverMenu && item.children) return <HoverMenu key={item.label} item={item} on={on} />;
          return (
            <li key={item.label} className="flex">
              <Link href={item.href} aria-current={on ? "page" : undefined} className={topClass(on)}>{item.label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** 헤더 아래 하위 탭 줄. 하위 메뉴가 2개 이상인 상단 메뉴에서만 (더보기는 가로 메뉴라 없음) */
export function SubNav() {
  const path = usePathname();
  const sec = navSection(path);
  const listRef = React.useRef<HTMLUListElement>(null);
  const here = sec ? navChild(path, sec) : undefined;
  React.useEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [path]);
  if (!sec?.children || sec.children.length < 2 || sec.hoverMenu) return null;
  return (
    <nav aria-label={`${sec.label} 하위 메뉴`} className="border-b border-border bg-bg">
      <ul ref={listRef} className="no-scrollbar mx-auto flex h-11 w-full max-w-[1440px] items-stretch gap-1 overflow-x-auto px-2 md:px-6">
        {sec.children.map((c) => {
          const on = here?.href === c.href;
          return (
            <li key={c.href} className="flex">
              <Link
                href={c.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex shrink-0 items-center px-2.5 text-[13.5px] whitespace-nowrap transition-colors outline-offset-[-2px]",
                  underline, "after:inset-x-2.5",
                  on ? "font-semibold text-fg after:opacity-100" : "text-muted after:opacity-0 hover:text-fg",
                )}
              >
                {c.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
