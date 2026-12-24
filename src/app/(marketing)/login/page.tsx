"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, Callout, Card, Input, Label, Segmented } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";
import { useData } from "@/stores/data";
import { USERS } from "@/mocks/users";
import { demoUserId, LOCAL_WORKSPACE } from "@/lib/my-workspace";
import { toast } from "sonner";
import { supabase, type Provider } from "@/lib/supabase";
import { LOGIN_OPTIONS } from "@/components/auth/providers";
import { currentAccount, leaveAccount } from "@/features/backend/account";
import Link from "next/link";
import { AUTH_DESTINATION_KEY, PENDING_ANALYZE_KEY, entryLink, workspaceDestination } from "@/lib/entry-navigation";

const schema = z.object({ email: z.string().email("이메일 형식을 확인해 주세요."), name: z.string().optional() });

export default function LoginPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
function Inner() {
  const sp = useSearchParams();
  const router = useRouter();
  const destination = workspaceDestination(sp.get("next"));
  const login = useData((s) => s.login);
  const [mode, setMode] = React.useState<"login" | "signup">(sp.get("mode") === "signup" ? "signup" : "login");
  const [pending, setPending] = React.useState<string | null>(null);
  const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const real = supabase() !== null; // NEXT_PUBLIC_SUPABASE_URL·키가 있으면 진짜 로그인
  // 진짜 로그인: Supabase가 구글·카카오·깃허브 로그인 화면으로 보냈다가 /auth/callback으로 돌려보낸다.
  const oauth = async (provider: Provider, label: string) => {
    setPending(label);
    sessionStorage.removeItem(PENDING_ANALYZE_KEY);
    sessionStorage.setItem(AUTH_DESTINATION_KEY, JSON.stringify({ destination }));
    const { error } = await supabase()!.auth.signInWithOAuth({ provider, options: { redirectTo: `${window.location.origin}/auth/callback` } });
    if (error) {
      toast.error("로그인 화면을 열지 못했어요.", { description: error.message });
      sessionStorage.removeItem(AUTH_DESTINATION_KEY);
      setPending(null);
    }
  };
  const go = (userId: string, guest: boolean, label: string, name = "") => {
    if (pending) return;
    if (currentAccount()) void leaveAccount();
    setPending(label);
    login(userId, guest);
    if (name.trim()) useData.getState().setProfile({ name: name.trim() }); // 가입할 때 적은 이름은 안내에서 다시 묻지 않는다
    const onboarded = useData.getState().byUser[userId]?.onboarded;
    toast.success(guest ? "게스트로 시작했어요." : `${label} 완료 · 시뮬레이션`);
    router.replace(!guest && (mode === "signup" || !onboarded) ? entryLink("/onboarding", destination) : destination ?? "/dashboard");
  };
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col items-center gap-10 px-5 py-14 md:flex-row md:items-start md:justify-center md:py-20">
      <div className="max-w-sm flex-1 pt-4">
        <Sig size={72} mood="happy" animate />
        <h1 className="mt-5 text-[32px] leading-tight font-bold tracking-[-0.035em]">{mode === "login" ? "다시 만나서 반가워요." : "다음 커리어를\n함께 준비해요."}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-fg-2">경력과 지원 이력을 바탕으로 공고를 분석하고 지원을 준비해요.</p>
        {real
          ? <Callout tone="info" className="mt-6" title="로그인 안내">Google·Kakao·GitHub 계정으로 로그인할 수 있어요. 계정에 연결된 자료와 실행 기록 동의는 내 프로필에서 관리할 수 있어요. 게스트는 가입 없이 예제를 체험할 수 있어요. <Link href="/privacy" className="underline">개인정보처리방침</Link></Callout>
          : <Callout tone="warning" className="mt-6" title="데모 환경 안내">지금은 로그인이 시뮬레이션이에요. 실제 소셜 계정에 연결되지 않으며, 비밀번호를 입력받거나 저장하지 않아요.</Callout>}
      </div>
      <Card className="w-full max-w-[440px] p-7">
        <Segmented value={mode} onChange={setMode} options={[{ value: "login", label: "로그인" }, { value: "signup", label: "회원가입" }]} className="mb-6 w-full [&>button]:flex-1 [&>button]:justify-center" />
        <div className="space-y-2.5">
          {LOGIN_OPTIONS.map((p) => {
            const label = `${p.label} ${mode === "login" ? "로그인" : "가입"}`;
            return (
              <button key={p.id} onClick={() => (real ? oauth(p.id, label) : go(LOCAL_WORKSPACE, false, label))} disabled={!!pending} className="relative flex h-12 w-full items-center justify-center rounded-full border border-border-strong bg-surface text-[15px] font-medium text-fg transition hover:bg-surface-2 disabled:opacity-60">
                <span className="absolute left-5">{p.icon}</span>{pending === label ? "연결 중…" : `${p.label}로 ${mode === "login" ? "계속하기" : "시작하기"}`}
              </button>
            );
          })}
        </div>
        {!real && (<>
        <div className="my-6 flex items-center gap-3 text-[12px] text-muted"><span className="h-px flex-1 bg-border" />또는 이메일<span className="h-px flex-1 bg-border" /></div>
        <form onSubmit={handleSubmit((v) => go(LOCAL_WORKSPACE, false, mode === "login" ? "이메일 로그인" : "이메일 가입", mode === "signup" ? v.name : ""))} className="space-y-3">
          {mode === "signup" && <div><Label htmlFor="name">이름</Label><Input id="name" {...register("name")} placeholder="이름" /></div>}
          <div><Label htmlFor="email">이메일</Label><Input id="email" type="email" {...register("email")} placeholder="you@example.com" aria-invalid={!!errors.email} />{errors.email && <p className="mt-1 text-[12px] text-error">{errors.email.message}</p>}</div>
          <p className="text-[12px] text-muted">데모에서는 비밀번호 없이 이메일 확인 링크를 보낸 것처럼 시뮬레이션해요.</p>
          <Button type="submit" className="w-full" loading={pending?.startsWith("이메일")}><Mail />{mode === "login" ? "이메일로 로그인" : "이메일로 가입"}</Button>
        </form>
        </>)}
        <div className="mt-6 border-t border-border pt-5">
          <Button variant="dark" className="w-full" disabled={!!pending} onClick={() => go(demoUserId(useData.getState().currentUserId), true, "게스트 체험")}>게스트로 체험하기<ArrowRight /></Button>
          <div className="mt-4 text-[12px] text-muted">또는 데모 사용자로 바로 시작</div>
          <div className="mt-2 grid grid-cols-2 gap-2">{USERS.map((u) => <button key={u.id} disabled={!!pending} onClick={() => go(u.id, true, `${u.name} 데모`)} className="flex flex-1 items-center gap-2 rounded-[10px] border border-border px-2.5 py-2 text-left text-[12px] hover:border-primary"><Avatar name={u.name} color={u.avatarColor} size={22} />{u.name}</button>)}</div>
          <Link href={destination ?? "/"} className="mt-4 inline-block text-sm text-primary hover:underline">{destination ? "← 보던 화면으로 돌아가기" : "← 처음으로"}</Link>
        </div>
      </Card>
    </div>
  );
}
