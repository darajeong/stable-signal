"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Compass, Home, KanbanSquare, UserRound } from "lucide-react";
import { SidebarNav, RecentAndFavorites, UserMenu } from "./sidebar";
import { WorkspaceTracker } from "./workspace-tracker";
import { Header } from "./header";
import { MarketingFooter } from "./marketing";
import { AIPanel } from "./ai-panel";
import { CommandPalette } from "./command";
import { useUI } from "@/stores/ui";
import { ensureSeed, useData } from "@/stores/data";
import { ReminderClock } from "@/components/reminders/reminder-clock";
import { useAlertSync } from "@/features/backend/alerts";
import { settleWorkspace } from "@/features/backend/sign-in";
import { useAccountId } from "@/features/backend/use-backend";
import { Sheet } from "@/components/ui/overlay";
import { Logo } from "@/components/brand/logo";
import { Sig } from "@/components/brand/sig";
import { cn } from "@/lib/utils";

function MobileNav() {
  const path = usePathname();
  const { setAiPanel, aiPanelOpen } = useUI();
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
        const active = it.href !== "#ai" && (path === it.href || path.startsWith(it.href.split("/").slice(0, 2).join("/") + "/") || (it.href === "/career/profile" && (path.startsWith("/career") || path.startsWith("/my") || path.startsWith("/settings"))));
        if (it.href === "#ai") return (
          <button key={it.label} onClick={() => setAiPanel(!aiPanelOpen)} className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-primary">
            <span className="-mt-5 rounded-full border border-border bg-surface p-1 shadow-[var(--shadow-md)]"><Sig size={34} mood="happy" /></span>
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

function MobileDrawer() {
  const { mobileMenuOpen, setMobileMenu } = useUI();
  const close = () => setMobileMenu(false);
  return (
    <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenu} side="left" width={300} title={<Logo size={24} />}>
      <div className="flex h-full flex-col">
        <div className="flex-1 p-3"><Link href="/dashboard" onClick={close} className="mb-3 flex h-9 items-center gap-2.5 rounded-[9px] px-3 text-[14px] font-medium text-fg-2 hover:bg-surface-2 hover:text-fg"><Home className="size-[18px] text-muted" />홈</Link><SidebarNav onNavigate={close} /><div className="mt-6"><RecentAndFavorites onNavigate={close} /></div></div>
        <div className="border-t border-border p-2"><UserMenu /></div>
      </div>
    </Sheet>
  );
}

/** 화면을 그리지 않고, 매일 아침 알림에 쓸 정보만 서버와 맞춘다 */
function AlertSync() { useAlertSync(); return null; }

export function AppShell({ children }: { children: React.ReactNode }) {
  const hydrated = useData((s) => s.hydrated);
  const workspace = useData((s) => s.byUser[s.currentUserId]?.workspaceId ?? s.currentUserId);
  const hasData = useData((s) => !!s.byUser[s.currentUserId]);
  const accountId = useAccountId(); // 로그인·로그아웃하거나 계정이 만료되면 바로 맞는 작업 공간을 연다
  const router = useRouter();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  React.useEffect(() => {
    if (!hydrated) return;
    if (settleWorkspace()) {
      toast("로그인이 끝나서 데모 화면으로 바꿨어요.", {
        description: "다시 로그인하면 내 자료를 이어서 볼 수 있어요.",
        action: { label: "로그인", onClick: () => router.push("/login") },
      });
    }
    ensureSeed();
  }, [hydrated, accountId, router]);


  if (!mounted || !hydrated || !hasData) {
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
    </div>
  );
}
