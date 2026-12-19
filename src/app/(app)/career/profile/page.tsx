"use client";
import * as React from "react";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { ArrowRight, FolderKanban, Save, RotateCcw, UploadCloud } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Avatar, Card, Input, Label, NativeSelect, PageHeader, Textarea, Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { TagInput } from "@/components/ui/tag-input";
import { COMPANIES } from "@/mocks/companies";
import { toast } from "sonner";
import { AccountCareerCard } from "@/components/account/account-career-card";
import { DRAFT_TAG, missingFields, unusedDocuments } from "@/features/projects-from-docs";

/** 내 경력 자료 요약: 자료 등록 → 프로젝트 보관함으로 가는 길 */
function CareerMaterials() {
  const { d } = useUserData();
  const applied = d.projects.filter((p) => !p.archived);
  const toCheck = applied.filter((p) => p.aiTags.includes(DRAFT_TAG) && missingFields(p).length).length;
  const waiting = unusedDocuments(d.documents, d.projects).length;
  const stats: [string, number, string][] = [["등록한 자료", d.documents.length, "개"], ["적용한 프로젝트", applied.length, "개"], ["확인 필요", toCheck, "개"]];
  return (
    <Card className="grid gap-5 p-6 md:grid-cols-[220px_1fr]">
      <div><div className="text-[15px] font-semibold">내 경력 자료</div><p className="mt-1 text-[12px] text-muted">적합도 분석과 지원서의 근거가 되는 자료와 프로젝트</p></div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <dl className="grid flex-1 grid-cols-3 gap-3">{stats.map(([k, v, u]) => <div key={k} className="rounded-[10px] bg-surface-2 p-3"><dt className="text-[12px] text-muted">{k}</dt><dd className={`num mt-1 text-[20px] font-bold ${k === "확인 필요" && v ? "text-warning" : ""}`}>{v}<span className="ml-0.5 text-[13px] font-medium text-muted">{u}</span></dd></div>)}</dl>
        <div className="flex flex-wrap gap-2">
          <Link href="/career/documents"><Button type="button" variant="secondary" size="sm"><UploadCloud />자료 등록{waiting > 0 && <Badge size="sm" tone="primary">새 자료 {waiting}</Badge>}</Button></Link>
          <Link href="/career/projects"><Button type="button" size="sm"><FolderKanban />프로젝트 보관함<ArrowRight /></Button></Link>
        </div>
      </div>
    </Card>
  );
}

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

function Section({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return <Card className="grid gap-6 p-6 md:grid-cols-[220px_1fr]"><div><div className="text-[15px] font-semibold">{title}</div>{desc && <p className="mt-1 text-[12px] text-muted">{desc}</p>}</div><div className="grid gap-4 sm:grid-cols-2">{children}</div></Card>;
}

export default function ProfilePage() {
  const { d, user } = useUserData();
  const setProfile = useData((s) => s.setProfile);
  const p = d.profile;
  const { register, handleSubmit, control, reset, formState: { errors, isDirty } } = useForm<F>({ resolver: zodResolver(schema) as never, defaultValues: p as unknown as F });
  React.useEffect(() => { reset(p as unknown as F); }, [d.userId]); // eslint-disable-line react-hooks/exhaustive-deps
  const tags = (name: keyof F, suggestions: string[] = []) => <Controller control={control} name={name} render={({ field }) => <TagInput value={field.value as string[]} onChange={field.onChange} suggestions={suggestions} id={String(name)} />} />;
  const onSubmit = (v: F) => { setProfile(v); reset(v); toast.success("프로필을 저장했어요.", { description: "공고 관련성 판단과 추천에 바로 반영돼요." }); };
  return (
    <>
    <form onSubmit={handleSubmit(onSubmit)}>
      <PageHeader title="내 프로필" desc="AI가 공고 관련성과 적합도를 판단하는 기준이에요. 언제든 수정할 수 있어요." actions={<><Button type="button" variant="secondary" size="sm" onClick={() => reset(p as unknown as F)} disabled={!isDirty}><RotateCcw />되돌리기</Button><Button type="submit" size="sm" disabled={!isDirty}><Save />저장</Button></>} />
      <div className="space-y-4">
        <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center"><Avatar name={user.name} color={user.avatarColor} size={64} /><div className="flex-1"><div className="text-[20px] font-bold">{user.name} <Badge size="sm" tone="warning">데모용 가상 프로필</Badge></div><div className="text-[13px] text-muted">{user.email}</div></div><div className="w-full sm:w-[360px]"><Label htmlFor="headline">한 줄 소개</Label><Input id="headline" {...register("headline")} />{errors.headline && <p className="mt-1 text-[12px] text-error">{errors.headline.message}</p>}</div></Card>
        <CareerMaterials />
        <Section title="기본 정보" desc="신입·경력 여부와 현재 상태">
          <div><Label htmlFor="status">현재 상태</Label><NativeSelect id="status" {...register("status")}>{["신입", "경력", "이직 준비", "직무 전환", "커리어 탐색 중"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></div>
          <div><Label htmlFor="segment">신입 / 경력</Label><NativeSelect id="segment" {...register("segment")}><option>신입</option><option>경력</option></NativeSelect></div>
          <div><Label htmlFor="totalYears">총 경력 (년)</Label><Input id="totalYears" type="number" step="0.1" {...register("totalYears")} />{errors.totalYears && <p className="mt-1 text-[12px] text-error">0~45 사이로 입력해 주세요.</p>}</div>
          <div><Label htmlFor="moveTiming">이직 희망 시기</Label><NativeSelect id="moveTiming" {...register("moveTiming")}>{["즉시", "3개월 이내", "6개월 이내", "1년 이내", "미정"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></div>
          <div><Label htmlFor="currentCompany">현재 회사</Label><Input id="currentCompany" {...register("currentCompany")} /></div>
          <div><Label htmlFor="currentRole">현재 직무</Label><Input id="currentRole" {...register("currentRole")} /></div>
        </Section>
        <Section title="희망 조건" desc="관련 없는 공고는 조용히 제외하는 기준">
          <div className="sm:col-span-2"><Label>희망 직무</Label>{tags("desiredRoles", ["제휴마케팅", "플랫폼 사업개발", "AI 서비스 기획", "신사업 전략", "데이터 분석", "Product Manager"])}</div>
          <div className="sm:col-span-2"><Label>관심 산업</Label>{tags("industries", ["전자·가전", "IT·플랫폼", "미디어·콘텐츠", "이커머스", "핀테크"])}</div>
          <div><Label htmlFor="currentSalary">현재 연봉 (만원)</Label><Input id="currentSalary" type="number" {...register("currentSalary")} /></div>
          <div><Label htmlFor="desiredSalary">희망 연봉 (만원)</Label><Input id="desiredSalary" type="number" {...register("desiredSalary")} /></div>
          <div><Label>선호 근무 지역</Label>{tags("locations", ["서울", "경기 성남시", "원격"])}</div>
          <div><Label>기업 규모</Label>{tags("companySize", ["대기업", "중견", "유니콘", "스타트업", "외국계"])}</div>
          <div><Label>근무 방식</Label>{tags("workStyle", ["출근", "하이브리드", "원격"])}</div>
          <div><Label>포기할 수 없는 조건</Label>{tags("mustHaves")}</div>
          <div className="sm:col-span-2"><Label>관심 기업</Label><Controller control={control} name="interestCompanies" render={({ field }) => <div className="flex flex-wrap gap-1.5">{COMPANIES.map((c) => { const on = field.value.includes(c.id); return <button type="button" key={c.id} onClick={() => field.onChange(on ? field.value.filter((x: string) => x !== c.id) : [...field.value, c.id])} className={`h-8 rounded-full border px-3 text-[13px] ${on ? "border-primary bg-primary-surface text-primary" : "border-border text-fg-2"}`}>{c.name}</button>; })}</div>} /></div>
          <div className="sm:col-span-2"><Label htmlFor="moveReason">이직 이유</Label><Textarea id="moveReason" rows={3} {...register("moveReason")} /></div>
        </Section>
        <Section title="역량 · 이력" desc="보유 기술, 자격증, 어학, 수상·교육">
          <div className="sm:col-span-2"><Label>보유 기술</Label>{tags("skills", ["SQL", "Python", "Tableau", "GA4", "Figma"])}</div>
          <div><Label>자격증</Label>{tags("certificates")}</div>
          <div><Label>어학</Label>{tags("languages")}</div>
          <div className="sm:col-span-2"><Label>수상 및 교육 이력</Label>{tags("awards")}</div>
        </Section>
      </div>
      <div className="sticky bottom-20 mt-6 flex justify-end lg:bottom-6">{isDirty && <Button type="submit" className="shadow-pop"><Save />변경사항 저장</Button>}</div>
    </form>
    {/* 로그인 계정: 내 경력·관심 공고·기록 동의 (폼 안에 두면 form이 겹쳐서 밖에 둔다) */}
    <div className="mt-6"><AccountCareerCard /></div>
    </>
  );
}
