"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, ChevronRight, FlaskConical, Menu, Moon, Search, Sun, CheckCheck } from "lucide-react";
import { crumbs } from "@/lib/nav";
import { cn, fromNow } from "@/lib/utils";
import { useUI } from "@/stores/ui";
import { useData, useMe } from "@/stores/data";
import { Avatar, Badge, Kbd } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger, Tip } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { LogoMark } from "@/components/brand/logo";

export function NotificationCenter() {
  const { data } = useMe();
  const markRead = useData((s) => s.markRead);
  const { notifOpen, setNotif } = useUI();
  const router = useRouter();
  const list = data?.notifications ?? [];
  const unread = list.filter((n) => !n.read).length;
  return (
    <Popover open={notifOpen} onOpenChange={setNotif}>
      <PopoverTrigger asChild>
        <button className="relative inline-flex size-9 items-center justify-center rounded-[9px] text-fg-2 hover:bg-surface-2 hover:text-fg" aria-label={`알림 ${unread}건`}>
          <Bell className="size-[18px]" />
          {unread > 0 && <span className="num absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[10px] font-bold text-white">{unread}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[380px] max-w-[calc(100vw-24px)] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="text-[14px] font-semibold">알림 센터</div>
          <button onClick={() => markRead()} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg"><CheckCheck className="size-3.5" />모두 읽음</button>
        </div>
        <div className="max-h-[420px] overflow-y-auto scroll-thin">
          {list.length === 0 && <div className="p-8 text-center text-[13px] text-muted">새로운 알림이 없어요.</div>}
          {list.slice(0, 20).map((n) => (
            <button key={n.id} onClick={() => { markRead(n.id); setNotif(false); if (n.href) router.push(n.href); }} className={cn("flex w-full gap-3 border-b border-border px-4 py-3 text-left transition last:border-0 hover:bg-surface-2", !n.read && "bg-primary-surface/40")}>
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.kind === "ACTION" ? "bg-primary" : n.kind === "HOLD" ? "bg-warning" : "bg-muted", n.read && "opacity-30")} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-fg">{n.title}</span>
                <span className="mt-0.5 block text-[12px] text-fg-2">{n.body}</span>
                <span className="mt-1 block text-[11px] text-muted">{fromNow(n.at)}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5">
          <span className="text-[11px] text-muted">SILENT 결과는 알림 없이 기록만 남아요.</span>
          <button onClick={() => { setNotif(false); router.push("/inbox"); }} className="shrink-0 text-[12px] font-medium text-primary hover:underline">전체 보기 →</button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function Header() {
  const path = usePathname();
  const c = crumbs(path);
  const { theme, setTheme, setCmd, setAiPanel, aiPanelOpen, setMobileMenu } = useUI();
  const { user, data } = useMe();
  const router = useRouter();
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-bg/85 px-4 backdrop-blur-md md:px-6">
      <button className="rounded-[8px] p-1.5 text-fg-2 hover:bg-surface-2 lg:hidden" onClick={() => setMobileMenu(true)} aria-label="전체 메뉴"><Menu className="size-5" /></button>
      <Link href="/dashboard" className="lg:hidden" aria-label="홈"><LogoMark size={26} /></Link>
      <nav aria-label="현재 위치" className="hidden min-w-0 items-center gap-1.5 text-[13px] md:flex">
        {c.map((x, i) => (
          <React.Fragment key={i}>
            {i > 0 && <ChevronRight className="size-3.5 text-muted" />}
            <span className={cn("truncate", i === c.length - 1 ? "font-medium text-fg" : "text-muted")}>{x}</span>
          </React.Fragment>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-1.5">
        <button onClick={() => setCmd(true)} className="hidden h-9 w-[260px] items-center gap-2 rounded-[10px] border border-border bg-surface px-3 text-[13px] text-muted transition hover:border-border-strong md:flex" aria-label="통합 검색">
          <Search className="size-4" />
          <span className="flex-1 text-left">기업, 공고, 메뉴 검색</span>
          <Kbd>⌘</Kbd><Kbd>K</Kbd>
        </button>
        <button onClick={() => setCmd(true)} className="inline-flex size-9 items-center justify-center rounded-[9px] text-fg-2 hover:bg-surface-2 md:hidden" aria-label="검색"><Search className="size-[18px]" /></button>
        <Tip content="모든 데이터는 데모용 Mock 데이터입니다. 실제 발송·지원·결제는 일어나지 않아요.">
          <Link href="/demo"><Badge tone="warning" className="hidden h-7 cursor-pointer sm:inline-flex"><FlaskConical />데모 모드</Badge></Link>
        </Tip>
        <NotificationCenter />
        <Tip content={theme === "dark" ? "라이트 모드" : "다크 모드"}>
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="inline-flex size-9 items-center justify-center rounded-[9px] text-fg-2 hover:bg-surface-2 hover:text-fg" aria-label="테마 전환">
            {theme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
          </button>
        </Tip>
        <Button variant={aiPanelOpen ? "soft" : "secondary"} size="sm" onClick={() => setAiPanel(!aiPanelOpen)} className="hidden gap-1.5 pl-1.5 sm:inline-flex" aria-pressed={aiPanelOpen}>
          <Sig size={24} mood="happy" />AI 매니저
        </Button>
        <button onClick={() => router.push("/settings")} className="ml-1 hidden md:block" aria-label="프로필"><Avatar name={user.name} color={user.avatarColor} src={data?.settings.avatar} size={30} /></button>
      </div>
    </header>
  );
}
