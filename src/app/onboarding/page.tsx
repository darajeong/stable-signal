"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CloudCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Sig } from "@/components/brand/sig";
import { Button } from "@/components/ui/button";
import { Card, Input, Label, Progress } from "@/components/ui/primitives";
import { ensureSeed, useData } from "@/stores/data";
import { callName, isMyWorkspace, LOCAL_WORKSPACE, looksLikeId, suggestedName } from "@/lib/my-workspace";
import { agreeCareer, useCareerSave, useCareerSync } from "@/features/backend/career-sync";
import { settleWorkspace } from "@/features/backend/sign-in";
import { useAccountId } from "@/features/backend/use-backend";
import type { CareerStatus } from "@/types";
import { useUI } from "@/stores/ui";
import { cn } from "@/lib/utils";
import { workspaceDestination } from "@/lib/entry-navigation";

const STATUS: { v: CareerStatus; d: string }[] = [{ v: "신입", d: "첫 직장을 준비해요" }, { v: "경력", d: "경력을 살려 더 나은 곳으로" }, { v: "이직 준비", d: "3~6개월 안에 이직 예정" }, { v: "직무 전환", d: "다른 직무로 옮기고 싶어요" }, { v: "커리어 탐색 중", d: "아직 방향을 찾는 중" }];

/**
 * 이름과 상황만 묻고, 이어서 기능 안내 창을 연다 (12/28 다라가 정함). 모두 건너뛸 수 있다.
 * 전에 묻던 희망 직무·지역·연봉·선호 조건은 내 프로필 › 희망 조건에서 적고, 자료 올리기는 안내 창의 마지막 장에서 간다.
 */
const STEPS = [
  { key: "name", label: "이름", title: "이름을 알려 주세요", desc: "경력기술서에 들어가니 실제 이름으로 적어 주세요." },
  { key: "status", label: "현재 상태", title: "지금 어떤 상황인가요?", desc: "상황에 맞춰 분석 기준과 말투를 조정해요." },
] as const;

export default function OnboardingPage() {
  return <React.Suspense><Onboarding /></React.Suspense>;
}

function Onboarding() {
  const router = useRouter();
  const destination = workspaceDestination(useSearchParams().get("next"));
  const [mounted, setMounted] = React.useState(false);
  const hydrated = useData((s) => s.hydrated);
  const mine = useData((s) => isMyWorkspace(s.currentUserId));
  const known = useData((s) => { const d = s.byUser[s.currentUserId]; return d?.profile.name || suggestedName(d?.account); });
  const setProfile = useData((s) => s.setProfile);
  const update = useData((s) => s.update);
  // 소셜 로그인은 이름 대신 아이디가 올 수 있어 직접 묻는다. 이메일로 가입할 때 이미 적은 사람(모의 가입)에게는 묻지 않는다.
  // 게스트에게도 같은 순서로 보여 주되 저장하지 않는다. 예시 사용자의 이름이라서다
  const askName = useData((s) => !(s.currentUserId === LOCAL_WORKSPACE && s.byUser[s.currentUserId]?.profile.name));
  const [step, setStep] = React.useState(0);
  const [f, setF] = React.useState({ name: null as string | null, years: "", status: "" as CareerStatus | "" });
  React.useEffect(() => { setMounted(true); }, []);
  React.useEffect(() => { if (hydrated) { settleWorkspace(); ensureSeed(); } }, [hydrated]);
  // 다른 기기에서 내 경험을 계정에 저장해 둔 사람은 이미 답한 것이라, 불러오면 묻지 않고 보던 곳으로 보낸다. 벌써 답하는 중이면 그대로 둔다
  useCareerSync();
  const loaded = useCareerSave((s) => s.on && !s.paused), fresh = useData((s) => { const d = s.byUser[s.currentUserId]; return !!d && (!d.onboarded || d.profile.name === undefined); });
  const arrived = mine && loaded && fresh && step === 0;
  React.useEffect(() => {
    if (!arrived) return;
    setProfile({ name: known.trim() }); // 이름을 비워 둔 사람도 물어본 것으로 남긴다. 그러지 않으면 앱이 이 화면으로 다시 보낸다
    update(() => ({ onboarded: true }));
    router.replace(destination ?? "/dashboard");
  }, [arrived, known, setProfile, update, router, destination]);
  // 내 경험은 저절로 계정에 저장한다. 그 전에 여기서 알린다. 전에 저장하지 않기로 한 계정이면 알리지 않고 그대로 둔다
  const account = useAccountId(), setTour = useUI((s) => s.setTour);
  const refused = useCareerSave((s) => s.account === account && s.known && !s.on && !s.ask);
  const tells = mine && !!account && !refused;
  if (!mounted || !hydrated) return null;
  const saveName = () => { if (mine) setProfile({ name: (f.name ?? known).trim() }); }; // 적지 않아도 물어본 것으로 남겨, 들어가서 또 묻지 않는다
  /** 건너뛰어도 저장 안내는 이 화면에서 이미 보았다. 답하던 것은 남기고, 보던 화면으로 가서 기능 안내를 연다 */
  const finish = () => {
    saveName();
    const years = Math.min(45, Math.max(0, Number(f.years) || 0));
    if (f.status) setProfile({ status: f.status, segment: f.status === "신입" ? "신입" : "경력", ...(f.status !== "신입" && years > 0 && { totalYears: years }) });
    update(() => ({ onboarded: true }));
    if (tells && account) void agreeCareer(account);
    setTour(true); // 슬랙 알림의 단추로 온 사람은 이 화면을 거치지 않는다(asksFirst, useFirstVisit)
    router.replace(destination ?? "/dashboard");
  };
  const steps = STEPS.filter((s) => askName || s.key !== "name");
  const { key, label, title, desc } = steps[Math.min(step, steps.length - 1)]; // 마지막에 이름을 저장하면 이름 단계가 빠질 수 있다
  const last = step === steps.length - 1;
  const next = () => setStep(step + 1);
  const name = f.name ?? known;
  return (
    <div className="min-h-screen bg-bg">
      <header className="flex h-16 items-center px-6"><Logo /></header>
      <div className="mx-auto max-w-[680px] px-5 pt-6 pb-20">
        <div className="mb-2 flex items-center justify-between text-[12px] text-muted"><span>STEP {step + 1} / {steps.length} · {label}</span><span>고르지 않고 넘어가도 돼요</span></div>
        <Progress value={((step + 1) / steps.length) * 100} />
        <div className="mt-3 flex flex-wrap gap-x-2 gap-y-1">{steps.map((s, i) => <span key={s.key} className={cn("flex items-center gap-1 text-[12px]", i <= step ? "text-fg" : "text-muted")}>{i < step ? <Check className="size-3.5 text-success" /> : <span className={cn("size-1.5 rounded-full", i === step ? "bg-primary" : "bg-border-strong")} />}{s.label}</span>)}</div>
        <div className="mt-10 flex items-start gap-4"><Sig size={48} mood="happy" /><div><h1 className="text-[26px] font-bold tracking-[-0.03em]">{title}</h1><p className="mt-1 text-[14px] text-fg-2">{desc}</p></div></div>
        <Card className="mt-8 p-6">
          {key === "name" && <div>
            <Label htmlFor="name">이름</Label>
            <Input id="name" autoFocus autoComplete="name" maxLength={20} value={name} onChange={(e) => setF({ ...f, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) next(); }} placeholder="예: 김시그" />
            <p className="mt-2 text-[13px] text-muted" aria-live="polite">{!mine ? "로그인하지 않고 둘러보는 중이라 이름은 저장되지 않아요. 로그인하면 다시 여쭤볼게요." : !name.trim() ? "비워 두면 로그인한 계정의 이름을 써요." : looksLikeId(name) ? "아이디처럼 보여요. 경력기술서에 넣을 이름이 맞나요?" : <>홈에서 <b className="font-semibold text-fg-2">{callName(name.trim())}님의 커리어 브리핑</b>으로 보여요.</>}</p>
          </div>}
          {key === "status" && <div className="space-y-5">
            <div className="grid gap-2 sm:grid-cols-2">{STATUS.map((s) => <button key={s.v} onClick={() => setF({ ...f, status: s.v })} className={cn("rounded-[12px] border p-4 text-left transition", f.status === s.v ? "border-primary bg-primary-surface" : "border-border hover:border-border-strong")}><div className="font-semibold">{s.v}</div><div className="mt-0.5 text-[13px] text-muted">{s.d}</div></button>)}</div>
            {f.status && f.status !== "신입" && <div><Label htmlFor="years">총 경력 (년)</Label><Input id="years" type="number" min={0} max={45} step="0.1" value={f.years} onChange={(e) => setF({ ...f, years: e.target.value })} placeholder="예: 6" className="sm:w-[160px]" /></div>}
          </div>}
        </Card>
        {tells && step === 0 && <p className="mt-3 flex items-start gap-2 px-1 text-[13px] leading-relaxed text-fg-2"><CloudCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /><span>넣은 내 경험과 프로필은 계정에 저절로 저장돼서 휴대폰에서도 보여요. 생년월일, 성별, 연봉, 전화번호, 올린 파일은 저장하지 않아요. 원하지 않으면 환경설정에서 끌 수 있어요. <Link href="/privacy" target="_blank" className="whitespace-nowrap text-primary hover:underline">자세히 보기</Link></span></p>}
        <div className="mt-6 flex items-center justify-between">
          {step > 0 && <Button variant="secondary" className="min-w-[104px]" onClick={() => setStep(step - 1)}><ArrowLeft />이전</Button>}
          <Button className="ml-auto min-w-[104px]" onClick={last ? finish : next}>다음<ArrowRight /></Button>
        </div>
        <div className="mt-8 text-center"><Button variant="ghost" size="sm" className="text-muted" onClick={finish}>건너뛰기</Button></div>
      </div>
    </div>
  );
}
