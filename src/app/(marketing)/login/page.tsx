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
import { toast } from "sonner";

const schema = z.object({ email: z.string().email("이메일 형식을 확인해 주세요."), name: z.string().optional() });

export default function LoginPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
function Inner() {
  const sp = useSearchParams();
  const router = useRouter();
  const login = useData((s) => s.login);
  const [mode, setMode] = React.useState<"login" | "signup">(sp.get("mode") === "signup" ? "signup" : "login");
  const [pending, setPending] = React.useState<string | null>(null);
  const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const go = (userId: string, guest: boolean, label: string) => {
    setPending(label);
    setTimeout(() => {
      login(userId, guest);
      const onboarded = useData.getState().byUser[userId]?.onboarded;
      toast.success(`${label}(시뮬레이션) 완료`, { description: "실제 계정 인증은 이루어지지 않았어요." });
      router.push(mode === "signup" || !onboarded ? "/onboarding" : "/dashboard");
    }, 700);
  };
  const socials = [{ k: "Google", bg: "bg-surface border border-border text-fg", mark: "G" }, { k: "Kakao", bg: "bg-[#FEE500] text-[#191600]", mark: "K" }, { k: "Naver", bg: "bg-[#03C75A] text-white", mark: "N" }];
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col items-center gap-10 px-5 py-14 md:flex-row md:items-start md:py-20">
      <div className="max-w-sm flex-1 pt-4">
        <Sig size={72} mood="happy" animate />
        <h1 className="mt-5 text-[32px] leading-tight font-bold tracking-[-0.035em]">{mode === "login" ? "다시 만나서 반가워요." : "다음 커리어를\n함께 준비해요."}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-fg-2">경력과 지원 이력을 기억해 두었다가, 관심 공고가 바뀌면 근거와 함께 먼저 알려드릴게요.</p>
        <Callout tone="warning" className="mt-6" title="데모 환경 안내">모든 로그인은 시뮬레이션이에요. 실제 소셜 계정에 연결되지 않으며, 비밀번호를 입력받거나 저장하지 않아요.</Callout>
      </div>
      <Card className="w-full max-w-[440px] p-7">
        <Segmented value={mode} onChange={setMode} options={[{ value: "login", label: "로그인" }, { value: "signup", label: "회원가입" }]} className="mb-6 w-full [&>button]:flex-1 [&>button]:justify-center" />
        <div className="space-y-2.5">
          {socials.map((s) => (
            <button key={s.k} onClick={() => go("dara", false, `${s.k} ${mode === "login" ? "로그인" : "가입"}`)} disabled={!!pending} className={`flex h-12 w-full items-center justify-center gap-2 rounded-[12px] text-[15px] font-semibold transition hover:brightness-95 disabled:opacity-60 ${s.bg}`}>
              <span className="flex size-5 items-center justify-center rounded-full bg-black/10 text-[11px] font-bold">{s.mark}</span>{pending === `${s.k} ${mode === "login" ? "로그인" : "가입"}` ? "연결 중…" : `${s.k}로 ${mode === "login" ? "계속하기" : "시작하기"}`}
            </button>
          ))}
        </div>
        <div className="my-6 flex items-center gap-3 text-[12px] text-muted"><span className="h-px flex-1 bg-border" />또는 이메일<span className="h-px flex-1 bg-border" /></div>
        <form onSubmit={handleSubmit(() => go("dara", false, mode === "login" ? "이메일 로그인" : "이메일 가입"))} className="space-y-3">
          {mode === "signup" && <div><Label htmlFor="name">이름</Label><Input id="name" {...register("name")} placeholder="이름" /></div>}
          <div><Label htmlFor="email">이메일</Label><Input id="email" type="email" {...register("email")} placeholder="you@example.com" aria-invalid={!!errors.email} />{errors.email && <p className="mt-1 text-[12px] text-error">{errors.email.message}</p>}</div>
          <p className="text-[12px] text-muted">데모에서는 비밀번호 없이 이메일 확인 링크를 보낸 것처럼 시뮬레이션해요.</p>
          <Button type="submit" className="w-full" loading={pending?.startsWith("이메일")}><Mail />{mode === "login" ? "이메일로 로그인" : "이메일로 가입"}</Button>
        </form>
        <div className="mt-6 border-t border-border pt-5">
          <Button variant="dark" className="w-full" onClick={() => go("dara", true, "게스트 체험")}>게스트로 체험하기<ArrowRight /></Button>
          <div className="mt-4 text-[12px] text-muted">또는 데모 사용자로 바로 시작</div>
          <div className="mt-2 flex gap-2">{USERS.map((u) => <button key={u.id} onClick={() => go(u.id, true, `${u.name} 데모`)} className="flex flex-1 items-center gap-2 rounded-[10px] border border-border px-2.5 py-2 text-left text-[12px] hover:border-primary"><Avatar name={u.name} color={u.avatarColor} size={22} />{u.name}</button>)}</div>
        </div>
      </Card>
    </div>
  );
}
