"use client";
import { approvalForDisplay } from "@/features/agent/inbox";
import { useApprovalClock, usePendingCount } from "@/components/inbox/use-approval-clock";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BellRing, ChevronDown, ChevronsLeft, ChevronsRight, FlaskConical, LogOut, Moon, RefreshCw, Settings, Star, Sun, UserRoundCog } from "lucide-react";
import { AUTH_DESTINATION_KEY, PENDING_ANALYZE_KEY, entryLink, workspaceDestination } from "@/lib/entry-navigation";
import { leaveAccount } from "@/features/backend/account";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Logo, LogoMark } from "@/components/brand/logo";
import { useUI } from "@/stores/ui";
import { useData, useMe } from "@/stores/data";
import { COMPANIES } from "@/mocks/companies";
import { USERS } from "@/mocks/users";
import { Avatar, CompanyMark } from "@/components/ui/primitives";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger, Tip } from "@/components/ui/overlay";
import { toast } from "sonner";

export function isActive(path: string, href: string) {
  if (href === "/dashboard") return path === "/dashboard";
  const base = href.split("/").slice(0, 2).join("/");
  return path === href || path.startsWith(base + "/") || path === base;
}

export function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const { data } = useMe();
  const now = useApprovalClock(data?.approvals);
  const pending = data?.approvals.filter(a => approvalForDisplay(a, data.knownVersions, now).status === "대기").length ?? 0;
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

export function RecentAndFavorites({ onNavigate }: { onNavigate?: () => void }) {
  const { data } = useMe();
  if (!data) return null;
  const recent = [...data.applications].filter((a) => !["불합격", "지원 철회"].includes(a.stage)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  const favs = data.favoriteCompanies.map((id) => COMPANIES.find((c) => c.id === id)!).filter(Boolean);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-muted uppercase">최근 지원 기업</div>
        <ul className="flex flex-col gap-0.5">
          {recent.map((a) => {
            const co = COMPANIES.find((c) => c.id === a.companyId)!;
            return (
              <li key={a.id}>
                <Link href={`/applications/${a.id}`} onClick={onNavigate} className="flex items-center gap-2.5 rounded-[9px] px-3 py-1.5 text-[13px] text-fg-2 hover:bg-surface-2 hover:text-fg">
                  <CompanyMark name={co.name} color={co.color} size={20} className="rounded-[6px]" />
                  <span className="truncate">{co.name}</span>
                  <span className="ml-auto text-[11px] text-muted">{a.stage}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <div>
        <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-muted uppercase">즐겨찾기</div>
        <ul className="flex flex-col gap-0.5">
          {favs.map((co) => (
            <li key={co.id}>
              <Link href={`/companies/${co.id}`} onClick={onNavigate} className="flex items-center gap-2.5 rounded-[9px] px-3 py-1.5 text-[13px] text-fg-2 hover:bg-surface-2 hover:text-fg">
                <Star className="size-3.5 fill-warning text-warning" />
                <span className="truncate">{co.name}</span>
              </Link>
            </li>
          ))}
          {!favs.length && <li className="px-3 text-[12px] text-muted">기업 상세에서 ☆를 눌러 추가하세요.</li>}
        </ul>
      </div>
    </div>
  );
}

export function UserMenu({ collapsed, compact }: { collapsed?: boolean; compact?: boolean }) {
  const { user } = useMe();
  const router = useRouter();
  const { switchUser, resetUser, logout, isGuest } = useData();
  const { theme, setTheme } = useUI();
  const { data } = useMe();
  const pending = usePendingCount();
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
        <DropdownSeparator />
        <DropdownItem icon={<BellRing className="text-primary" />} onSelect={() => router.push(pending ? "/inbox?tab=approvals" : "/inbox")}>
          <span className="flex-1">알림·승인</span>{pending > 0 && <span className="text-[11px] font-medium text-primary">승인 대기 <span className="num">{pending}</span></span>}
        </DropdownItem>
        <DropdownItem icon={<FlaskConical className="text-warning" />} onSelect={() => router.push("/demo")}>
          <span className="flex-1">시그 데모</span><span className="text-[11px] text-muted">이벤트 시뮬레이터</span>
        </DropdownItem>
        <DropdownSeparator />
        <DropdownLabel>데모 사용자 전환 (가상 프로필)</DropdownLabel>
        {USERS.map((u) => (
          <DropdownItem key={u.id} onSelect={() => { switchUser(u.id); toast.success(`${u.name} 데모 사용자로 전환했어요.`, { description: "사용자별 데이터는 서로 분리되어 있어요." }); router.push("/dashboard"); }} icon={<Avatar name={u.name} color={u.avatarColor} size={18} />}>
            <span className="flex-1">{u.name}</span>
            {u.id === user.id && <span className="text-[11px] text-primary">현재</span>}
          </DropdownItem>
        ))}
        <DropdownSeparator />
        <DropdownItem icon={theme === "dark" ? <Sun /> : <Moon />} onSelect={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "라이트 모드" : "다크 모드"}</DropdownItem>
        <DropdownItem icon={<UserRoundCog />} onSelect={() => router.push("/career/profile")}>내 프로필</DropdownItem>
        <DropdownItem icon={<Settings />} onSelect={() => router.push("/settings")}>환경설정</DropdownItem>
        <DropdownItem icon={<RefreshCw />} onSelect={() => { if (!window.confirm(`${user.name}의 데모 데이터를 처음으로 되돌릴까요? 다른 데모 사용자의 자료는 그대로 남아요.`)) return; resetUser(); toast("현재 사용자의 데모 데이터를 초기화했어요."); }}>데모 데이터 초기화</DropdownItem>
        <DropdownSeparator />
        {isGuest && <DropdownItem onSelect={() => {
          const { pathname, search, hash } = window.location;
          router.push(entryLink("/login", workspaceDestination(pathname + search + hash)));
        }}>로그인·회원가입</DropdownItem>}
        <DropdownItem icon={<LogOut />} onSelect={() => {
          sessionStorage.removeItem(AUTH_DESTINATION_KEY);
          sessionStorage.removeItem(PENDING_ANALYZE_KEY);
          void leaveAccount();
          logout();
          router.replace("/");
        }}>{isGuest ? "게스트 체험 종료" : "로그아웃"}</DropdownItem>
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
        {!c && <div className="mt-6"><RecentAndFavorites /></div>}
      </div>
      <div className="shrink-0 border-t border-border p-2">
        {c && <button onClick={toggleSidebar} className="mb-1 flex w-full justify-center rounded-[8px] p-2 text-muted hover:bg-surface-2" aria-label="사이드바 펼치기"><ChevronsRight className="size-4" /></button>}
        <UserMenu collapsed={c} />
      </div>
    </aside>
  );
}
