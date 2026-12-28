"use client";
import { usePendingCount } from "@/components/inbox/use-approval-clock";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, ChevronDown, ChevronsLeft, ChevronsRight, LogIn, LogOut, Moon, Settings, Sun } from "lucide-react";
import { entryLink, workspaceDestination } from "@/lib/entry-navigation";
import { signOut } from "@/features/backend/sign-in";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Logo, LogoMark } from "@/components/brand/logo";
import { useUI } from "@/stores/ui";
import { useData, useMe } from "@/stores/data";
import { Avatar } from "@/components/ui/primitives";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger, Tip } from "@/components/ui/overlay";

export function isActive(path: string, href: string) {
  if (href === "/dashboard") return path === "/dashboard";
  const base = href.split("/").slice(0, 2).join("/");
  return path === href || path.startsWith(base + "/") || path === base;
}

export function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const pending = usePendingCount();
  const [open, setOpen] = React.useState<Record<string, boolean>>({});
  return (
    <nav className="flex flex-col gap-5" aria-label="주요 메뉴">
      {NAV.map((sec, i) => (
        <div key={i}>
          {sec.group && !collapsed && <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-muted uppercase">{sec.group}</div>}
          <ul className="flex flex-col gap-0.5">
            {sec.items.map((item) => {
              const active = item.children ? item.children.some((c) => isActive(path, c.href)) || isActive(path, item.href) : isActive(path, item.href);
              const expanded = open[item.label] ?? active;
              const Icon = item.icon;
              const badge = item.badgeKey === "approvals" && pending > 0 ? pending : null;
              const row = (
                <div className={cn("group flex h-9 items-center gap-2.5 rounded-[9px] px-3 text-[14px] font-medium transition", active ? "bg-surface-2 text-fg" : "text-fg-2 hover:bg-surface-2 hover:text-fg", collapsed && "justify-center px-0")}>
                  <Icon className={cn("size-[18px] shrink-0", active ? "text-primary" : "text-muted group-hover:text-fg-2")} />
                  {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                  {!collapsed && badge && <span className="num rounded-full bg-primary px-1.5 text-[11px] leading-[18px] font-semibold text-primary-fg">{badge}</span>}
                  {!collapsed && item.children && <ChevronDown className={cn("size-4 text-muted transition", expanded && "rotate-180")} />}
                  {collapsed && badge && <span className="absolute top-1 right-1 size-2 rounded-full bg-primary" />}
                </div>
              );
              return (
                <li key={item.label} className="relative">
                  {collapsed ? (
                    <Tip content={item.label} side="right"><Link href={item.href} onClick={onNavigate} className="relative block">{row}</Link></Tip>
                  ) : item.children ? (
                    <button type="button" className="w-full text-left" onClick={() => setOpen((o) => ({ ...o, [item.label]: !expanded }))} aria-expanded={expanded}>{row}</button>
                  ) : (
                    <Link href={item.href} onClick={onNavigate}>{row}</Link>
                  )}
                  {!collapsed && item.children && expanded && (
                    <ul className="mt-0.5 mb-1 ml-[21px] flex flex-col gap-0.5 border-l border-border pl-3">
                      {item.children.map((c) => {
                        const a = path === c.href || (c.href !== item.children![0].href && path.startsWith(c.href)) || (c.href === item.children![0].href && path === c.href);
                        return (
                          <li key={c.href}>
                            <Link href={c.href} onClick={onNavigate} className={cn("block rounded-[7px] px-2.5 py-1.5 text-[13px] transition", a ? "font-medium text-fg" : "text-muted hover:text-fg")}>{c.label}</Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

interface AccountItem { key: string; label: string; icon: React.ReactNode; run: () => void; /** 다른 화면으로 간다 */ page?: boolean }

/**
 * 사용자 메뉴 항목. PC 드롭다운(UserMenu)과 휴대폰의 아래에서 올라오는 메뉴(AccountSheet)가 같이 쓴다.
 * 게스트와 로그인한 사람이 같은 메뉴를 본다(12/28 다라). 맨 아래만 로그인·회원가입과 로그아웃으로 다르다.
 * 내 프로필은 상단 메뉴 MY 커리어에, 게스트 자료 초기화는 환경설정 › 개인정보에, 데모 사용자 고르기는 메뉴에 없는 시그 데모(/demo)에 있다.
 */
export function useAccountMenu() {
  const { user } = useMe();
  const router = useRouter();
  const isGuest = useData((s) => s.isGuest);
  const { theme, setTheme, setTour } = useUI();
  const dark = theme === "dark";
  const sections: AccountItem[][] = [[
    { key: "theme", label: dark ? "라이트 모드" : "다크 모드", icon: dark ? <Sun /> : <Moon />, run: () => setTheme(dark ? "light" : "dark") },
    { key: "settings", label: "환경설정", icon: <Settings />, page: true, run: () => router.push("/settings") },
    { key: "tour", label: "기능 안내", icon: <BookOpen />, run: () => setTour(true) },
  ], [
    isGuest ? { key: "login", label: "로그인·회원가입", icon: <LogIn />, page: true, run: () => {
      const { pathname, search, hash } = window.location;
      router.push(entryLink("/login", workspaceDestination(pathname + search + hash)));
    } } : { key: "logout", label: "로그아웃", icon: <LogOut />, run: () => { signOut(); router.replace("/"); } },
  ]];
  return { user, isGuest, sections };
}

export function UserMenu({ collapsed, compact }: { collapsed?: boolean; compact?: boolean }) {
  const { data } = useMe();
  const { user, isGuest, sections } = useAccountMenu();
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        {compact ? (
          <button className="ml-1 rounded-full" aria-label="사용자 메뉴"><Avatar name={user.name} color={user.avatarColor} src={data?.settings.avatar} size={30} /></button>
        ) : (
        <button className={cn("flex w-full items-center gap-2.5 rounded-[10px] p-2 text-left transition hover:bg-surface-2", collapsed && "justify-center")} aria-label="사용자 메뉴">
          <Avatar name={user.name} color={user.avatarColor} size={32} />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-semibold text-fg">{user.name}{isGuest && <span className="ml-1.5 text-[11px] font-normal text-muted">게스트</span>}</div>
              <div className="truncate text-[11px] text-muted">{user.persona.split(" · ").slice(0, 2).join(" · ")}</div>
            </div>
          )}
        </button>
        )}
      </DropdownTrigger>
      <DropdownContent align={compact ? "end" : "start"} className="w-64">
        <div className="px-2.5 pt-2 pb-2.5">
          <div className="truncate text-[13px] font-semibold text-fg">{user.name}{isGuest && <span className="ml-1.5 text-[11px] font-normal text-muted">게스트</span>}</div>
          <div className="truncate text-[11px] text-muted">{user.persona.split(" · ").slice(0, 2).join(" · ")}</div>
        </div>
        {sections.map((section, i) => (
          <React.Fragment key={i}>
            <DropdownSeparator />
            {section.map((it) => <DropdownItem key={it.key} onSelect={it.run} icon={it.icon}>{it.label}</DropdownItem>)}
          </React.Fragment>
        ))}
      </DropdownContent>
    </Dropdown>
  );
}

export function Sidebar() {
  const { sidebarCollapsed: c, toggleSidebar } = useUI();
  return (
    <aside className={cn("fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-surface transition-[width] duration-200 lg:flex", c ? "w-[72px]" : "w-[252px]")}>
      <div className={cn("flex h-16 shrink-0 items-center px-4", c ? "justify-center" : "justify-between")}>
        <Link href="/dashboard" aria-label="Stable Signal 홈">{c ? <LogoMark size={28} /> : <Logo />}</Link>
        {!c && <button onClick={toggleSidebar} className="rounded-[8px] p-1.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label="사이드바 접기"><ChevronsLeft className="size-4" /></button>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-4 scroll-thin">
        <SidebarNav collapsed={c} />
      </div>
      <div className="shrink-0 border-t border-border p-2">
        {c && <button onClick={toggleSidebar} className="mb-1 flex w-full justify-center rounded-[8px] p-2 text-muted hover:bg-surface-2" aria-label="사이드바 펼치기"><ChevronsRight className="size-4" /></button>}
        <UserMenu collapsed={c} />
      </div>
    </aside>
  );
}
