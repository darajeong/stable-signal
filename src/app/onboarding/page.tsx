"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, FileUp, Keyboard, Clock } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Sig } from "@/components/brand/sig";
import { Button } from "@/components/ui/button";
import { Card, Chip, Input, Label, Progress } from "@/components/ui/primitives";
import { ensureSeed, useData } from "@/stores/data";
import { callName, isMyWorkspace, LOCAL_WORKSPACE, looksLikeId, suggestedName } from "@/lib/my-workspace";
import { useCareerSave, useCareerSync } from "@/features/backend/career-sync";
import { settleWorkspace } from "@/features/backend/sign-in";
import { CompanyPicker } from "@/components/ui/company-picker";
import { RolePicker } from "@/components/ui/role-picker";
import { INDUSTRIES, REGIONS } from "@/mocks/job-options";
import type { CareerStatus } from "@/types";
import { cn } from "@/lib/utils";
import { workspaceDestination } from "@/lib/entry-navigation";
import { toast } from "sonner";

const STATUS: { v: CareerStatus; d: string }[] = [{ v: "신입", d: "첫 직장을 준비해요" }, { v: "경력", d: "경력을 살려 더 나은 곳으로" }, { v: "이직 준비", d: "3~6개월 안에 이직 예정" }, { v: "직무 전환", d: "다른 직무로 옮기고 싶어요" }, { v: "커리어 탐색 중", d: "아직 방향을 찾는 중" }];

/** 한 화면에 한 가지씩 묻는다. 모두 건너뛸 수 있다. 자료 올리기는 마지막에 두고, 고르면 바로 그 화면으로 간다 */
const STEPS = [
  { key: "name", label: "이름", title: "이름을 알려 주세요", desc: "경력기술서에 들어가니 실제 이름으로 적어 주세요." },
  { key: "status", label: "현재 상태", title: "지금 어떤 상황인가요?", desc: "상황에 맞춰 분석 기준과 말투를 조정해요." },
  { key: "interest", label: "관심 분야", title: "어떤 일을 하고 싶으세요?", desc: "희망 직무는 공고를 추천하고 알려 드릴 때 써요." },
  { key: "place", label: "회사·지역", title: "어디에서 일하고 싶으세요?", desc: "관심 있는 회사와 지역을 골라 주세요. 내 프로필에서 언제든 바꿀 수 있어요." },
  { key: "taste", label: "개인 선호도", title: "어떤 회사를 원하세요?", desc: "가치관과 선호 조건으로 기업 적합성을 비교해요." },
  { key: "career", label: "자료 올리기", title: "가지고 있는 자료를 올릴까요?", desc: "이력서나 활동 자료를 올리면 AI가 읽고 내 경험으로 정리해요." },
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
  const [f, setF] = React.useState({ name: null as string | null, years: "", status: "" as CareerStatus | "", industries: [] as string[], roles: [] as string[], companies: [] as string[], regions: [] as string[], salary: "", size: [] as string[], work: [] as string[], culture: [] as string[], values: [] as string[] });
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
  if (!mounted || !hydrated) return null;
  const tog = (k: "industries" | "regions" | "size" | "work" | "culture" | "values", v: string) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));
  const saveName = () => { if (mine) setProfile({ name: (f.name ?? known).trim() }); }; // 적지 않아도 물어본 것으로 남겨, 들어가서 또 묻지 않는다
  const skip = () => { saveName(); update(() => ({ onboarded: true })); router.replace(destination ?? "/dashboard"); };
  const years = Math.min(45, Math.max(0, Number(f.years) || 0));
  const finish = (to: string | null) => {
    saveName();
    setProfile({ ...(f.status && { status: f.status, segment: f.status === "신입" ? "신입" as const : "경력" as const, ...(f.status !== "신입" && years > 0 && { totalYears: years }) }), ...(f.industries.length && { industries: f.industries }), ...(f.roles.length && { desiredRoles: f.roles }), ...(f.companies.length && { interestCompanies: f.companies }), ...(f.regions.length && { locations: f.regions }), ...(f.salary && { desiredSalary: Number(f.salary) }), ...(f.size.length && { companySize: f.size }), ...(f.work.length && { workStyle: f.work }), ...(f.culture.length && { culture: f.culture }), ...(f.values.length && { values: f.values }) });
    update(() => ({ onboarded: true }));
    toast.success("설정을 저장했어요.", { description: "언제든 MY 커리어에서 수정할 수 있어요." });
    router.replace(to ?? destination ?? "/dashboard");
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
        <div className="mt-10 flex items-start gap-4"><Sig size={48} mood={last ? "cheer" : "happy"} /><div><h1 className="text-[26px] font-bold tracking-[-0.03em]">{title}</h1><p className="mt-1 text-[14px] text-fg-2">{desc}</p></div></div>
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
          {key === "interest" && <div className="space-y-5">
            <div><Label htmlFor="roles">희망 직무</Label><RolePicker id="roles" value={f.roles} onChange={(roles) => setF((x) => ({ ...x, roles }))} /></div>
            <div><Label>관심 산업</Label><div className="flex flex-wrap gap-1.5">{INDUSTRIES.map((x) => <Chip key={x} active={f.industries.includes(x)} onClick={() => tog("industries", x)}>{x}</Chip>)}</div></div>
          </div>}
          {key === "place" && <div className="space-y-5">
            <div><Label htmlFor="companies">관심 기업</Label><CompanyPicker id="companies" plain value={f.companies} onChange={(companies) => setF((x) => ({ ...x, companies }))} /></div>
            <div><Label>희망 근무 지역</Label><div className="flex flex-wrap gap-1.5">{REGIONS.map((x) => <Chip key={x} active={f.regions.includes(x)} onClick={() => tog("regions", x)}>{x}</Chip>)}</div><p className="mt-2 text-[12px] text-muted">어디든 괜찮으면 비워 두세요.</p></div>
          </div>}
          {key === "career" && <div className="grid gap-2">{([["/career/experience", FileUp, "자료 올리기", "이력서, 경력기술서, 포트폴리오, 활동 자료"], ["/career/experience?add=1", Keyboard, "직접 입력", "자료가 없어도 경험을 하나씩 적을 수 있어요"], [null, Clock, "나중에 하기", mine ? "빈 화면으로 먼저 둘러볼게요" : "예시 자료로 먼저 둘러볼게요"]] as const).map(([to, Icon, t, dsc]) => (
            <button key={t} type="button" onClick={() => finish(to)} className="flex items-center gap-3 rounded-[12px] border border-border p-4 text-left transition hover:border-primary hover:bg-primary-surface">
              <Icon className="size-5 shrink-0 text-primary" /><span className="min-w-0 flex-1"><span className="block font-semibold">{t}</span><span className="mt-0.5 block text-[13px] text-muted">{dsc}</span></span><ArrowRight className="size-[18px] shrink-0 text-muted" />
            </button>))}</div>}
          {key === "taste" && <div className="space-y-5">
            <div><Label htmlFor="salary">희망 연봉 (만원)</Label><Input id="salary" type="number" value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} placeholder="예: 7200" /></div>
            <div><Label>기업 규모</Label><div className="flex flex-wrap gap-1.5">{["대기업", "중견", "유니콘", "스타트업", "외국계"].map((x) => <Chip key={x} active={f.size.includes(x)} onClick={() => tog("size", x)}>{x}</Chip>)}</div></div>
            <div><Label>근무 형태</Label><div className="flex flex-wrap gap-1.5">{["출근", "하이브리드", "원격"].map((x) => <Chip key={x} active={f.work.includes(x)} onClick={() => tog("work", x)}>{x}</Chip>)}</div></div>
            <div><Label>조직문화</Label><div className="flex flex-wrap gap-1.5">{["수평적 소통", "성과 중심", "안정적 체계", "빠른 실행", "학습 문화"].map((x) => <Chip key={x} active={f.culture.includes(x)} onClick={() => tog("culture", x)}>{x}</Chip>)}</div></div>
            <div><Label>중요 가치관</Label><div className="flex flex-wrap gap-1.5">{["성장", "안정성", "자율성", "신뢰", "경제적 보상", "일과 삶의 균형"].map((x) => <Chip key={x} active={f.values.includes(x)} onClick={() => tog("values", x)}>{x}</Chip>)}</div></div>
          </div>}
        </Card>
        <div className="mt-6 flex items-center justify-between">
          {step > 0 && <Button variant="secondary" className="min-w-[104px]" onClick={() => setStep(step - 1)}><ArrowLeft />이전</Button>}
          {!last && <Button className="ml-auto min-w-[104px]" onClick={next}>다음<ArrowRight /></Button>}
        </div>
        {!last && <div className="mt-8 text-center"><Button variant="ghost" size="sm" className="text-muted" onClick={skip}>전체 건너뛰기</Button></div>}
      </div>
    </div>
  );
}
