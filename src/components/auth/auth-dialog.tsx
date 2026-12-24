"use client";
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { LogoMark } from "@/components/brand/logo";
import { useData } from "@/stores/data";
import { demoUserId, LOCAL_WORKSPACE } from "@/lib/my-workspace";
import { supabase, type Provider } from "@/lib/supabase";
import { currentAccount, leaveAccount } from "@/features/backend/account";
import { cn } from "@/lib/utils";
import { LOGIN_OPTIONS as OPTIONS } from "@/components/auth/providers";
import { AUTH_DESTINATION_KEY, PENDING_ANALYZE_KEY } from "@/lib/entry-navigation";
import { ANALYZE_KEY } from "@/components/dashboard/analyze-input";

/** 로그인 뒤 이어서 분석할 공고를 잠시 담아 두는 곳 (OAuth로 다른 사이트에 다녀와도 같은 탭이면 남는다) */
const stamp = () => Date.now();

/**
 * 러버블의 '계정 만들기' 화면 같은 로그인 창.
 * pendingText가 있으면 로그인을 마친 뒤 그 공고로 바로 분석을 이어 간다.
 */
export function AuthDialog({ open, onOpenChange, pendingText }: { open: boolean; onOpenChange: (v: boolean) => void; pendingText?: string }) {
  const router = useRouter();
  const login = useData((s) => s.login);
  const [mode, setMode] = React.useState<"signup" | "login">("signup");
  const [pending, setPending] = React.useState<Provider | "guest" | null>(null);
  const real = supabase() !== null;

  const keepText = () => {
    if (pendingText?.trim()) sessionStorage.setItem(PENDING_ANALYZE_KEY, JSON.stringify({ text: pendingText, segment: "경력" }));
    else sessionStorage.removeItem(PENDING_ANALYZE_KEY);
  };
  // 로그인 뒤 갈 곳: 넣어 둔 공고가 있으면 분석, 없으면 가입은 온보딩·로그인은 대시보드
  const continueAfterLogin = (userId: string, guest: boolean) => {
    const raw = sessionStorage.getItem(PENDING_ANALYZE_KEY);
    if (raw) {
      sessionStorage.removeItem(PENDING_ANALYZE_KEY);
      sessionStorage.setItem(ANALYZE_KEY, raw);
      router.push(`/jobs/analyze?t=${stamp()}`);
      return;
    }
    const onboarded = useData.getState().byUser[userId]?.onboarded;
    router.push(!guest && (mode === "signup" || !onboarded) ? "/onboarding" : "/dashboard");
  };

  const choose = async (id: Provider | "guest") => {
    if (pending) return;
    setPending(id);
    keepText();
    if (id !== "guest" && real) {
      sessionStorage.setItem(AUTH_DESTINATION_KEY, JSON.stringify({ signup: mode === "signup" }));
      const { error } = await supabase()!.auth.signInWithOAuth({ provider: id, options: { redirectTo: `${window.location.origin}/auth/callback` } });
      if (error) {
        toast.error("로그인 화면을 열지 못했어요.", { description: error.message });
        sessionStorage.removeItem(AUTH_DESTINATION_KEY);
        setPending(null);
      }
      return;
    }
    if (currentAccount()) void leaveAccount();
    setTimeout(() => {
      const userId = id === "guest" ? demoUserId(useData.getState().currentUserId) : LOCAL_WORKSPACE;
      login(userId, id === "guest");
      toast.success(id === "guest" ? "게스트로 시작했어요." : `${OPTIONS.find((o) => o.id === id)?.label} 계정으로 계속했어요 (시뮬레이션).`, { description: id === "guest" ? undefined : "지금은 실제 계정 인증 없이 빈 작업 공간으로 들어가요." });
      setPending(null);
      onOpenChange(false);
      continueAfterLogin(userId, id === "guest");
    }, 500);
  };

  return (
    <D.Root open={open} onOpenChange={(v) => { if (!v) setPending(null); onOpenChange(v); }}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[80] bg-black/30 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <D.Content className="fixed top-1/2 left-1/2 z-[81] w-[calc(100vw-24px)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-[28px] bg-surface px-8 pt-9 pb-8 shadow-pop outline-none data-[state=open]:animate-slide-up sm:px-10">
          <D.Close className="absolute top-5 right-5 rounded-full p-1.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label="닫기"><X className="size-4" /></D.Close>
          <LogoMark size={52} className="rounded-[14px]" />
          <D.Title className="mt-6 text-[28px] font-[560] tracking-[-0.03em] text-fg">{mode === "signup" ? "계정 만들기" : "로그인"}</D.Title>
          <D.Description className="mt-1.5 text-[14px] text-fg-2">
            {pendingText?.trim() ? "로그인하면 붙여넣은 공고를 바로 분석해 드려요." : "로그인하면 내 경력으로 직무 적합도를 분석할 수 있어요."}
          </D.Description>
          <div className="mt-7 space-y-3">
            {OPTIONS.map((o) => (
              <button key={o.id} type="button" onClick={() => void choose(o.id)} disabled={!!pending}
                className={cn("relative flex h-12 w-full items-center justify-center rounded-full border border-border-strong bg-surface text-[15px] font-medium text-fg transition hover:bg-surface-2 disabled:opacity-60")}>
                <span className="absolute left-5">{pending === o.id ? <Loader2 className="size-5 animate-spin" /> : o.icon}</span>
                {o.label}로 계속하기
              </button>
            ))}
          </div>
          <div className="my-6 flex items-center gap-3 text-[12px] text-muted"><span className="h-px flex-1 bg-border" />또는<span className="h-px flex-1 bg-border" /></div>
          <button type="button" onClick={() => void choose("guest")} disabled={!!pending} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-fg text-[15px] font-medium text-bg transition hover:opacity-90 disabled:opacity-60">
            {pending === "guest" && <Loader2 className="size-4 animate-spin" />}게스트로 체험하기
          </button>
          <p className="mt-6 text-center text-[13px] text-fg-2">
            {mode === "signup" ? "이미 계정이 있나요? " : "처음이신가요? "}
            <button type="button" onClick={() => setMode(mode === "signup" ? "login" : "signup")} className="font-medium text-fg underline underline-offset-4">{mode === "signup" ? "로그인" : "계정 만들기"}</button>
          </p>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
