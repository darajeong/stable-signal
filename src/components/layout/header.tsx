"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Menu, Search, CheckCheck, CheckCircle2 } from "lucide-react";
import { notificationHref } from "@/features/agent/inbox";
import { cn, fromNow } from "@/lib/utils";
import { useBellCount, usePendingCount } from "@/components/inbox/use-approval-clock";
import { useUI } from "@/stores/ui";
import { useData, useMe } from "@/stores/data";
import { Popover, PopoverContent, PopoverTrigger, Tip } from "@/components/ui/overlay";
import { Logo, LogoMark } from "@/components/brand/logo";
import { TopNav } from "./top-nav";
import { UserMenu } from "./sidebar";
import { Avatar } from "@/components/ui/primitives";

export function NotificationCenter() {
  const { data } = useMe();
  const markRead = useData((s) => s.markRead);
  const { notifOpen, setNotif } = useUI();
  const router = useRouter();
  const pending = usePendingCount();
  const list = data?.notifications ?? [];
  const count = useBellCount();
  return (
    <Popover open={notifOpen} onOpenChange={setNotif}>
      <PopoverTrigger asChild>
        <button className="relative inline-flex size-9 items-center justify-center rounded-[9px] text-fg-2 hover:bg-surface-2 hover:text-fg" aria-label={`확인할 알림 ${count}건`}>
          <Bell className="size-[18px]" />
          {count > 0 && <span className="num absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[10px] font-bold text-white">{count}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[380px] max-w-[calc(100vw-24px)] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="text-[14px] font-semibold">알림 센터</div>
          <button onClick={() => markRead()} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg"><CheckCheck className="size-3.5" />모두 읽음</button>
        </div>
        {pending > 0 && (
          <button onClick={() => { setNotif(false); router.push("/inbox?tab=approvals"); }} className="flex w-full items-center gap-2 border-b border-border bg-primary-surface px-4 py-2.5 text-left text-[13px] font-medium text-primary hover:underline">
            <CheckCircle2 className="size-4" /><span className="flex-1">승인 대기 <span className="num">{pending}</span>건</span>확인하기 →
          </button>
        )}
        <div className="max-h-[420px] overflow-y-auto scroll-thin">
          {list.length === 0 && <div className="p-8 text-center text-[13px] text-muted">새로운 알림이 없어요.</div>}
          {list.slice(0, 20).map((n) => (
            <button key={n.id} onClick={() => { markRead(n.id); setNotif(false); const href = data ? notificationHref(n, data) : n.href; if (href) router.push(href); }} className={cn("flex w-full gap-3 border-b border-border px-4 py-3 text-left transition last:border-0 hover:bg-surface-2", !n.read && "bg-primary-surface/40")}>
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
          <span className="text-[11px] text-muted">챙길 일이 없는 소식은 기록만 남아요.</span>
          <button onClick={() => { setNotif(false); router.push("/inbox"); }} className="shrink-0 text-[12px] font-medium text-primary hover:underline">전체 보기 →</button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function Header() {
  const { setCmd, setMobileMenu, setAccountMenu } = useUI();
  const { user, data } = useMe();
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md">
      {/* 한 줄: 로고 · 상단 메뉴(로고 바로 옆, PC만) · 검색·알림·프로필(오른쪽 끝).
          좁은 화면에서는 상단 메뉴 대신 오른쪽 끝 버튼이 전체 메뉴(app-shell의 MobileDrawer)를,
          그 옆 프로필이 아래에서 올라오는 사용자 메뉴(AccountSheet)를 연다. PC의 프로필은 드롭다운.
          안쪽 폭과 좌우 여백은 본문(main)과 같아서 로고가 본문 왼쪽 끝, 아이콘이 오른쪽 끝에 맞는다.
          바깥 relative: 상단 메뉴의 전체 메뉴판이 이 줄 바로 아래 전체 폭으로 펼쳐지는 기준 */}
      <div className="relative h-14">
        <div className="mx-auto flex h-full w-full max-w-[1440px] items-center gap-3 px-4 md:px-8">
          <Link href="/dashboard" aria-label="Stable Signal 홈" className="shrink-0"><span className="sm:hidden"><LogoMark size={26} /></span><span className="hidden sm:inline"><Logo /></span></Link>
          <TopNav className="ml-6 hidden lg:block xl:ml-10" />
          <div className="ml-auto flex shrink-0 items-center gap-1">
          <Tip content="통합 검색 (Ctrl/⌘+K)">
            <button onClick={() => setCmd(true)} className="inline-flex size-9 items-center justify-center rounded-[9px] text-fg-2 hover:bg-surface-2 hover:text-fg" aria-label="통합 검색"><Search className="size-[18px]" /></button>
          </Tip>
          <NotificationCenter />
            <div className="ml-1 hidden lg:block"><UserMenu compact /></div>
            <button type="button" onClick={() => setAccountMenu(true)} aria-label="사용자 메뉴" aria-haspopup="dialog" className="ml-1 rounded-full lg:hidden"><Avatar name={user.name} color={user.avatarColor} src={data?.settings.avatar} size={30} /></button>
            <button type="button" onClick={() => setMobileMenu(true)} aria-label="전체 메뉴" aria-haspopup="dialog" className="-mr-2 ml-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-[9px] text-fg-2 hover:bg-surface-2 hover:text-fg lg:hidden"><Menu className="size-5" /></button>
          </div>
        </div>
      </div>
    </header>
  );
}
