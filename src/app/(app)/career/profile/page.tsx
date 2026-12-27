"use client";
/**
 * MY 커리어 › 내 프로필
 * - 나에 대한 정보: 직접 적는다. 기술·자격증은 자동완성, 어학은 시험·등급 고르기. [자료에서 불러오기] 모달로 자료에서 골라 넣을 수 있다.
 * - 알림 받을 공고: AI 알림(새 공고·공고 변경)이 공고를 알릴지, 조용히 넘길지 거르는 조건. 저장 전 값으로 미리보기를 바로 계산한다.
 * - 이직 계획: 알림과 상관없이 다른 화면에서 쓰는 값 (마감 카드, 처우 협의, 모의 면접).
 */
import * as React from "react";
import { useForm, Controller, useWatch, type Control } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { BellOff, BellRing, ChevronDown, CircleHelp, Download, Save, RotateCcw, UploadCloud } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Avatar, Card, Input, Label, NativeSelect, PageHeader, Textarea, Badge, CompanyMark } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { TagInput } from "@/components/ui/tag-input";
import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { toast } from "sonner";
import { CatalogTagInput } from "@/components/ui/catalog-input";
import { CompanyPicker } from "@/components/ui/company-picker";
import { RolePicker } from "@/components/ui/role-picker";
import { REGIONS } from "@/mocks/job-options";
import { LanguageInput } from "@/components/ui/language-input";
import { ImportFactsDialog, type FactsPatch } from "@/components/career/import-facts-dialog";
import { certLabel, CERTIFICATES, SKILLS } from "@/mocks/catalog";
import { judgePosting, previewPrefs } from "@/features/preferences";
import { doubtfulSkills } from "@/features/skill-noise";
import { cn } from "@/lib/utils";

const schema = z.object({
  headline: z.string().max(80, "한 줄 소개는 80자까지 적을 수 있어요."),
  name: z.string().trim().max(20, "이름은 20자까지 적을 수 있어요.").optional(),
  status: z.enum(["", "신입", "경력", "이직 준비", "직무 전환", "커리어 탐색 중"]),
  segment: z.enum(["", "신입", "경력"]),
  totalYears: z.coerce.number().min(0).max(45),
  currentCompany: z.string(), currentRole: z.string(),
  desiredRoles: z.array(z.string()), industries: z.array(z.string()),
  desiredSalary: z.coerce.number().min(0).max(100000), currentSalary: z.coerce.number().min(0).max(100000),
  locations: z.array(z.string()), companySize: z.array(z.string()), workStyle: z.array(z.string()),
  moveTiming: z.string(), moveReason: z.string().max(400), mustHaves: z.array(z.string()), interestCompanies: z.array(z.string()),
  skills: z.array(z.string()), certificates: z.array(z.string()), languages: z.array(z.string()), awards: z.array(z.string()),
  education: z.array(z.string()), learned: z.array(z.string()), strengths: z.array(z.string()), work: z.array(z.string()),
  resumeBirth: z.string(), gender: z.enum(["", "여성", "남성"]),
});
type F = z.infer<typeof schema>;

/** 아직 적지 않은 숫자는 0 대신 빈칸으로 보여 준다 (저장할 때는 다시 0이 된다) */
const formValues = (p: Partial<F>) => ({ ...p, education: p.education ?? [], learned: p.learned ?? [], strengths: p.strengths ?? [], work: p.work ?? [], resumeBirth: p.resumeBirth ?? "", gender: p.gender ?? "", totalYears: p.totalYears || "", desiredSalary: p.desiredSalary || "", currentSalary: p.currentSalary || "" }) as unknown as F;

/** 칸 이름 + 이 칸이 쓰이는 곳 */
function FieldLabel({ htmlFor, children, uses }: { htmlFor?: string; children: React.ReactNode; uses?: string }) {
  return (
    <div className="mb-1.5">
      <Label htmlFor={htmlFor} className="mb-0">{children}</Label>
      {uses && <p className="mt-0.5 text-[11.5px] text-muted">{uses}</p>}
    </div>
  );
}

/** 희망 조건 미리보기: 지금 지켜보는 공고를 이 기준(저장 전 값)으로 판단해 본 결과 */
function PrefPreviewCard({ control, appliedJobIds, watchedJobIds }: { control: Control<F>; appliedJobIds: string[]; watchedJobIds: string[] }) {
  const [desiredRoles, interestCompanies, locations, workStyle, companySize, desiredSalary] = useWatch({ control, name: ["desiredRoles", "interestCompanies", "locations", "workStyle", "companySize", "desiredSalary"] });
  const pv = React.useMemo(
    () => previewPrefs({ desiredRoles, interestCompanies, locations, workStyle, companySize, desiredSalary: Number(desiredSalary) || 0 }, JOBS, { appliedJobIds, watchedJobIds }),
    [desiredRoles, interestCompanies, locations, workStyle, companySize, desiredSalary, appliedJobIds, watchedJobIds],
  );
  const showcase = JOBS.filter((job) => job.id === "lg-tvod" || job.id === "samsung-gbs").map((job) => ({ job, outcome: judgePosting({ desiredRoles, interestCompanies, locations, workStyle, companySize, desiredSalary: Number(desiredSalary) || 0 }, job, { appliedJobIds, watchedJobIds }) }));
  const co = (id: string) => COMPANIES.find((c) => c.id === id);
  const tiles: [string, number, string, typeof BellRing][] = [["알림", pv.counts["알림"], "text-primary", BellRing], ["확인 필요", pv.counts["확인 필요"], "text-warning", CircleHelp], ["조용히 제외", pv.counts["조용히 제외"], "text-muted", BellOff]];
  return (
    <div className="rounded-[14px] border border-primary/25 bg-primary-surface/30 p-4 sm:col-span-2" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-[14px] font-semibold">이 기준이면 지금 공고 {pv.total}개 중</div>
        <span className="text-[11.5px] text-muted">저장하기 전 값으로 바로 계산해요</span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {tiles.map(([k, v, tone, I]) => (
          <div key={k} className="rounded-[10px] bg-surface p-3">
            <dt className={cn("flex items-center gap-1 text-[12px] font-medium", tone)}><I className="size-3.5" />{k}</dt>
            <dd className="num mt-1 text-[22px] font-bold">{v}<span className="ml-0.5 text-[12px] font-medium text-muted">개</span></dd>
          </div>
        ))}
      </dl>
      <ul className="mt-3 space-y-2 text-sm" aria-label="대표 공고 희망 조건 미리보기">{showcase.map(({ job, outcome }) => <li key={job.id} className="rounded-lg bg-surface p-2"><span className="font-medium">{co(job.companyId)?.name} · {job.title}</span><p className="text-xs text-muted">{outcome.decision} · {outcome.detail}</p></li>)}</ul>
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
        <p className="mt-2 text-[11.5px] text-muted">관심 기업과 지원 관리에 올린 공고는 지역·근무 형태·규모가 달라도 알려요. 조용히 넘긴 공고도 시그 레이더의 처리 기록에는 이유와 함께 남아요.</p>
      </details>
    </div>
  );
}

/** 이력서에 잘 적지 않는 기술이 들어 있으면 한 번에 뺄 수 있게 묻는다. 저절로 지우지는 않는다 */
function DoubtfulSkills({ control, onRemove }: { control: Control<F>; onRemove: (skills: string[]) => void }) {
  const { d } = useUserData();
  const skills = useWatch({ control, name: "skills" });
  const odd = doubtfulSkills(skills ?? [], d.documents, d.projects);
  if (!odd.length) return null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-fg-2">
      <span>이력서에는 잘 적지 않는 것이 {odd.length}개 있어요: {odd.join(", ")}</span>
      <Button type="button" size="xs" variant="secondary" onClick={() => onRemove(skills.filter((s) => !odd.includes(s)))}>{odd.length > 1 ? "모두 빼기" : "빼기"}</Button>
    </p>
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
  return <React.Suspense><ProfileInner /></React.Suspense>;
}

function ProfileInner() {
  const { d, user, mine } = useUserData();
  const sp = useSearchParams();
  const setProfile = useData((s) => s.setProfile);
  const p = d.profile;
  const shown = mine ? { ...p, name: user.name } : p;
  const { register, handleSubmit, control, reset, setValue, getValues, formState: { errors, isDirty } } = useForm<F>({ resolver: zodResolver(schema) as never, defaultValues: formValues(shown) });
  // 처음 로그인한 사람이 인사 창에서 적은 값도 바로 보이게, 창을 마쳤을 때 한 번 더 채운다
  const asked = p.name !== undefined;
  React.useEffect(() => { reset(formValues(shown)); }, [d.userId, asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const appliedJobIds = React.useMemo(() => d.applications.filter((a) => a.stage !== "지원 철회").map((a) => a.jobId), [d.applications]);
  // 내 경험의 'AI가 방금 읽었어요' 카드에서 [확인하기]로 오면 불러오기 창을 바로 연다
  const [importOpen, setImportOpen] = React.useState(sp.get("import") === "1");

  const applyImport = (patch: FactsPatch, n: number) => {
    for (const [k, v] of Object.entries(patch)) setValue(k as keyof F, v as never, { shouldDirty: true });
    toast.success(`자료에서 ${n}개를 넣었어요.`, { description: "확인하고 [저장]을 누르면 반영돼요." });
  };

  const tags = (name: keyof F, suggestions: string[] = []) => <Controller control={control} name={name} render={({ field }) => <TagInput value={field.value as string[]} onChange={field.onChange} suggestions={suggestions} limit={REGIONS.length} id={String(name)} />} />;
  /** 한 줄에 하나씩 적는 칸. 학력이나 강점은 길어서 꼬리표 대신 줄로 보여 준다 */
  const rows = (name: "education" | "learned" | "strengths" | "work", placeholder: string) => <Controller control={control} name={name} render={({ field }) => <Textarea id={name} rows={Math.min(8, Math.max(2, field.value.length + 1))} value={field.value.join("\n")} onChange={(e) => field.onChange(e.target.value.split("\n"))} placeholder={placeholder} />} />;
  const written = (lines: string[]) => lines.map((x) => x.trim()).filter(Boolean);
  const onSubmit = (raw: F) => {
    const v = { ...raw, education: written(raw.education), learned: written(raw.learned), strengths: written(raw.strengths), work: written(raw.work) };
    setProfile(v); reset(formValues(v));
    toast.success("프로필을 저장했어요.", { description: "알림 받을 공고 조건은 다음 새 공고·공고 변경부터 반영돼요." });
  };
  const blankFacts = !p.currentCompany && !p.skills.length && !p.totalYears;

  return (
    <>
    <form onSubmit={handleSubmit(onSubmit)}>
      <PageHeader title="내 프로필" desc="이 브라우저에 프로필을 저장하고, 관심 직무와 알림 받을 공고 조건을 설정할 수 있어요." actions={<><Button type="button" variant="secondary" size="sm" onClick={() => reset(formValues(shown))} disabled={!isDirty}><RotateCcw />되돌리기</Button><Button type="submit" size="sm" disabled={!isDirty}><Save />저장</Button></>} />
      <div className="space-y-4">
        <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
          <Avatar name={user.name} color={user.avatarColor} size={64} />
          <div className="flex-1"><div className="text-[20px] font-bold">{user.name} {!mine && <Badge size="sm" tone="warning">데모용 가상 프로필</Badge>}</div><div className="text-[13px] text-muted">{user.email}</div></div>
          {mine && <div className="w-full sm:w-[160px]"><Label htmlFor="name">이름</Label><Input id="name" autoComplete="name" {...register("name")} placeholder="예: 김시그" />{errors.name && <p className="mt-1 text-[12px] text-error">{errors.name.message}</p>}</div>}
          <div className="w-full sm:w-[360px]"><Label htmlFor="headline">한 줄 소개</Label><Input id="headline" {...register("headline")} placeholder="예: 제휴 마케팅 6년, 데이터 분석가로 이직 준비 중" />{errors.headline && <p className="mt-1 text-[12px] text-error">{errors.headline.message}</p>}</div>
        </Card>

        <Section id="facts" title="나에 대한 정보" desc="직접 적거나, 내 경험에서 추출한 항목을 확인하고 선택해 불러올 수 있어요."
          action={<Button type="button" size="sm" variant={blankFacts ? "primary" : "secondary"} onClick={() => setImportOpen(true)}><Download />자료에서 불러오기</Button>}>
          {blankFacts && (
            <button type="button" onClick={() => setImportOpen(true)} className="flex items-center gap-3 rounded-[12px] border border-dashed border-primary/40 bg-primary-surface/30 px-4 py-3 text-left text-[13px] transition hover:bg-primary-surface/60 sm:col-span-2">
              <UploadCloud className="size-5 shrink-0 text-primary" />
              <span className="flex-1"><b className="font-semibold">경력기술서나 이력서가 있으면 불러오세요.</b> <span className="text-fg-2">학력, 강점, 회사, 기술, 자격증, 어학을 찾아 드려요. 넣을 것만 골라요.</span></span>
            </button>
          )}
          <div><FieldLabel htmlFor="status" uses="공고 분석의 기본 관점">현재 상태</FieldLabel><NativeSelect id="status" placeholder="선택해 주세요" {...register("status")}>{["신입", "경력", "이직 준비", "직무 전환", "커리어 탐색 중"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></div>
          <div><FieldLabel htmlFor="segment" uses="공고 분석을 신입용·경력용으로 나눠요">신입 / 경력</FieldLabel><NativeSelect id="segment" placeholder="선택해 주세요" {...register("segment")}><option>신입</option><option>경력</option></NativeSelect></div>
          <div><FieldLabel htmlFor="totalYears" uses="적합도에서 '경력 ○년 이상' 요건과 비교">총 경력 (년)</FieldLabel><Input id="totalYears" type="number" step="0.01" {...register("totalYears")} />{errors.totalYears && <p className="mt-1 text-[12px] text-error">0~45 사이로 입력해 주세요.</p>}</div>
          <div className="hidden sm:block" aria-hidden />
          <div><FieldLabel htmlFor="currentCompany" uses="경력기술서 초안 머리말">현재 회사</FieldLabel><Input id="currentCompany" {...register("currentCompany")} /></div>
          <div><FieldLabel htmlFor="currentRole" uses="경력기술서 초안 · 면접 운세">현재 직무</FieldLabel><Input id="currentRole" {...register("currentRole")} /></div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="skills" uses="'파이썬', '엑셀'처럼 한글로 쳐도 찾아요">보유 기술</FieldLabel>
            <Controller control={control} name="skills" render={({ field }) => <CatalogTagInput id="skills" value={field.value} onChange={field.onChange} list={SKILLS} placeholder="예: 파이썬, SQL, 태블로" />} />
            <DoubtfulSkills control={control} onRemove={(skills) => setValue("skills", skills, { shouldDirty: true })} /></div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="certificates" uses="경력기술서 초안 Certificates · 정식 이름과 발급기관으로 들어가요">자격증</FieldLabel>
            <Controller control={control} name="certificates" render={({ field }) => <CatalogTagInput id="certificates" value={field.value} onChange={field.onChange} list={CERTIFICATES} label={certLabel} describe={(c) => [c.group, c.issuer].filter(Boolean).join(" · ")} placeholder="예: ADsP, 컴활, SQLD" />} /></div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="languages" uses="경력기술서 초안 Languages">어학</FieldLabel>
            <Controller control={control} name="languages" render={({ field }) => <LanguageInput id="languages" value={field.value} onChange={field.onChange} />} /></div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="awards" uses="받은 상만 적어요 · 들은 교육은 위의 교육 과정에">수상</FieldLabel>{tags("awards")}</div>
        </Section>

        <Section id="intro" title="경력기술서 맨 위에 넣을 내용" desc="프로젝트보다 먼저 나와요. 한 줄에 하나씩 적고, 비워 둔 것은 문서에 나오지 않아요.">
          <div><FieldLabel htmlFor="resumeBirth" uses="필요한 회사에만 · AI에게 보내지 않아요">생년월일 (선택)</FieldLabel><Input id="resumeBirth" type="date" min="1930-01-01" max="2015-12-31" {...register("resumeBirth")} /></div>
          <div><FieldLabel htmlFor="gender" uses="필요한 회사에만 · AI에게 보내지 않아요">성별 (선택)</FieldLabel><NativeSelect id="gender" {...register("gender")}><option value="">적지 않음</option><option>여성</option><option>남성</option></NativeSelect></div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="education" uses="Education · 세로줄( | ) 뒤에 적은 전공과 학점은 다음 줄에 나와요">학력</FieldLabel>{rows("education", "예: 가나대학교 (2012.03 ~ 2016.02) | 경영학과 학사 (3.8 / 4.5)")}</div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="learned" uses="Professional Development · 학교 밖에서 들은 과정과 배운 내용">교육 과정</FieldLabel>{rows("learned", "예: 가나과학원 데이터 분석 과정 (2025.03 ~ 2025.08, 수료): 가설 검정, 회귀 분석, SQL")}</div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="strengths" uses="Strengths · 3~5개가 알맞아요">강점</FieldLabel>{rows("strengths", "예: 데이터 분석: SQL로 고객을 나누고 캠페인 대상을 정함")}</div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="work" uses="Experience · 최근 회사부터">다닌 회사</FieldLabel>{rows("work", "예: 가나미디어 (2018.04 ~ 2024.06) | 광고 분석팀 매니저")}</div>
        </Section>

        <Section id="prefs" title="알림 받을 공고" desc="새 공고나 공고 변경이 생겼을 때, 이 조건에 맞는 공고만 알려 드려요. 맞지 않으면 조용히 넘기고 기록만 남겨요.">
          <PrefPreviewCard control={control} appliedJobIds={appliedJobIds} watchedJobIds={d.monitoredJobs} />
          <div className="sm:col-span-2"><FieldLabel htmlFor="desiredRoles" uses="다른 직무 공고는 조용히 넘겨요">희망 직무</FieldLabel><Controller control={control} name="desiredRoles" render={({ field }) => <RolePicker id="desiredRoles" value={field.value} onChange={field.onChange} />} /></div>
          <div><FieldLabel htmlFor="locations" uses="다른 지역 공고는 조용히 넘겨요 · '서울'은 서울 전체">근무 지역</FieldLabel>{tags("locations", REGIONS)}</div>
          <div><FieldLabel htmlFor="workStyle" uses="다른 근무 형태는 조용히 넘겨요 · 하이브리드는 원격도 포함">근무 형태</FieldLabel>{tags("workStyle", ["출근", "하이브리드", "원격"])}</div>
          <div><FieldLabel htmlFor="companySize" uses="다른 규모는 조용히 넘겨요 · 대기업 1,000명↑, 중견 300명↑">기업 규모</FieldLabel>{tags("companySize", ["대기업", "중견", "스타트업", "유니콘", "외국계"])}</div>
          <div><FieldLabel htmlFor="desiredSalary" uses="공고 연봉 상한이 이보다 낮으면 알림 대신 '확인 필요'">희망 연봉 (만원)</FieldLabel><Input id="desiredSalary" type="number" {...register("desiredSalary")} /></div>
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="interestCompanies" uses="여기 고른 회사는 지역·근무 형태·규모가 달라도 알려요 (직무는 맞아야 해요) · 목록에 없으면 이름 그대로 추가">관심 기업</FieldLabel>
            <Controller control={control} name="interestCompanies" render={({ field }) => <CompanyPicker id="interestCompanies" value={field.value} onChange={field.onChange} />} />
          </div>
        </Section>

        <Section id="plan" title="이직 계획" desc="알림과는 상관없어요. 아래 화면에서 쓰여요.">
          <div><FieldLabel htmlFor="moveTiming" uses="홈 · '즉시'·'3개월 이내'면 마감 7일 전부터 챙겨요">이직 희망 시기</FieldLabel><NativeSelect id="moveTiming" placeholder="선택해 주세요" {...register("moveTiming")}>{["즉시", "3개월 이내", "6개월 이내", "1년 이내", "미정"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></div>
          <div><FieldLabel htmlFor="currentSalary" uses="처우 협의 · 오퍼와 비교하는 기준">현재 연봉 (만원)</FieldLabel><Input id="currentSalary" type="number" {...register("currentSalary")} /></div>
          <div className="sm:col-span-2"><FieldLabel htmlFor="moveReason" uses="AI 모의 면접 · '왜 이직하려고 하세요?' 질문에 힌트로 보여요">이직 이유</FieldLabel><Textarea id="moveReason" rows={3} {...register("moveReason")} /></div>
        </Section>
      </div>
      <div className="sticky bottom-20 mt-6 flex justify-end pr-16 lg:bottom-6">{isDirty && <Button type="submit" className="shadow-pop"><Save />변경사항 저장</Button>}</div>
    </form>
    <ImportFactsDialog key={importOpen ? "open" : "closed"} open={importOpen} onOpenChange={setImportOpen} onApply={applyImport}
      current={{ segment: getValues("segment"), totalYears: Number(getValues("totalYears")) || 0, currentCompany: getValues("currentCompany"), currentRole: getValues("currentRole"), skills: getValues("skills"), certificates: getValues("certificates"), languages: getValues("languages"), awards: getValues("awards"), education: written(getValues("education")), learned: written(getValues("learned")), strengths: written(getValues("strengths")), work: written(getValues("work")), resumeBirth: getValues("resumeBirth"), gender: getValues("gender") }} />
    </>
  );
}
