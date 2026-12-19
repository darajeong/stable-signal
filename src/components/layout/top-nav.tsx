"use client";
/**
 * 대시보드 상단 메뉴 (사이드바에서 옮김). 메뉴 이름·순서·링크는 lib/nav.ts의 NAV 그대로.
 * - 상위 메뉴는 가로 한 줄. 하위 항목이 있으면 마우스를 올리거나(PC) 탭·Enter·Space로 바로 아래 드롭다운을 연다.
 * - 드롭다운은 한 번에 하나, body 위에 띄워서 본문을 밀지 않는다.
 * - 밑줄: 열려 있으면 연 메뉴, 닫혀 있으면 지금 페이지가 속한 메뉴.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV, type NavItem } from "@/lib/nav";
import { useMe } from "@/stores/data";
import { cn } from "@/lib/utils";

const ITEMS: NavItem[] = NAV.flatMap((s) => s.items);
const CLOSE_DELAY = 140; // 메뉴에서 드롭다운으로 내려가는 사이 닫히지 않게

function sectionActive(path: string, item: NavItem) {
  const hit = (href: string) => {
    if (href === "/dashboard") return path === "/dashboard";
    const base = href.split("/").slice(0, 2).join("/");
    return path === href || path === base || path.startsWith(base + "/");
  };
  return hit(item.href) || !!item.children?.some((c) => hit(c.href));
}
/** 지금 보고 있는 하위 항목: 주소와 가장 길게 겹치는 링크 하나 */
function currentChild(path: string, item: NavItem) {
  let best: string | null = null;
  for (const c of item.children ?? []) {
    if (path === c.href || path.startsWith(c.href + "/")) if (!best || c.href.length > best.length) best = c.href;
  }
  return best;
}

export function TopNav() {
  const path = usePathname();
  const { data } = useMe();
  const pending = data?.approvals.filter((a) => a.status === "대기").length ?? 0;
  const [open, setOpen] = React.useState<string | null>(null);
  const [pos, setPos] = React.useState<{ left: number; top: number } | null>(null);
  const navRef = React.useRef<HTMLDivElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const triggers = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pointerType = React.useRef<string>("mouse");
  const focusFirst = React.useRef(false);
  const menuId = React.useId();

  const cancelClose = () => clearTimeout(closeTimer.current);
  const close = React.useCallback(() => { clearTimeout(closeTimer.current); setOpen(null); }, []);
  const closeSoon = () => { clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => setOpen(null), CLOSE_DELAY); };

  const place = React.useCallback((label: string | null) => {
    const el = label ? triggers.current[label] : null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const width = 220;
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top: r.bottom });
  }, []);
  const openMenu = (label: string) => { cancelClose(); place(label); setOpen(label); };

  // 페이지를 옮기면 닫는다
  const [lastPath, setLastPath] = React.useState(path);
  if (lastPath !== path) { setLastPath(path); setOpen(null); }

  // 열려 있는 동안: 바깥 클릭·Esc·화면 크기/가로 스크롤 변화 처리
  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (navRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const trigger = triggers.current[open];
      close();
      trigger?.focus();
    };
    const onMove = () => place(open);
    const scroller = navRef.current?.querySelector("[data-nav-scroll]");
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    scroller?.addEventListener("scroll", onMove);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onMove);
      scroller?.removeEventListener("scroll", onMove);
    };
  }, [open, close, place]);

  // 키보드로 열었으면 첫 항목으로 초점
  React.useEffect(() => {
    if (open && focusFirst.current) {
      focusFirst.current = false;
      menuRef.current?.querySelector<HTMLAnchorElement>("a")?.focus();
    }
  }, [open]);
  React.useEffect(() => () => clearTimeout(closeTimer.current), []);

  const openItem = open ? ITEMS.find((i) => i.label === open) : undefined;
  const here = openItem ? currentChild(path, openItem) : null;

  /** 드롭다운 안에서 Tab이 끝을 넘으면 닫고 메뉴 줄로 돌아간다(드롭다운은 body 끝에 떠 있어서 초점 순서를 직접 이어 준다) */
  const onMenuKey = (e: React.KeyboardEvent) => {
    if (!open) return;
    const links = [...(menuRef.current?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];
    const i = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      links[(i + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length]?.focus();
      return;
    }
    if (e.key !== "Tab") return;
    const back = e.shiftKey && i === 0;
    const forward = !e.shiftKey && i === links.length - 1;
    if (!back && !forward) return;
    e.preventDefault();
    const label = open;
    close();
    if (back) { triggers.current[label]?.focus(); return; }
    const all = [...(navRef.current?.querySelectorAll<HTMLElement>("[data-nav-top]") ?? [])];
    const idx = all.indexOf(triggers.current[label]!);
    (all[idx + 1] ?? triggers.current[label])?.focus();
  };

  return (
    <div ref={navRef} onPointerLeave={(e) => { if (e.pointerType === "mouse") closeSoon(); }} onPointerEnter={(e) => { if (e.pointerType === "mouse") cancelClose(); }}>
      <nav aria-label="주요 메뉴" data-nav-scroll className="no-scrollbar -mb-px flex items-stretch gap-0.5 overflow-x-auto">
        {ITEMS.map((item) => {
          const isOpen = open === item.label;
          const underline = open ? isOpen : sectionActive(path, item);
          const dim = !!open && !isOpen;
          const badge = item.badgeKey === "approvals" && pending > 0 ? pending : null;
          const cls = cn(
            "relative flex h-11 shrink-0 items-center gap-1.5 px-3 text-[14px] font-medium whitespace-nowrap transition-colors outline-offset-[-2px]",
            dim ? "text-muted" : underline ? "text-fg" : "text-fg-2 hover:text-fg",
            "after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:rounded-full after:transition-opacity",
            underline ? "after:bg-fg after:opacity-100" : "after:opacity-0",
          );
          const label = (
            <>
              {item.label}
              {badge && <span className="num rounded-full bg-primary px-1.5 text-[11px] leading-[18px] font-semibold text-primary-fg">{badge}</span>}
            </>
          );
          if (!item.children) {
            return (
              <Link key={item.label} href={item.href} data-nav-top className={cls} aria-current={sectionActive(path, item) ? "page" : undefined}
                onPointerEnter={(e) => { if (e.pointerType === "mouse" && open) close(); }}>
                {label}
              </Link>
            );
          }
          return (
            <button
              key={item.label}
              ref={(el) => { triggers.current[item.label] = el; }}
              type="button"
              data-nav-top
              className={cls}
              aria-haspopup="true"
              aria-expanded={isOpen}
              aria-controls={isOpen ? menuId : undefined}
              onPointerEnter={(e) => { if (e.pointerType === "mouse") openMenu(item.label); }}
              onPointerDown={(e) => { pointerType.current = e.pointerType; }}
              onClick={(e) => {
                // 마우스는 올리면 이미 열려 있으니 클릭해도 열어 둔다. 탭·키보드는 열고 닫기.
                const viaKeyboard = e.detail === 0;
                if (!viaKeyboard && pointerType.current === "mouse") { openMenu(item.label); return; }
                if (isOpen) { close(); return; }
                focusFirst.current = viaKeyboard;
                openMenu(item.label);
              }}
            >
              {label}
            </button>
          );
        })}
      </nav>
      {openItem?.children && pos && typeof document !== "undefined" && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          role="region"
          aria-label={`${openItem.label} 하위 메뉴`}
          onPointerEnter={(e) => { if (e.pointerType === "mouse") cancelClose(); }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") closeSoon(); }}
          onKeyDown={onMenuKey}
          className="fixed z-[70] w-[220px] pt-1.5"
          style={{ left: pos.left, top: pos.top }}
        >
          <ul className="animate-fade-in rounded-[14px] border border-border bg-surface py-2 shadow-pop">
            {openItem.children.map((c) => {
              const current = here === c.href;
              return (
                <li key={c.href}>
                  <Link
                    href={c.href}
                    onClick={close}
                    aria-current={current ? "page" : undefined}
                    className={cn("block px-4 py-2 text-[14px] underline-offset-4 outline-offset-[-2px] hover:underline focus-visible:underline", current ? "font-semibold text-fg" : "text-fg-2 hover:text-fg")}
                  >
                    {c.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>,
        document.body,
      )}
    </div>
  );
}
