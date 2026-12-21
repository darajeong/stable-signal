"use client";
/**
 * 대시보드 상단 메뉴 8개(헤더 둘째 줄)와 그 아래 하위 탭 줄. 메뉴 구성은 lib/nav.ts의 NAV.
 * - 상단 메뉴는 누르면 그 메뉴의 첫 화면으로 간다. 지금 페이지가 속한 메뉴에 밑줄.
 * - PC에서 상단 메뉴는 가운데 정렬, 메뉴마다 같은 너비의 칸.
 * - PC에서 상단 메뉴 어디에든 마우스를 올리면 헤더 바로 아래에 흰 전체 메뉴판이 펼쳐진다.
 *   상단 메뉴 하나가 그 메뉴 바로 아래 한 칸(맨 위 검정 제목은 누르지 않는 글자 + 하위 메뉴 세로 목록).
 *   하위 메뉴는 회색, 마우스를 올린 항목만 검정 굵게. 지금 페이지 항목도 검정 굵게(목록 위에 마우스가 있으면 양보).
 *   휴대폰에서는 더보기를 탭하면 열고 닫고, 키보드는 초점이 들어오면 열리고 Esc로 닫는다.
 */
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, navChild, navSection, type NavChild, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";

const underline = "after:absolute after:bottom-0 after:h-[2px] after:rounded-full after:bg-fg after:transition-opacity";
const CLOSE_DELAY = 140;

/** 하위 탭 줄이 없는 메뉴도 메뉴판에는 갈 곳을 보여 준다 (nav.ts의 children에 넣으면 하위 탭 줄이 생겨서 여기 따로 둔다) */
const PANEL_ONLY: Record<string, NavChild[]> = {
  "기업 분석": [{ label: "기업 탐색", href: "/companies" }],
  "알림·승인": [
    { label: "받은 알림", href: "/inbox?tab=notifications" },
    { label: "승인 대기", href: "/inbox?tab=approvals" },
    { label: "보낸 기록", href: "/inbox?tab=outbox" },
    { label: "전체 처리 기록", href: "/inbox?tab=activity" },
  ],
};
const panelItems = (item: NavItem) => item.children ?? PANEL_ONLY[item.label] ?? [];

/** 메뉴판에서 지금 페이지 항목. 주소 뒤 ?tab= 같은 값으로만 나뉘는 항목은 표시하지 않는다 */
function isHere(path: string, item: NavItem, c: NavChild) {
  if (item.children) return navChild(path, item)?.href === c.href;
  return !c.href.includes("?") && (path === c.href || path.startsWith(c.href + "/"));
}

function topClass(on: boolean) {
  return cn(
    "relative flex shrink-0 items-center px-3 text-[14px] font-medium whitespace-nowrap transition-colors outline-offset-[-2px] lg:px-0",
    underline, "after:inset-x-3 lg:after:inset-x-0",
    on ? "text-fg after:opacity-100" : "text-fg-2 after:opacity-0 hover:text-fg",
  );
}

export function TopNav({ className }: { className?: string }) {
  const path = usePathname();
  const current = navSection(path);
  const listRef = React.useRef<HTMLUListElement>(null);
  const rootRef = React.useRef<HTMLElement>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pointer = React.useRef("mouse");
  const panelId = React.useId();
  const [open, setOpen] = React.useState(false);
  /** 마우스가 올라간 메뉴(상단 메뉴 또는 메뉴판의 칸). 그 상단 메뉴 글자를 검정으로 */
  const [hot, setHot] = React.useState<string | null>(null);
  const close = () => { clearTimeout(timer.current); setOpen(false); setHot(null); };
  const show = (label?: string) => { clearTimeout(timer.current); setOpen(true); if (label) setHot(label); };
  const hideSoon = () => { clearTimeout(timer.current); timer.current = setTimeout(close, CLOSE_DELAY); };

  // 좁은 화면에서 옆으로 밀리는 줄이면, 지금 메뉴가 보이게 맞춰 둔다
  React.useEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [path]);

  // 페이지가 바뀌면 닫는다
  const [lastPath, setLastPath] = React.useState(path);
  if (lastPath !== path) { setLastPath(path); setOpen(false); setHot(null); }

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { close(); rootRef.current?.querySelector<HTMLElement>("[data-top][aria-current=page], [data-top]")?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  React.useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <nav
      ref={rootRef}
      aria-label="주요 메뉴"
      // --col: PC에서 상단 메뉴 한 칸 = 메뉴판 한 칸의 너비. 둘 다 가운데 정렬이라 칸이 메뉴 바로 아래에 맞는다
      className={cn("relative [--col:120px] xl:[--col:144px]", className)}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") hideSoon(); }}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") clearTimeout(timer.current); }}
      onFocus={(e) => { if (e.target.matches(":focus-visible")) show(); }}
      onBlur={(e) => { if (!rootRef.current?.contains(e.relatedTarget as Node)) hideSoon(); }}
    >
      <ul ref={listRef} className="no-scrollbar flex h-full items-stretch overflow-x-auto lg:justify-center lg:overflow-visible">
        {NAV_ITEMS.map((item) => {
          const on = current?.label === item.label;
          return (
            <li key={item.label} className="flex shrink-0 lg:w-(--col) lg:px-3 xl:px-4" onPointerEnter={(e) => { if (e.pointerType === "mouse") show(item.label); }}>
              <Link
                href={item.href}
                data-top
                aria-current={on ? "page" : undefined}
                aria-expanded={open}
                aria-controls={panelId}
                className={cn(topClass(on), open && hot === item.label && "text-fg")}
                onPointerDown={(e) => { pointer.current = e.pointerType; }}
                onClick={(e) => {
                  // 휴대폰(탭): 더보기는 하위 탭 줄이 없어서 첫 탭에 메뉴판을 열고, 한 번 더 누르면 닫는다
                  if (item.hoverMenu && pointer.current !== "mouse") { e.preventDefault(); if (open) close(); else show(item.label); return; }
                  close();
                }}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>

      {/* 전체 메뉴판: 헤더 바로 아래 전체 폭, 흰 바탕. PC에서는 칸마다 위 상단 메뉴와 같은 너비·위치 */}
      <div id={panelId} className={cn("absolute inset-x-0 top-full z-40 animate-fade-in border-y border-border bg-surface shadow-pop", !open && "hidden")}>
        <div className="grid grid-cols-2 gap-y-6 px-1 py-6 max-lg:max-h-[70vh] max-lg:overflow-y-auto sm:grid-cols-4 md:px-3 lg:grid-cols-[repeat(8,var(--col))] lg:justify-center">
          {NAV_ITEMS.map((item) => (
            <div
              key={item.label}
              onPointerEnter={(e) => { if (e.pointerType === "mouse") setHot(item.label); }}
              className="min-w-0 px-3 xl:px-4 lg:border-l lg:border-border lg:first:border-l-0"
            >
              {/* 칸 제목: 누르는 곳이 아니라 검정 글자로 고정 */}
              <div className="text-[14px] font-medium text-fg select-none">{item.label}</div>
              <ul className="group/menu mt-4 space-y-3" aria-label={`${item.label} 메뉴`}>
                {panelItems(item).map((c) => {
                  const cur = isHere(path, item, c);
                  return (
                    <li key={c.href}>
                      <Link
                        href={c.href}
                        onClick={close}
                        aria-current={cur ? "page" : undefined}
                        className={cn(
                          "block text-[14px] break-keep text-fg-2 transition-colors outline-offset-2",
                          "group-hover/menu:font-normal group-hover/menu:text-fg-2 hover:!font-bold hover:!text-fg focus-visible:!font-bold focus-visible:!text-fg",
                          cur && "font-bold text-fg",
                        )}
                      >
                        {c.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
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
