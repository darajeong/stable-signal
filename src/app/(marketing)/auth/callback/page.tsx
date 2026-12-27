"use client";
/**
 * 로그인 돌아오는 곳 (다라 12/18). 구글·카카오·깃허브 로그인을 마치면 Supabase가 여기로 보낸다.
 * 1) Supabase 세션(access token)을 받고 2) 백엔드에서 계정 고정 세션을 받고
 * 3) 처음 로그인한 계정이면 LangSmith 기록 동의를 묻는다(동의: 실행 내용까지 기록, 미동의: 내용은 가리고 단계·시간·토큰만).
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Callout, Card } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";
import { supabase } from "@/lib/supabase";
import { enterAccount, setTraceConsent } from "@/features/backend/account";
import { useData } from "@/stores/data";
import { accountName, suggestedName, workspaceIdOf } from "@/lib/my-workspace";
import { AUTH_DESTINATION_KEY, PENDING_ANALYZE_KEY, asksFirst, entryLink, workspaceDestination } from "@/lib/entry-navigation";
import { ANALYZE_KEY } from "@/components/dashboard/analyze-input";

export default function AuthCallbackPage() {
  const router = useRouter();
  const login = useData((s) => s.login);
  const [step, setStep] = React.useState<"checking" | "consent" | "error">("checking");
  const [message, setMessage] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const started = React.useRef(false);

  const finish = React.useCallback((returning: boolean) => {
    const draft = sessionStorage.getItem(AUTH_DESTINATION_KEY);
    sessionStorage.removeItem(AUTH_DESTINATION_KEY);
    let entry: { destination?: string } | null = null;
    try { entry = draft ? JSON.parse(draft) : null; } catch { /* 만료되거나 손상된 복귀 정보는 사용하지 않아요. */ }
    const destination = workspaceDestination(typeof entry?.destination === "string" ? entry.destination : null);
    // 첫 화면에서 공고를 넣고 로그인했다면 그 공고 분석으로 이어 간다
    const pendingJob = sessionStorage.getItem(PENDING_ANALYZE_KEY);
    if (pendingJob) {
      sessionStorage.removeItem(PENDING_ANALYZE_KEY);
      sessionStorage.setItem(ANALYZE_KEY, pendingJob);
      toast.success("로그인했어요.", { description: "붙여넣은 공고를 분석할게요." });
      router.replace(`/jobs/analyze?t=${Date.now()}`);
      return;
    }
    toast.success("로그인했어요.");
    // 로그인으로 왔든 회원가입으로 왔든, 이 계정으로 처음이면 이름과 상황을 묻는 안내부터 보여 준다
    const { byUser, currentUserId, setProfile } = useData.getState();
    const me = byUser[currentUserId], named = me?.profile.name !== undefined;
    const first = asksFirst({ named, returning, destination });
    if (!first && !named) setProfile({ name: suggestedName(me?.account) }); // 물어본 것으로 남겨, 다음 화면에서 또 묻지 않는다
    router.replace(first ? entryLink("/onboarding", destination) : destination ?? "/career/profile");
  }, [router]);

  React.useEffect(() => {
    if (started.current) return; // 개발 모드에서 두 번 돌지 않게
    started.current = true;
    (async () => {
      const sb = supabase();
      if (!sb) throw new Error("로그인이 아직 켜져 있지 않아요. 게스트로 체험해 주세요.");
      const { data, error } = await sb.auth.getSession(); // 주소의 code를 세션으로 바꾸는 것은 Supabase가 먼저 해 둔다
      if (error) throw error;
      if (!data.session) throw new Error("로그인 정보를 받지 못했어요. 다시 로그인해 주세요.");
      const { account, traceConsent } = await enterAccount(data.session.access_token);
      // 데모 사용자의 예시 자료가 아니라, 이 계정의 빈 작업 공간을 연다
      login(workspaceIdOf(account.userId), false, { name: accountName(data.session.user.user_metadata, account.email), email: account.email });
      setEmail(account.email);
      if (traceConsent === null) setStep("consent");
      else finish(true); // 전에 동의 여부를 골랐으니 이미 쓰던 계정이다
    })().catch((e) => {
      setMessage(e instanceof Error ? e.message : String(e));
      setStep("error");
    });
  }, [finish, login]);

  const consent = async (trace: boolean) => {
    setBusy(true);
    try {
      await setTraceConsent(trace);
      finish(false);
    } catch (e) {
      toast.error("저장하지 못했어요.", { description: e instanceof Error ? e.message : String(e) });
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-[560px] flex-col items-center px-5 py-16">
      <Sig size={64} mood={step === "error" ? "concerned" : "happy"} animate />
      {step === "checking" && <p className="mt-6 flex items-center gap-2 text-[15px] text-fg-2"><Loader2 className="size-4 animate-spin" />로그인 확인 중이에요…</p>}
      {step === "error" && (
        <Card className="mt-6 w-full p-6">
          <Callout tone="error" title="로그인하지 못했어요">{message}</Callout>
          <div className="mt-4 flex gap-2">
            <Link href="/login"><Button>다시 로그인</Button></Link>
            <Link href="/dashboard"><Button variant="secondary">게스트로 체험</Button></Link>
          </div>
        </Card>
      )}
      {step === "consent" && (
        <Card className="mt-6 w-full p-6">
          <h1 className="flex items-center gap-2 text-[20px] font-bold"><ShieldCheck className="size-5 text-primary" />실행 기록 저장 동의</h1>
          {email && <p className="mt-1 text-[13px] text-muted">{email}</p>}
          <p className="mt-4 text-[14px] leading-relaxed text-fg-2">
            시그가 일하는 과정을 고치고 다듬으려고 개발용 기록 도구 <b className="font-semibold text-fg">LangSmith(미국 서버)</b>에 실행 기록을 남겨요.
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-fg-2">
            <li><b className="font-medium text-fg">동의하면</b> 입력한 경력 문장과 만든 결과물까지 기록돼요. 팀원(개발자 2명)이 서비스를 고칠 때만 봐요.</li>
            <li><b className="font-medium text-fg">동의하지 않으면</b> 입력·결과·오류 문장은 가리고 계정 id와 실행 단계·걸린 시간·토큰 수만 남겨요. 서비스는 똑같이 쓸 수 있어요.</li>
            <li>실행 결과와 지원 기록은 우리 서버 DB에 내 계정으로만 저장되고, 다른 사람은 볼 수 없어요.</li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={() => consent(true)} loading={busy}>동의하고 시작</Button>
            <Button variant="secondary" onClick={() => consent(false)} disabled={busy}>동의하지 않고 시작</Button>
          </div>
          <p className="mt-3 text-[12px] text-muted">고르지 않고 나가면 &lsquo;동의 안 함&rsquo;으로 돌아요. 언제든 환경설정 &gt; 개인정보에서 철회하거나 동의할 수 있어요(그 뒤 실행부터 적용). 자세한 내용은 <Link href="/privacy" className="text-primary hover:underline">개인정보처리방침</Link>에 있어요.</p>
        </Card>
      )}
    </div>
  );
}
