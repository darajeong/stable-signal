"use client";
/**
 * 대시보드 상단 메뉴 8개와, 그 아래 하위 탭 줄. 메뉴 구성은 lib/nav.ts의 NAV.
 * - 상단 메뉴는 누르면 그 메뉴의 첫 화면으로 간다(마우스를 올려도 펼쳐지지 않는다).
 * - 지금 페이지가 속한 상단 메뉴, 지금 보고 있는 하위 탭에 밑줄.
 */
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, navChild, navSection } from "@/lib/nav";
import { cn } from "@/lib/utils";

const underline = "after:absolute after:bottom-0 after:h-[2px] after:rounded-full after:bg-fg after:transition-opacity";

export function TopNav({ className }: { className?: string }) {
  const path = usePathname();
  const current = navSection(path);
  const listRef = React.useRef<HTMLUListElement>(null);
  // 좁은 화면에서 옆으로 밀리는 줄이면, 지금 메뉴가 보이게 맞춰 둔다
  React.useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>("[aria-current=page]");
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [path]);
  return (
    <nav aria-label="주요 메뉴" className={className}>
      <ul ref={listRef} className="no-scrollbar flex h-full items-stretch overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const on = current?.label === item.label;
          return (
            <li key={item.label} className="flex">
              <Link
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex shrink-0 items-center px-2.5 text-[14px] font-medium whitespace-nowrap transition-colors outline-offset-[-2px] xl:px-3.5",
                  underline, "after:inset-x-2.5 xl:after:inset-x-3.5",
                  on ? "text-fg after:opacity-100" : "text-fg-2 after:opacity-0 hover:text-fg",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** 헤더 아래 하위 탭 줄. 하위 메뉴가 2개 이상인 상단 메뉴에서만 보인다. */
export function SubNav() {
  const path = usePathname();
  const sec = navSection(path);
  const listRef = React.useRef<HTMLUListElement>(null);
  const here = sec ? navChild(path, sec) : undefined;
  React.useEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [path]);
  if (!sec?.children || sec.children.length < 2) return null;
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
