"use client";
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { LogoMark } from "@/components/brand/logo";
import { useData } from "@/stores/data";
import { supabase, type Provider } from "@/lib/supabase";
import { currentAccount, leaveAccount } from "@/features/backend/account";
import { cn } from "@/lib/utils";
import { ANALYZE_KEY } from "@/components/dashboard/analyze-input";

/** 로그인 뒤 이어서 분석할 공고를 잠시 담아 두는 곳 (OAuth로 다른 사이트에 다녀와도 같은 탭이면 남는다) */
const stamp = () => Date.now();

export const PENDING_ANALYZE_KEY = "ss-pending-analyze";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}
function KakaoIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#191600" d="M12 3C6.48 3 2 6.48 2 10.77c0 2.77 1.86 5.2 4.66 6.57-.2.75-.74 2.72-.85 3.14-.13.52.19.51.4.37.17-.11 2.64-1.79 3.71-2.52.68.1 1.37.15 2.08.15 5.52 0 10-3.48 10-7.71S17.52 3 12 3z" />
    </svg>
  );
}
function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="currentColor" d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z" />
    </svg>
  );
}

const OPTIONS: { id: Provider; label: string; icon: React.ReactNode }[] = [
  { id: "google", label: "Google", icon: <GoogleIcon /> },
  { id: "kakao", label: "Kakao", icon: <KakaoIcon /> },
  { id: "github", label: "GitHub", icon: <GitHubIcon /> },
];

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
  const continueAfterLogin = (userId: string) => {
    const raw = sessionStorage.getItem(PENDING_ANALYZE_KEY);
    if (raw) {
      sessionStorage.removeItem(PENDING_ANALYZE_KEY);
      sessionStorage.setItem(ANALYZE_KEY, raw);
      router.push(`/jobs/analyze?t=${stamp()}`);
      return;
    }
    const onboarded = useData.getState().byUser[userId]?.onboarded;
    router.push(mode === "signup" || !onboarded ? "/onboarding" : "/dashboard");
  };

  const choose = async (id: Provider | "guest") => {
    if (pending) return;
    setPending(id);
    keepText();
    if (id !== "guest" && real) {
      const { error } = await supabase()!.auth.signInWithOAuth({ provider: id, options: { redirectTo: `${window.location.origin}/auth/callback` } });
      if (error) {
        toast.error("로그인 화면을 열지 못했어요.", { description: error.message });
        setPending(null);
      }
      return;
    }
    if (currentAccount()) void leaveAccount();
    setTimeout(() => {
      login("dara", id === "guest");
      toast.success(id === "guest" ? "게스트로 시작했어요." : `${OPTIONS.find((o) => o.id === id)?.label} 계정으로 계속했어요 (시뮬레이션).`, { description: id === "guest" ? undefined : "지금은 실제 계정 인증 없이 데모 계정으로 들어가요." });
      setPending(null);
      onOpenChange(false);
      continueAfterLogin("dara");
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
          <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">
            {real ? "비밀번호는 받지 않아요. " : "지금은 데모 환경이라 실제 계정 인증 없이 들어가요. "}
            <Link href="/privacy" className="underline underline-offset-2">개인정보처리방침</Link>
          </p>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
