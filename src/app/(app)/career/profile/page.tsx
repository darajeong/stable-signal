"use client";
/**
 * MY 커리어 › 내 프로필
 * - 나에 대한 정보: 등록한 자료(본문·자격증 파일)와 자료로 만든 프로젝트에서 찾아 채운다. 칸마다 출처와 '자료와 같음/다름'을 보여 준다.
 * - 희망 조건: AI 알림(사건 1 새 공고·공고 변경)이 공고를 알릴지, 조용히 넘길지 정하는 기준. 저장 전 값으로 미리보기를 바로 계산한다.
 * 칸마다 '어디에 쓰여요'를 적어 둬서, 왜 채워야 하는지 보이게 한다.
 */
import * as React from "react";
import { useForm, Controller, useWatch, type Control } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { BellOff, BellRing, Check, ChevronDown, CircleHelp, FileSearch, Plus, Save, RotateCcw, Sparkles, UploadCloud } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Avatar, Card, Input, Label, NativeSelect, PageHeader, Textarea, Badge, CompanyMark } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { TagInput } from "@/components/ui/tag-input";
import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { toast } from "sonner";
import { AccountCareerCard } from "@/components/account/account-career-card";
import { checkFacts, FACT_LABEL, findProfileFacts, type FactCheck, type FactKey, type TagFact } from "@/features/profile-facts";
import { previewPrefs } from "@/features/preferences";
import { cn } from "@/lib/utils";

const schema = z.object({
  headline: z.string().min(2, "한 줄 소개를 입력해 주세요.").max(80),
  status: z.enum(["신입", "경력", "이직 준비", "직무 전환", "커리어 탐색 중"]),
  segment: z.enum(["신입", "경력"]),
  totalYears: z.coerce.number().min(0).max(45),
  currentCompany: z.string(), currentRole: z.string(),
  desiredRoles: z.array(z.string()), industries: z.array(z.string()),
  desiredSalary: z.coerce.number().min(0).max(100000), currentSalary: z.coerce.number().min(0).max(100000),
  locations: z.array(z.string()), companySize: z.array(z.string()), workStyle: z.array(z.string()),
  moveTiming: z.string(), moveReason: z.string().max(400), mustHaves: z.array(z.string()), interestCompanies: z.array(z.string()),
  skills: z.array(z.string()), certificates: z.array(z.string()), languages: z.array(z.string()), awards: z.array(z.string()),
});
type F = z.infer<typeof schema>;

/** 칸 이름 + (자료에서 자동으로 채웠으면) 확인 표시 + 이 칸이 쓰이는 곳 */
function FieldLabel({ htmlFor, children, uses, auto }: { htmlFor?: string; children: React.ReactNode; uses?: string; auto?: boolean }) {
  return (
    <div className="mb-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Label htmlFor={htmlFor} className="mb-0">{children}</Label>
        {auto && <Badge size="sm" tone="primary" title="등록한 자료에서 자동으로 채웠어요"><Sparkles />자료에서 채움 · 확인해 주세요</Badge>}
      </div>
      {uses && <p className="mt-0.5 text-[11.5px] text-muted">{uses}</p>}
    </div>
  );
}

/** 출처 한 줄: '프로젝트 n개'가 여럿이면 '프로젝트'로 묶고, 자료 이름은 2개까지 */
const src = (sources: string[]) => {
  const projects = sources.filter((x) => /^프로젝트 \d+개$/.test(x));
  const docs = [...new Set(sources.filter((x) => !/^프로젝트 \d+개$/.test(x)))];
  const parts = [...docs.slice(0, 2), ...(projects.length === 1 ? projects : projects.length ? ["프로젝트"] : [])];
  return parts.join(", ") + (docs.length > 2 ? ` 외 ${docs.length - 2}` : "");
};

/** 단일 칸: 자료와 같음 / 자료에서 찾음(채우기) / 자료와 다름(바꾸기) / 못 찾음 */
function FactNote({ c, onUse }: { c?: FactCheck; onUse: (v: string | number) => void }) {
  if (!c) return null;
  if (c.state === "none") return <p className="mt-1 text-[11.5px] text-muted">자료에서 찾지 못했어요. 직접 적어 주세요.</p>;
  const f = c.found!;
  const shown = c.key === "totalYears" ? `${f.value}년${f.note ? " 이상" : ""}` : String(f.value);
  if (c.state === "same") return <p className="mt-1 flex items-center gap-1 text-[11.5px] text-success"><Check className="size-3" />자료와 같아요<span className="text-muted">· {src(f.sources)}{f.note ? ` · ${f.note}` : ""}</span></p>;
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11.5px]">
      <span className={c.state === "differs" ? "text-warning" : "text-primary"}>{c.state === "differs" ? "자료에는" : "자료에서 찾음:"} <b className="font-semibold">{shown}</b>{c.state === "differs" ? "로 나와요" : ""}</span>
      <span className="text-muted">· {src(f.sources)}{f.note ? ` · ${f.note}` : ""}</span>
      <button type="button" onClick={() => onUse(f.value)} className="rounded-full border border-border px-2 py-0.5 font-medium text-fg-2 hover:border-primary hover:text-primary">{c.state === "differs" ? "이 값으로 바꾸기" : "채우기"}</button>
    </p>
  );
}

/** 태그 칸: 자료로 확인된 값 수 + 자료에만 있는 값 (눌러서 추가) */
function TagFactNote({ c, onAdd }: { c?: FactCheck; onAdd: (vals: string[]) => void }) {
  if (!c) return null;
  if (c.state === "none") return <p className="mt-1 text-[11.5px] text-muted">자료에서 찾지 못했어요.</p>;
  const ok = Object.entries(c.confirmed ?? {});
  const extra = c.extra ?? [];
  return (
    <div className="mt-1.5 space-y-1 text-[11.5px]">
      {ok.length > 0 && <p className="flex flex-wrap items-center gap-1 text-success"><Check className="size-3" />{ok.length}개는 자료로 확인했어요<span className="text-muted">· {src([...new Set(ok.flatMap(([, s]) => s))])}</span></p>}
      {extra.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-primary">자료에만 있어요:</span>
          {extra.slice(0, 8).map((x) => (
            <button key={x.value} type="button" onClick={() => onAdd([x.value])} title={`출처: ${x.sources.join(", ")}`} className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-primary/50 px-1.5 py-0.5 text-fg-2 hover:border-primary hover:bg-primary-surface hover:text-primary"><Plus className="size-3" />{x.value}</button>
          ))}
          {extra.length > 1 && <button type="button" onClick={() => onAdd(extra.map((x) => x.value))} className="font-medium text-primary hover:underline">모두 추가</button>}
        </div>
      )}
    </div>
  );
}

/** 희망 조건 미리보기: 지금 지켜보는 공고를 이 기준(저장 전 값)으로 판단해 본 결과 */
function PrefPreviewCard({ control, appliedJobIds }: { control: Control<F>; appliedJobIds: string[] }) {
  const [desiredRoles, interestCompanies, locations, workStyle, companySize, desiredSalary, mustHaves, industries] = useWatch({ control, name: ["desiredRoles", "interestCompanies", "locations", "workStyle", "companySize", "desiredSalary", "mustHaves", "industries"] });
  const pv = React.useMemo(
    () => previewPrefs({ desiredRoles, interestCompanies, locations, workStyle, companySize, desiredSalary: Number(desiredSalary) || 0, mustHaves, industries }, JOBS, { appliedJobIds }),
    [desiredRoles, interestCompanies, locations, workStyle, companySize, desiredSalary, mustHaves, industries, appliedJobIds],
  );
  const co = (id: string) => COMPANIES.find((c) => c.id === id);
  const tiles: [string, number, string, typeof BellRing][] = [["알림", pv.counts["알림"], "text-primary", BellRing], ["확인 필요", pv.counts["확인 필요"], "text-warning", CircleHelp], ["조용히 제외", pv.counts["조용히 제외"], "text-muted", BellOff]];
  return (
    <div className="rounded-[14px] border border-primary/25 bg-primary-surface/30 p-4 sm:col-span-2" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-[14px] font-semibold">이 기준이면 지금 공고 {pv.total}개 중</div>
        <span className="text-[11.5px] text-muted">저장하기 전 값으로 바로 계산해요 · 새 공고·공고 변경 알림에 적용</span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {tiles.map(([k, v, tone, I]) => (
          <div key={k} className="rounded-[10px] bg-surface p-3">
            <dt className={cn("flex items-center gap-1 text-[12px] font-medium", tone)}><I className="size-3.5" />{k}</dt>
            <dd className="num mt-1 text-[22px] font-bold">{v}<span className="ml-0.5 text-[12px] font-medium text-muted">개</span></dd>
          </div>
        ))}
      </dl>
      <details className="group mt-3">
        <summary className="flex cursor-pointer list-none items-center gap-1 text-[12.5px] font-medium text-fg-2 hover:text-fg"><ChevronDown className="size-3.5 transition group-open:rotate-180" />어떤 공고가 어떻게 판단되는지 보기</summary>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div>
            <div className="mb-1.5 text-[12px] font-semibold text-primary">알림 {pv.alerts.length}개</div>
            <ul className="space-y-1">
              {pv.alerts.slice(0, 8).map((a) => (
                <li key={a.job.id} className="flex items-center gap-2 rounded-[8px] bg-surface px-2.5 py-1.5 text-[12px]">
                  <CompanyMark name={co(a.job.companyId)?.name ?? ""} color={co(a.job.companyId)?.color ?? "#888"} size={20} className="rounded-[5px]" />
                  <span className="min-w-0 flex-1 truncate"><b className="font-semibold">{co(a.job.companyId)?.name}</b> · {a.job.title}</span>
                  <span className="shrink-0 truncate text-[11px] text-muted">{a.detail.split(" · ")[0]}</span>
                </li>
              ))}
              {pv.alerts.length > 8 && <li className="px-2.5 text-[11.5px] text-muted">외 {pv.alerts.length - 8}개</li>}
              {!pv.alerts.length && <li className="text-[12px] text-muted">알릴 공고가 없어요. 희망 직무를 확인해 주세요.</li>}
            </ul>
          </div>
          <div>
            <div className="mb-1.5 text-[12px] font-semibold text-fg-2">알리지 않는 공고</div>
            <ul className="space-y-1.5">
              {pv.byCode.map((g) => (
                <li key={g.code} className="rounded-[8px] bg-surface px-2.5 py-1.5 text-[12px]">
                  <div className="flex items-center justify-between gap-2"><span className={cn("font-semibold", g.code === "PREF_SALARY" ? "text-warning" : "text-fg-2")}>{g.code === "PREF_SALARY" ? "확인 필요 · " : ""}{g.label}</span><span className="num text-muted">{g.jobs.length}개</span></div>
                  <div className="mt-0.5 truncate text-[11.5px] text-muted">{g.jobs.slice(0, 3).map((x) => `${co(x.job.companyId)?.name} ${x.job.title}`).join(", ")}{g.jobs.length > 3 ? ` 외 ${g.jobs.length - 3}` : ""}</div>
                  {g.code !== "NOT_RELEVANT" && g.jobs[0] && <div className="mt-0.5 text-[11px] text-muted">예: {g.jobs[0].detail}</div>}
                </li>
              ))}
              {!pv.byCode.length && <li className="text-[12px] text-muted">모든 공고를 알려요.</li>}
            </ul>
          </div>
        </div>
        <p className="mt-2 text-[11.5px] text-muted">관심 기업과 지원 관리에 올린 공고는 지역·근무 형태·규모가 달라도 알려요. 조용히 넘긴 공고도 알림·승인의 처리 기록에는 이유와 함께 남아요.</p>
      </details>
    </div>
  );
}

function Section({ id, title, desc, action, children }: { id: string; title: string; desc?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-28 p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><div className="text-[16px] font-semibold">{title}</div>{desc && <p className="mt-1 text-[12.5px] text-muted">{desc}</p>}</div>
        {action}
      </div>
      <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

export default function ProfilePage() {
  const { d, user } = useUserData();
  const setProfile = useData((s) => s.setProfile);
  const update = useData((s) => s.update);
  const p = d.profile;
  const { register, handleSubmit, control, reset, setValue, getValues, formState: { errors, isDirty } } = useForm<F>({ resolver: zodResolver(schema) as never, defaultValues: p as unknown as F });
  // 사용자가 바뀌거나, 자료 등록 등으로 프로필이 밖에서 채워지면 폼을 다시 맞춘다 (고치던 중이면 그대로 둔다)
  React.useEffect(() => { if (!isDirty) reset(p as unknown as F); }, [d.userId, p]); // eslint-disable-line react-hooks/exhaustive-deps

  const finds = React.useMemo(() => findProfileFacts(d.documents, d.projects), [d.documents, d.projects]);
  const factValues = useWatch({ control, name: ["segment", "totalYears", "currentCompany", "currentRole", "skills", "certificates", "languages", "awards"] });
  const checks = React.useMemo(() => {
    const [segment, totalYears, currentCompany, currentRole, skills, certificates, languages, awards] = factValues;
    return Object.fromEntries(checkFacts({ segment, totalYears: Number(totalYears) || 0, currentCompany, currentRole, skills, certificates, languages, awards }, finds).map((c) => [c.key, c])) as Record<FactKey, FactCheck>;
  }, [factValues, finds]);
  const appliedJobIds = React.useMemo(() => d.applications.filter((a) => a.stage !== "지원 철회").map((a) => a.jobId), [d.applications]);

  const sources = d.profileSources ?? {};
  const unconfirmed = (Object.keys(sources) as FactKey[]).filter((k) => sources[k] && !sources[k]!.confirmed);
  const isAuto = (k: FactKey) => unconfirmed.includes(k);
  const confirmAll = () => update((dd) => ({ profileSources: Object.fromEntries(Object.entries(dd.profileSources ?? {}).map(([k, v]) => [k, { ...v!, confirmed: true }])) }));

  const setFact = (k: FactKey, v: string | number) => setValue(k as keyof F, v as never, { shouldDirty: true });
  const addTags = (k: TagFact, vals: string[]) => setValue(k, [...getValues(k), ...vals.filter((x) => !getValues(k).includes(x))], { shouldDirty: true });
  const fillEmpty = () => {
    let n = 0;
    for (const c of Object.values(checks)) {
      if (c.state !== "found") continue;
      if (c.found) { setFact(c.key, c.found.value); n += 1; } else if (c.extra?.length) { addTags(c.key as TagFact, c.extra.map((x) => x.value)); n += 1; }
    }
    toast(n ? `빈 칸 ${n}개를 자료로 채웠어요. 저장하면 반영돼요.` : "자료로 채울 빈 칸이 없어요.");
  };
  const emptyCount = Object.values(checks).filter((c) => c.state === "found").length;

  const tags = (name: keyof F, suggestions: string[] = []) => <Controller control={control} name={name} render={({ field }) => <TagInput value={field.value as string[]} onChange={field.onChange} suggestions={suggestions} id={String(name)} />} />;
  const onSubmit = (v: F) => {
    setProfile(v); reset(v);
    if (unconfirmed.length) confirmAll();
    toast.success("프로필을 저장했어요.", { description: "희망 조건은 다음 새 공고·공고 변경 알림부터 반영돼요." });
  };

  const noMaterials = d.documents.length === 0 && d.projects.length === 0;
  const blankFacts = !p.currentCompany && !p.skills.length && !p.totalYears;

  return (
    <>
    <form onSubmit={handleSubmit(onSubmit)}>
      <PageHeader title="내 프로필" desc="나에 대한 정보는 등록한 자료에서 채워지고, 희망 조건은 AI 알림이 공고를 고르는 기준이 돼요." actions={<><Button type="button" variant="secondary" size="sm" onClick={() => reset(p as unknown as F)} disabled={!isDirty}><RotateCcw />되돌리기</Button><Button type="submit" size="sm" disabled={!isDirty}><Save />저장</Button></>} />
      <div className="space-y-4">
        <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
          <Avatar name={user.name} color={user.avatarColor} size={64} />
          <div className="flex-1"><div className="text-[20px] font-bold">{user.name} <Badge size="sm" tone="warning">데모용 가상 프로필</Badge></div><div className="text-[13px] text-muted">{user.email}</div></div>
          <div className="w-full sm:w-[360px]"><Label htmlFor="headline">한 줄 소개</Label><Input id="headline" {...register("headline")} />{errors.headline && <p className="mt-1 text-[12px] text-error">{errors.headline.message}</p>}</div>
        </Card>

        {noMaterials && blankFacts && (
          <Card className="flex flex-col items-start gap-4 border-primary/30 bg-primary-surface/30 p-6 sm:flex-row sm:items-center">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary text-white"><UploadCloud className="size-6" /></span>
            <div className="min-w-0 flex-1">
              <div className="text-[17px] font-bold tracking-[-0.01em]">자료를 올리면 내 정보가 자동으로 채워져요</div>
              <p className="mt-1 text-[13px] leading-relaxed text-fg-2">경력기술서·이력서·자격증을 올리면 경력, 회사, 직무, 기술, 자격증, 어학, 수상을 찾아 채우고 어디서 가져왔는지 표시해요. 희망 조건은 아래에서 직접 골라 주세요.</p>
            </div>
            <Link href="/career/documents"><Button type="button"><UploadCloud />자료 등록하기</Button></Link>
          </Card>
        )}

        <Section id="facts" title="나에 대한 정보"
          desc={noMaterials ? "아직 등록한 자료가 없어요. 직접 적거나 자료를 올려 주세요." : <>등록한 자료 {finds.scanned.docs}개{finds.scanned.withText ? `(본문 ${finds.scanned.withText}개)` : ""} · 프로젝트 {finds.scanned.projects}개에서 찾았어요. 다르면 고쳐 주세요.</>}
          action={<div className="flex flex-wrap gap-2">
            {emptyCount > 0 && <Button type="button" size="sm" onClick={fillEmpty}><Sparkles />빈 칸 {emptyCount}개 자료로 채우기</Button>}
            <Link href="/career/documents"><Button type="button" size="sm" variant="secondary"><FileSearch />자료 등록</Button></Link>
          </div>}>
          {unconfirmed.length > 0 && (
            <div className="flex flex-col gap-2 rounded-[12px] border border-primary/30 bg-primary-surface/40 px-4 py-3 text-[13px] sm:col-span-2 sm:flex-row sm:items-center">
              <Sparkles className="hidden size-4 shrink-0 text-primary sm:block" />
              <span className="flex-1">자료에서 <b className="font-semibold">{unconfirmed.map((k) => FACT_LABEL[k]).join(", ")}</b>을(를) 자동으로 채웠어요. 맞는지 확인해 주세요.</span>
              <Button type="button" size="xs" variant="secondary" onClick={() => { confirmAll(); toast.success("확인했어요."); }}><Check />모두 맞아요</Button>
            </div>
          )}
          <div><FieldLabel htmlFor="status" uses="공고 분석의 기본 관점">현재 상태</FieldLabel><NativeSelect id="status" {...register("status")}>{["신입", "경력", "이직 준비", "직무 전환", "커리어 탐색 중"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></div>
          <div><FieldLabel htmlFor="segment" uses="공고 분석을 신입용·경력용으로 나눠요" auto={isAuto("segment")}>신입 / 경력</FieldLabel><NativeSelect id="segment" {...register("segment")}><option>신입</option><option>경력</option></NativeSelect><FactNote c={checks.segment} onUse={(v) => setFact("segment", v)} /></div>
          <div><FieldLabel htmlFor="totalYears" uses="적합도에서 '경력 ○년 이상' 요건과 비교" auto={isAuto("totalYears")}>총 경력 (년)</FieldLabel><Input id="totalYears" type="number" step="0.1" {...register("totalYears")} />{errors.totalYears && <p className="mt-1 text-[12px] text-error">0~45 사이로 입력해 주세요.</p>}<FactNote c={checks.totalYears} onUse={(v) => setFact("totalYears", v)} /></div>
          <div className="hidden sm:block" aria-hidden />
          <div><FieldLabel htmlFor="currentCompany" uses="경력기술서 초안 머리말" auto={isAuto("currentCompany")}>현재 회사</FieldLabel><Input id="currentCompany" {...register("currentCompany")} /><FactNote c={checks.currentCompany} onUse={(v) => setFact("currentCompany", v)} /></div>
          <div><FieldLabel htmlFor="currentRole" uses="경력기술서 초안 · 면접 운세" auto={isAuto("currentRole")}>현재 직무</FieldLabel><Input id="currentRole" {...register("currentRole")} /><FactNote c={checks.currentRole} onUse={(v) => setFact("currentRole", v)} /></div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="skills" uses="경력기술서 초안 Skills" auto={isAuto("skills")}>보유 기술</FieldLabel>{tags("skills", ["SQL", "Python", "Tableau", "GA4", "Figma"])}<TagFactNote c={checks.skills} onAdd={(v) => addTags("skills", v)} /></div>
          <div><FieldLabel htmlFor="certificates" uses="경력기술서 초안 Certificates" auto={isAuto("certificates")}>자격증</FieldLabel>{tags("certificates")}<TagFactNote c={checks.certificates} onAdd={(v) => addTags("certificates", v)} /></div>
          <div><FieldLabel htmlFor="languages" uses="경력기술서 초안 Languages" auto={isAuto("languages")}>어학</FieldLabel>{tags("languages")}<TagFactNote c={checks.languages} onAdd={(v) => addTags("languages", v)} /></div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="awards" uses="경력기술서 초안 Awards & Training" auto={isAuto("awards")}>수상 및 교육 이력</FieldLabel>{tags("awards")}<TagFactNote c={checks.awards} onAdd={(v) => addTags("awards", v)} /></div>
        </Section>

        <Section id="prefs" title="희망 조건" desc="AI 알림이 새 공고·공고 변경을 알릴지, 조용히 넘길지 정하는 기준이에요. 자료에는 없는 내용이라 직접 골라 주세요.">
          <PrefPreviewCard control={control} appliedJobIds={appliedJobIds} />
          <div className="sm:col-span-2"><FieldLabel htmlFor="desiredRoles" uses="다르면 조용히 제외 · 숨은 강점 분석 범위 · 모의 면접 직무">희망 직무</FieldLabel>{tags("desiredRoles", ["제휴마케팅", "플랫폼 사업개발", "AI 서비스 기획", "신사업 전략", "데이터 분석", "Product Manager"])}</div>
          <div className="sm:col-span-2">
            <FieldLabel uses="지역·근무 형태·규모가 달라도 알려요 · 새 공시 알림 · 홈 대시보드">관심 기업</FieldLabel>
            <Controller control={control} name="interestCompanies" render={({ field }) => (
              <div className="flex flex-wrap gap-1.5">{COMPANIES.map((c) => { const on = field.value.includes(c.id); return (
                <button type="button" key={c.id} aria-pressed={on} onClick={() => field.onChange(on ? field.value.filter((x) => x !== c.id) : [...field.value, c.id])}
                  className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] transition", on ? "border-primary bg-primary-surface font-semibold text-primary" : "border-border text-fg-2 hover:border-border-strong")}>
                  {on && <Check className="size-3" />}{c.name}
                </button>
              ); })}</div>
            )} />
          </div>
          <div><FieldLabel htmlFor="locations" uses="다르면 조용히 제외 · '서울'은 서울 전체">근무 지역</FieldLabel>{tags("locations", ["서울", "경기", "경기 성남시", "원격"])}</div>
          <div><FieldLabel htmlFor="workStyle" uses="다르면 조용히 제외 · 하이브리드는 원격도 포함">근무 형태</FieldLabel>{tags("workStyle", ["출근", "하이브리드", "원격"])}</div>
          <div><FieldLabel htmlFor="companySize" uses="다르면 조용히 제외 · 대기업 1,000명↑, 중견 300명↑">기업 규모</FieldLabel>{tags("companySize", ["대기업", "중견", "스타트업", "유니콘", "외국계"])}</div>
          <div><FieldLabel htmlFor="moveTiming" uses="'즉시'·'3개월 이내'면 홈에서 마감 7일 전부터 챙겨요">이직 희망 시기</FieldLabel><NativeSelect id="moveTiming" {...register("moveTiming")}>{["즉시", "3개월 이내", "6개월 이내", "1년 이내", "미정"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></div>
          <div><FieldLabel htmlFor="desiredSalary" uses="공고 연봉 상한이 이보다 낮으면 '확인 필요' · 처우 협의 비교 기준">희망 연봉 (만원)</FieldLabel><Input id="desiredSalary" type="number" {...register("desiredSalary")} /></div>
          <div><FieldLabel htmlFor="currentSalary" uses="처우 협의에서 오퍼와 비교하는 기준">현재 연봉 (만원)</FieldLabel><Input id="currentSalary" type="number" {...register("currentSalary")} /></div>
          <div><FieldLabel htmlFor="industries" uses="거르지 않고, 맞으면 알림 이유에 표시">관심 산업</FieldLabel>{tags("industries", ["전자·가전", "IT·플랫폼", "미디어·콘텐츠", "이커머스", "핀테크"])}</div>
          <div><FieldLabel htmlFor="mustHaves" uses="거르지 않고, 맞으면 알림 이유에 표시">꼭 필요한 조건</FieldLabel>{tags("mustHaves")}</div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="moveReason" uses="AI 모의 면접 '왜 이직하려고 하세요?' 질문에 써요">이직 이유</FieldLabel><Textarea id="moveReason" rows={3} {...register("moveReason")} /></div>
        </Section>
      </div>
      <div className="sticky bottom-20 mt-6 flex justify-end lg:bottom-6">{isDirty && <Button type="submit" className="shadow-pop"><Save />변경사항 저장</Button>}</div>
    </form>
    {/* 로그인 계정: 내 경력·관심 공고·기록 동의 (폼 안에 두면 form이 겹쳐서 밖에 둔다) */}
    <div className="mt-6"><AccountCareerCard /></div>
    </>
  );
}
