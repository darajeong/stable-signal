"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Compass, Home, KanbanSquare, UserRound } from "lucide-react";
import { SidebarNav } from "./sidebar";
import { AccountSheet } from "./account-sheet";
import { WorkspaceTracker } from "./workspace-tracker";
import { Header } from "./header";
import { MarketingFooter } from "./marketing";
import { AIPanel, MailCount } from "./ai-panel";
import { useMailNews } from "./use-mail-news";
import { mailPosts } from "@/features/mail-talk";
import { CommandPalette } from "./command";
import { useUI } from "@/stores/ui";
import { ensureSeed, useData, useMe } from "@/stores/data";
import { ReminderClock } from "@/components/reminders/reminder-clock";
import { useAlertSync } from "@/features/backend/alerts";
import { FeatureTour } from "@/components/tour/feature-tour";
import { CareerSaveNotice } from "@/components/career/career-save";
import { useCareerSync } from "@/features/backend/career-sync";
import { usePickSync } from "@/features/backend/mail-pick";
import { settleWorkspace } from "@/features/backend/sign-in";
import { useAccountId } from "@/features/backend/use-backend";
import { Sheet } from "@/components/ui/overlay";
import { Avatar } from "@/components/ui/primitives";
import { Logo } from "@/components/brand/logo";
import { Sig } from "@/components/brand/sig";
import { entryLink, workspaceDestination } from "@/lib/entry-navigation";
import { navSection } from "@/lib/nav";
import { cn } from "@/lib/utils";

function MobileNav() {
  const path = usePathname();
  const { setAiPanel, aiPanelOpen } = useUI();
  const mail = mailPosts(useMailNews(false).untold).length;
  const items = [
    { href: "/dashboard", label: "홈", icon: Home },
    { href: "/jobs", label: "직무 탐색", icon: Compass },
    { href: "#ai", label: "AI 매니저", icon: null },
    { href: "/applications", label: "지원 관리", icon: KanbanSquare },
    { href: "/career/profile", label: "MY", icon: UserRound },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="하단 메뉴">
      {items.map((it) => {
        const active = it.href === "/dashboard" ? path === it.href : it.href === "/career/profile" ? /^\/(career|my|settings)(\/|$)/.test(path) : navSection(path)?.href === it.href;
        if (it.href === "#ai") return (
          <button key={it.label} onClick={() => setAiPanel(!aiPanelOpen)} aria-label={mail ? `AI 매니저, 메일로 온 공고 ${mail}개` : undefined} className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-primary">
            <span className="relative -mt-5 rounded-full border border-border bg-surface p-1 shadow-[var(--shadow-md)]"><Sig size={34} mood="happy" />{mail > 0 && <MailCount n={mail} />}</span>
            {it.label}
          </button>
        );
        const Icon = it.icon!;
        return (
          <Link key={it.href} href={it.href} className={cn("flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium", active ? "text-fg" : "text-muted")}>
            <Icon className={cn("size-5", active && "text-primary")} />{it.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** 휴대폰 전체 메뉴. 헤더 오른쪽 끝 버튼을 누르면 오른쪽에서 열린다 */
function MobileDrawer() {
  const { mobileMenuOpen, setMobileMenu, setAccountMenu } = useUI();
  const { user, data } = useMe();
  const isGuest = useData((s) => s.isGuest);
  const close = () => setMobileMenu(false);
  return (
    <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenu} side="right" slide width={300} title={<Logo size={28} />}>
      <div className="flex h-full flex-col">
        <div className="flex-1 p-3"><Link href="/dashboard" onClick={close} className="mb-3 flex h-9 items-center gap-2.5 rounded-[9px] px-3 text-[14px] font-medium text-fg-2 hover:bg-surface-2 hover:text-fg"><Home className="size-[18px] text-muted" />홈</Link><SidebarNav onNavigate={close} /></div>
        <div className="border-t border-border p-2">
          <button type="button" onClick={() => { close(); setAccountMenu(true); }} aria-haspopup="dialog" className="flex w-full items-center gap-2.5 rounded-[10px] p-2 text-left transition hover:bg-surface-2">
            <Avatar name={user.name} color={user.avatarColor} src={data?.settings.avatar} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-fg">{user.name}{isGuest && <span className="ml-1.5 text-[11px] font-normal text-muted">게스트</span>}</span>
              <span className="block truncate text-[11px] text-muted">{user.persona.split(" · ").slice(0, 2).join(" · ")}</span>
            </span>
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/** 화면을 그리지 않고, 매일 아침 알림과 공고 고르기에 쓸 정보, 계정에 저장하는 내 경험을 서버와 맞춘다 */
function AlertSync() { useAlertSync(); usePickSync(); useCareerSync(); return null; }

/**
 * 처음 로그인해 아직 이름을 묻지 않은 사람은 안내 화면(/onboarding)으로 보내고, 마치면 보던 화면으로 돌아온다.
 * 첫 화면에서 붙여넣은 공고를 분석하는 중이거나 알림의 단추로 공고를 열었으면 막지 않고, 다음 화면으로 갈 때 묻는다.
 */
function useFirstVisit(ready: boolean) {
  const router = useRouter();
  const path = usePathname();
  const { data, mine } = useMe();
  const first = ready && mine && !!data && data.profile.name === undefined && path !== "/jobs/analyze" && path !== "/jobs/mail";
  React.useEffect(() => { if (first) router.replace(entryLink("/onboarding", path === "/dashboard" ? null : workspaceDestination(path + window.location.search))); }, [first, path, router]);
  return first;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const hydrated = useData((s) => s.hydrated);
  const workspace = useData((s) => s.byUser[s.currentUserId]?.workspaceId ?? s.currentUserId);
  const hasData = useData((s) => !!s.byUser[s.currentUserId]);
  const accountId = useAccountId(); // 로그인·로그아웃하거나 계정이 만료되면 바로 맞는 작업 공간을 연다
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  React.useEffect(() => {
    if (!hydrated) return;
    settleWorkspace();
    ensureSeed();
  }, [hydrated, accountId]);

  const first = useFirstVisit(mounted && hydrated);

  if (!mounted || !hydrated || !hasData || first) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="flex flex-col items-center gap-3 text-center">
          <Sig size={64} mood="working" animate />
          <div className="text-[13px] text-muted">작업 공간을 불러오는 중…</div>
        </div>
      </div>
    );
  }

  return (
    <div key={workspace} className="min-h-screen bg-bg">
      <div>
        <React.Suspense><WorkspaceTracker key={workspace} /></React.Suspense>
        <AlertSync />
        <ReminderClock />
        <Header />
        <main className="mx-auto w-full max-w-[1440px] px-4 pt-6 pb-16 md:px-8 md:pt-8">{children}</main>
        {/* 랜딩과 같은 아래 정보. 휴대폰은 하단 메뉴에 가리지 않게 여백을 둔다 */}
        <MarketingFooter inApp className="pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0" />
      </div>
      <React.Suspense><AIPanel /></React.Suspense>
      <CommandPalette />
      <MobileNav />
      <MobileDrawer />
      <AccountSheet />
      <CareerSaveNotice />
      <FeatureTour />
    </div>
  );
}
