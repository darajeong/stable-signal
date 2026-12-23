"use client";
/**
 * 대시보드 상단 메뉴 8개. 메뉴 구성은 lib/nav.ts의 NAV.
 * - PC(lg 이상)에서만 보인다. 헤더 한 줄에서 로고 바로 옆(원티드처럼 왼쪽에 붙임). 휴대폰은 햄버거 메뉴.
 * - 상단 메뉴는 누르면 그 메뉴의 첫 화면으로 간다. 지금 페이지가 속한 메뉴에 밑줄.
 * - 마우스를 올리면 헤더 바로 아래에 흰 전체 메뉴판이 펼쳐진다. 하위 탭 줄은 없고, 하위 화면은 이 메뉴판으로 간다.
 *   상단 메뉴 하나가 그 메뉴 바로 아래 한 칸(맨 위 검정 제목은 누르지 않는 글자 + 하위 메뉴 세로 목록).
 *   상단 메뉴는 글자와 다음 글자 사이 빈 공간(--gap)이 모두 같다. 메뉴판을 열 때 상단 메뉴의 왼쪽 위치와 칸 너비를 재서 똑같이 맞춘다.
 *   그래서 칸 제목·하위 메뉴 글자의 왼쪽 끝이 위 상단 메뉴 글자의 왼쪽 끝과 같다.
 *   하위 메뉴는 회색, 마우스를 올린 항목만 검정 굵게. 지금 페이지 항목도 검정 굵게(목록 위에 마우스가 있으면 양보).
 *   터치 화면은 첫 탭에 메뉴판을 열고 같은 메뉴를 한 번 더 누르면 이동. 키보드는 초점이 들어오면 열리고 Esc로 닫는다.
 * - 메뉴판은 헤더 한 줄(position: relative)을 기준으로 놓인다. 이 nav에는 position을 주지 않는다.
 */
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, navChild, navSection, type NavChild, type NavItem } from "@/lib/nav";
import { usePendingCount } from "@/components/inbox/use-approval-clock";
import { cn } from "@/lib/utils";

const CLOSE_DELAY = 140;

/** 하위 화면이 따로 없는 메뉴도 메뉴판에는 갈 곳을 보여 준다 */
const PANEL_ONLY: Record<string, NavChild[]> = {
  "시그 레이더": [
    { label: "받은 알림", href: "/inbox?tab=notifications" },
    { label: "승인 대기", href: "/inbox?tab=approvals" },
    { label: "보낸 기록", href: "/inbox?tab=outbox" },
    { label: "전체 처리 기록", href: "/inbox?tab=activity" },
    { label: "지켜보는 대상", href: "/inbox?tab=watch" },
  ],
  "기업 분석": [{ label: "기업 검색", href: "/companies" }],
};
const panelItems = (item: NavItem) => item.children ?? PANEL_ONLY[item.label] ?? [];

/** 메뉴판에서 지금 페이지 항목. 주소 뒤 ?tab= 같은 값으로만 나뉘는 항목은 표시하지 않는다 */
function isHere(path: string, item: NavItem, c: NavChild) {
  if (item.children) return navChild(path, item)?.href === c.href;
  return !c.href.includes("?") && (path === c.href || path.startsWith(c.href + "/"));
}

export function TopNav({ className }: { className?: string }) {
  const path = usePathname();
  const current = navSection(path);
  const pending = usePendingCount();
  const rootRef = React.useRef<HTMLElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);
  /** 메뉴판 칸의 자리(px): 헤더 왼쪽 끝에서 상단 메뉴 목록까지의 거리와, 상단 메뉴마다의 너비 */
  const [cols, setCols] = React.useState<{ left: number; widths: number[] }>({ left: 0, widths: [] });
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pointer = React.useRef("mouse");
  const panelId = React.useId();
  const [open, setOpen] = React.useState(false);
  /** 마우스가 올라간 메뉴(상단 메뉴 또는 메뉴판의 칸). 그 상단 메뉴 글자를 검정으로 */
  const [hot, setHot] = React.useState<string | null>(null);
  const close = () => { clearTimeout(timer.current); setOpen(false); setHot(null); };
  const show = (label?: string) => {
    clearTimeout(timer.current);
    const ul = listRef.current, header = rootRef.current?.closest("header");
    if (ul && header) setCols({
      left: ul.getBoundingClientRect().left - header.getBoundingClientRect().left,
      widths: [...ul.children].map((li) => li.getBoundingClientRect().width),
    });
    setOpen(true);
    if (label) setHot(label);
  };
  const hideSoon = () => { clearTimeout(timer.current); timer.current = setTimeout(close, CLOSE_DELAY); };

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
      // --gap: 메뉴 글자 사이 빈 공간. 화면 폭에 맞춰 16~70px (로고·아이콘·메뉴 글자 자리를 뺀 나머지를 7등분)
      className={cn("h-full [--gap:clamp(16px,calc((100vw_-_883px)/7),70px)] xl:[--gap:clamp(16px,calc((100vw_-_899px)/7),70px)]", className)}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") hideSoon(); }}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") clearTimeout(timer.current); }}
      onFocus={(e) => { if (e.target.matches(":focus-visible")) show(); }}
      onBlur={(e) => { if (!rootRef.current?.contains(e.relatedTarget as Node)) hideSoon(); }}
    >
      <ul ref={listRef} className="flex h-full items-stretch">
        {NAV_ITEMS.map((item) => {
          const on = current?.label === item.label;
          return (
            <li key={item.label} className="flex shrink-0 pr-(--gap) last:pr-0" onPointerEnter={(e) => { if (e.pointerType === "mouse") show(item.label); }}>
              <Link
                href={item.href}
                data-top
                aria-current={on ? "page" : undefined}
                aria-expanded={open}
                aria-controls={panelId}
                className={cn(
                  "relative flex items-center text-[14px] font-medium whitespace-nowrap transition-colors outline-offset-2",
                  "after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-fg after:transition-opacity",
                  on ? "text-fg after:opacity-100" : "text-fg-2 after:opacity-0 hover:text-fg",
                  open && hot === item.label && "text-fg",
                )}
                onPointerDown={(e) => { pointer.current = e.pointerType; }}
                onClick={(e) => {
                  // 터치: 하위 탭 줄이 없어서 첫 탭에는 메뉴판을 열고, 같은 메뉴를 한 번 더 누르면 이동
                  if (pointer.current !== "mouse" && !(open && hot === item.label)) { e.preventDefault(); show(item.label); return; }
                  close();
                }}
              >
                {item.label}
                {/* 숫자는 글자 오른쪽 위에 띄운다. 자리를 차지하면 옆 메뉴와의 간격과 밑줄 길이가 달라진다 */}
                {item.badgeKey === "approvals" && pending > 0 && <span aria-label={`승인 대기 ${pending}건`} className="num absolute top-1/2 left-full -ml-1.5 xl:-ml-0.5 min-w-[17px] -translate-y-[19px] rounded-full bg-primary px-1 text-center text-[11px] leading-[17px] font-semibold text-primary-fg">{pending}</span>}
              </Link>
            </li>
          );
        })}
      </ul>

      {/* 전체 메뉴판: 헤더 바로 아래 전체 폭, 흰 바탕. 칸마다 위 상단 메뉴와 같은 너비·위치. 마지막 칸은 하위 메뉴 글자만큼 */}
      <div id={panelId} className={cn("absolute inset-x-0 top-full z-40 animate-fade-in border-y border-border bg-surface shadow-pop", !open && "hidden")}>
        <div className="grid py-6" style={{ paddingLeft: cols.left, gridTemplateColumns: [...cols.widths.slice(0, -1).map((w) => `${w}px`), "max-content"].join(" ") }}>
          {NAV_ITEMS.map((item) => (
            <div
              key={item.label}
              onPointerEnter={(e) => { if (e.pointerType === "mouse") setHot(item.label); }}
              className="min-w-0 pr-3"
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
