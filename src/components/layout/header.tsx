"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Menu, Search, CheckCheck, CheckCircle2, Loader2 } from "lucide-react";
import { notificationHref } from "@/features/agent/inbox";
import { cn, fromNow } from "@/lib/utils";
import { alertName, freshAlerts, newestAlert, newsOf, useSentAlerts } from "@/features/backend/sent-alerts";
import type { AlertRow } from "@/features/backend/alerts";
import { useBellCount, usePendingCount } from "@/components/inbox/use-approval-clock";
import { useUI } from "@/stores/ui";
import { useData, useMe } from "@/stores/data";
import { Popover, PopoverContent, PopoverTrigger, Tip } from "@/components/ui/overlay";
import { Logo, LogoMark } from "@/components/brand/logo";
import { TopNav } from "./top-nav";
import { UserMenu } from "./sidebar";
import { Avatar } from "@/components/ui/primitives";

/** 종 버튼: 사이트 알림과 슬랙으로 보낸 알림을 최신순으로 보여 준다. 모두 보는 곳은 받은 알림(/inbox) */
export function NotificationCenter() {
  const { data, mine } = useMe();
  const markRead = useData((s) => s.markRead);
  const { notifOpen, setNotif } = useUI();
  const router = useRouter();
  const pending = usePendingCount();
  const sent = useSentAlerts(notifOpen);
  const list = newsOf(data?.notifications ?? [], sent.rows);
  // 슬랙으로 온 새 소식도 센다. 목록을 닫거나 '모두 읽음'을 누르면 본 것으로 적는다
  const update = useData((s) => s.update);
  const fresh = mine && sent.to === "mine" ? freshAlerts(sent.rows, data?.alertsSeenAt, data?.notifications) : [];
  const freshIds = new Set(fresh.map((a) => a.id));
  const seen = () => { const at = mine ? newestAlert(sent.rows, data?.alertsSeenAt) : undefined; if (at) update(() => ({ alertsSeenAt: at })); };
  const toggle = (open: boolean) => { if (!open) seen(); setNotif(open); };
  const count = useBellCount() + fresh.length;
  return (
    <Popover open={notifOpen} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <button className="relative inline-flex size-9 items-center justify-center rounded-[9px] text-fg-2 hover:bg-surface-2 hover:text-fg" aria-label={`확인할 알림 ${count}건`}>
          <Bell className="size-[18px]" />
          {count > 0 && <span className="num absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[10px] font-bold text-white">{count}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[380px] max-w-[calc(100vw-24px)] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="text-[14px] font-semibold">받은 알림</div>
          <button onClick={() => { markRead(); seen(); }} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg"><CheckCheck className="size-3.5" />모두 읽음</button>
        </div>
        {pending > 0 && (
          <button onClick={() => { toggle(false); router.push("/inbox?tab=approvals"); }} className="flex w-full items-center gap-2 border-b border-border bg-primary-surface px-4 py-2.5 text-left text-[13px] font-medium text-primary hover:underline">
            <CheckCircle2 className="size-4" /><span className="flex-1">승인 대기 <span className="num">{pending}</span>건</span>확인하기 →
          </button>
        )}
        <div className="max-h-[420px] overflow-y-auto scroll-thin">
          {sent.loading && <p role="status" className="flex items-center gap-2 border-b border-border px-4 py-3 text-[12px] text-muted last:border-0"><Loader2 className="size-3.5 animate-spin" />슬랙으로 보낸 알림을 불러오는 중… (길면 1분쯤 걸려요)</p>}
          {sent.failed && <p className="border-b border-border px-4 py-3 text-[12px] text-warning last:border-0">슬랙으로 보낸 알림을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>}
          {list.length === 0 && !sent.loading && !sent.failed && (mine && sent.to === "none"
            ? <div className="p-6 text-center text-[13px] text-muted">새로운 알림이 없어요.<br />내 슬랙을 연결하면 메일에서 고른 공고와 면접 소식이 여기에도 모여요.<Link href="/settings#slack" onClick={() => setNotif(false)} className="mt-2 block font-medium text-primary hover:underline">내 슬랙 연결하기</Link></div>
            : <div className="p-8 text-center text-[13px] text-muted">새로운 알림이 없어요.</div>)}
          {list.map(({ site: n, sent: a }) => a ? <SentRow key={a.id} a={a} fresh={freshIds.has(a.id)} onGo={() => toggle(false)} /> : (
            <button key={n.id} onClick={() => { markRead(n.id); toggle(false); const href = data ? notificationHref(n, data) : n.href; if (href) router.push(href); }} className={cn("flex w-full gap-3 border-b border-border px-4 py-3 text-left transition last:border-0 hover:bg-surface-2", !n.read && "bg-primary-surface/40")}>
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
          <button onClick={() => { toggle(false); router.push("/inbox"); }} className="shrink-0 text-[12px] font-medium text-primary hover:underline">전체 보기 →</button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** 슬랙으로 보낸 알림 한 줄. 누르면 그 알림이 가리키는 곳으로, 없으면 받은 알림으로 간다 */
function SentRow({ a, fresh, onGo }: { a: AlertRow; /** 아직 보지 않은 소식인지 */ fresh: boolean; onGo: () => void }) {
  const [title, ...rest] = a.text.split("\n"), url = a.detail.url, name = alertName(a);
  const row = { onClick: onGo, className: "flex w-full gap-3 border-b border-border px-4 py-3 text-left transition last:border-0 hover:bg-surface-2" };
  const body = <>
    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", fresh ? "bg-primary" : "bg-muted opacity-30")} />
    <span className="min-w-0 flex-1">
      <span className="block text-[13px] font-medium text-fg [overflow-wrap:anywhere]">{title}</span>
      {rest.length > 0 && <span className="mt-0.5 line-clamp-2 text-[12px] text-fg-2 [overflow-wrap:anywhere]">{rest.filter(Boolean).join(" · ")}</span>}
      <span className="mt-1 block text-[11px] text-muted">{[name, fromNow(a.created_at), a.status !== "보냄" && a.status].filter(Boolean).join(" · ")}</span>
    </span>
  </>;
  return url && !url.startsWith("/") ? <a href={url} target="_blank" rel="noreferrer" {...row}>{body}</a> : <Link href={url ?? "/inbox"} {...row}>{body}</Link>;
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
          <Link href="/dashboard" aria-label="Stable Signal 홈" className="shrink-0"><span className="sm:hidden"><LogoMark size={32} /></span><span className="hidden sm:inline"><Logo /></span></Link>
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
