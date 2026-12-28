"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { topRecommended } from "@/features/job-recommend";
import { useQuery } from "@tanstack/react-query";
import { Bell, BellRing, Building2, Bookmark, BookmarkCheck, Check, Clock, GitCompareArrows, MapPin, Search, X } from "lucide-react";
import { services } from "@/services";
import type { JobFilters } from "@/services/interfaces";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, CompanyMark, Empty, Input, MockBadge, NativeSelect, PageHeader, Segmented, Skeleton } from "@/components/ui/primitives";
import { latestVersion } from "@/features/agent/engine";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { CompareDialog, CompareTray, flipCompare } from "@/components/jobs/compare";
import { FilterChips, Filters, FilterSelect, plain, RecoChip } from "@/components/jobs/filters";
import { RealJobsScreen } from "@/components/jobs/real-jobs";
import { co } from "@/lib/lookup";
import { ROLES } from "@/mocks/roles";
import { currentVersion, JOBS } from "@/mocks/jobs";
import { matchJob } from "@/features/analysis";
import { cn, dday, daysLeft } from "@/lib/utils";
import { toast } from "sonner";

const INDUSTRIES = ["전자·가전", "반도체", "IT·플랫폼", "모빌리티", "미디어·콘텐츠", "이커머스", "핀테크", "로컬·커뮤니티", "패션·리테일", "푸드테크"];
/** 예시 공고에 있는 직무만 */
const JOB_ROLES = [...new Set(JOBS.map((j) => j.roleKey))].map((key) => ({ value: key as string, label: ROLES[key].name }));
const PER = 9;

export default function JobsPage() {
  return <React.Suspense><JobsTabs /></React.Suspense>;
}

/** 실제 공고(회사들이 공개한 공고)를 먼저 보여 주고, 예시 공고(가상)는 섞지 않게 탭으로 나눈다. 주소에 ?tab=mock을 남겨 뒤로 오면 그 탭이 열린다. 로그인한 사람에게는 실제 공고만 보여 준다 */
function JobsTabs() {
  const sp = useSearchParams();
  const { mine } = useUserData();
  const [tab, setTab] = React.useState<"mock" | "real">(sp.get("tab") === "mock" ? "mock" : "real");
  const pick = (v: "mock" | "real") => { setTab(v); window.history.replaceState(null, "", v === "mock" ? "/jobs?tab=mock" : "/jobs"); };
  if (mine) return <RealJobsScreen />;
  const tabs = <Segmented value={tab} onChange={pick} options={[{ value: "real", label: "실제 공고" }, { value: "mock", label: "예시 공고" }]} />;
  return tab === "real" ? <RealJobsScreen tabs={tabs} /> : <JobsInner tabs={tabs} />;
}

function JobsInner({ tabs }: { tabs: React.ReactNode }) {
  const { d } = useUserData();
  const sp = useSearchParams();
  // '내 추천 직무만': 내 프로젝트와 어울리는 상위 3개 직무의 공고만 (주소에 ?reco=1이 있으면 켜 둔다)
  const top = React.useMemo(() => topRecommended(d.projects, 3, d.profile.desiredRoles[0]), [d.projects, d.profile.desiredRoles]);
  const [reco, setReco] = React.useState(sp.get("reco") === "1");
  const [roles, setRoles] = React.useState<string[]>([]);
  const topRoles: string[] = top.map((r) => r.role);
  const update = useData((s) => s.update);
  const [f, setF] = React.useState<JobFilters>({ sort: "추천순", segment: "전체" });
  const [q, setQ] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [cmpOpen, setCmpOpen] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => { setF((x) => ({ ...x, q })); setPage(1); }, 250); return () => clearTimeout(t); }, [q]);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["jobs", f, d.scheduleDay], queryFn: () => services.jobs.searchJobs(f, d.scheduleDay) });
  const list = (data ?? []).filter((j) => (!reco || topRoles.includes(j.roleKey)) && (!roles.length || roles.includes(j.roleKey)));
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const shown = list.slice((page - 1) * PER, page * PER);
  const toggle = (key: "favoriteJobs" | "monitoredJobs", id: string) => update((dd) => ({ [key]: dd[key].includes(id) ? dd[key].filter((x) => x !== id) : [...dd[key], id] }));
  const compare = (id: string) => update((dd) => ({ compareJobs: flipCompare(dd.compareJobs, id, (x) => x === id) }));
  const setArr = (k: "industry" | "remote" | "location", v: string) => { setF((x) => { const arr = x[k] ?? []; return { ...x, [k]: arr.includes(v) ? arr.filter((y) => y !== v) : [...arr, v] }; }); setPage(1); };
  const pickRole = (v: string) => { setRoles((x) => (x.includes(v) ? x.filter((y) => y !== v) : [...x, v])); setPage(1); };
  const set = (next: Partial<JobFilters>) => { setF((x) => ({ ...x, ...next })); setPage(1); };
  const active = roles.length + (reco ? 1 : 0) + (f.industry?.length ?? 0) + (f.remote?.length ?? 0) + (f.location?.length ?? 0) + (f.careerMax !== undefined ? 1 : 0) + (f.salaryMin ? 1 : 0) + (f.deadlineWithin ? 1 : 0);

  return (
    <div>
      <PageHeader title="공고 검색" desc="예시 공고를 직무·지역·경력으로 찾고, 공고 분석에서 입사 후 미리보기와 나와의 적합도를 확인해 보세요."
        eyebrow={<><Badge tone="success">무료 기능</Badge><MockBadge label="가상 공고" /></>} actions={tabs} />

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="기업명, 직무명, 키워드 (예: 제휴, TVOD, PM)" className="pl-10" aria-label="공고 검색" />{q && <button onClick={() => setQ("")} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted" aria-label="지우기"><X className="size-4" /></button>}</div>
        <Segmented value={f.segment ?? "전체"} onChange={(v) => setF({ ...f, segment: v })} options={[{ value: "전체", label: "전체" }, { value: "경력", label: "경력" }, { value: "신입", label: "신입" }]} />
        <NativeSelect value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value as JobFilters["sort"] })} className="md:w-[150px]" aria-label="정렬"><option>추천순</option><option>최신순</option><option>마감 임박순</option></NativeSelect>
        <Link href="/jobs/analyze" className={buttonVariants({ variant: "secondary" })}>공고 직접 분석</Link>
      </div>

      <Filters active={active} onReset={() => { setF({ sort: f.sort, segment: f.segment, q: f.q }); setRoles([]); setReco(false); setPage(1); }}>
        <FilterChips label="직무" options={JOB_ROLES} picked={roles} onFlip={pickRole} first={<RecoChip on={reco} roles={top.map((r) => r.title)} onClick={() => { setReco(!reco); setPage(1); }} />} />
        <FilterChips label="산업" options={plain(INDUSTRIES)} picked={f.industry ?? []} onFlip={(v) => setArr("industry", v)} />
        <div className="grid gap-3 lg:grid-cols-[auto_1fr] lg:gap-x-8">
          <FilterChips label="지역" options={plain(["서울", "경기", "제주"])} picked={f.location ?? []} onFlip={(v) => setArr("location", v)} />
          <FilterChips label="근무 형태" options={plain(["출근", "하이브리드", "원격"])} picked={f.remote ?? []} onFlip={(v) => setArr("remote", v)} />
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-x-8">
          <FilterSelect label="요구 경력" value={f.careerMax} onChange={(v) => set({ careerMax: v ? Number(v) : undefined })} options={[0, 2, 3, 5, 7].map((n) => ({ value: n, label: n ? `${n}년 이하` : "신입" }))} />
          <FilterSelect label="연봉" value={f.salaryMin} onChange={(v) => set({ salaryMin: v ? Number(v) : undefined })} options={[6000, 7000, 8000, 9000].map((n) => ({ value: n, label: `${n.toLocaleString()}만원 이상` }))} />
          <FilterSelect label="마감일" value={f.deadlineWithin} onChange={(v) => set({ deadlineWithin: v ? Number(v) : undefined })} options={[7, 14, 30].map((n) => ({ value: n, label: `${n}일 이내` }))} />
        </div>
      </Filters>

      <div className="mt-5 mb-3 flex items-center justify-between text-[13px] text-muted"><span>검색 결과 <b className="num text-fg">{list.length}</b>건</span><span className="inline-flex items-center gap-1"><BellRing className="size-3.5" aria-hidden />변경 알림 켠 공고 {d.monitoredJobs.length}건</span></div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Card key={i} className="space-y-3 p-5"><Skeleton className="h-9 w-9" /><Skeleton className="w-2/3" /><Skeleton className="w-1/2" /><Skeleton className="h-12" /></Card>)}</div>
      ) : isError ? (
        <Card><Empty title="공고를 불러오지 못했어요." desc="잠시 후 검색을 다시 시도해 주세요." action={<Button size="sm" onClick={() => void refetch()}>다시 시도</Button>} /></Card>
      ) : list.length === 0 ? (
        <Card><Empty icon={<Sig size={64} mood="thinking" />} title="조건에 맞는 공고가 없어요." desc="필터를 줄여 보거나, 다른 사이트에서 본 공고라면 URL·본문을 넣어 직접 분석해 보세요." action={<Link href="/jobs/analyze" className={buttonVariants({ size: "sm" })}>공고 직접 분석</Link>} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((j) => {
            const c = co(j.companyId);
            const v = latestVersion(d, j.id) ?? currentVersion(j);
            const m = matchJob({ jobId: j.id, userId: d.userId, roleKey: j.roleKey, version: v, projects: d.projects, profile: d.profile });
            const fav = d.favoriteJobs.includes(j.id), mon = d.monitoredJobs.includes(j.id), cmp = d.compareJobs.includes(j.id);
            const left = daysLeft(v.deadline ?? j.deadline);
            return (
              <Card key={j.id} className={cn("group flex flex-col p-5 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]", cmp && "border-primary ring-2 ring-[var(--ring)]")}>
                <div className="flex items-start gap-3">
                  <CompanyMark name={c.name} color={c.color} size={40} />
                  <div className="min-w-0 flex-1"><div className="text-[13px] text-muted">{c.name} · {c.industry}</div><Link href={`/jobs/${j.id}`} className="mt-0.5 block text-[16px] leading-snug font-semibold group-hover:text-primary">{v.title}</Link></div>
                  <button onClick={() => toggle("favoriteJobs", j.id)} className="rounded-[8px] p-1 text-muted hover:bg-surface-2" aria-pressed={fav} aria-label={fav ? "저장 해제" : "저장하기"} title={fav ? "저장됨 · 직무 탐색 › 관심 공고에서 볼 수 있어요" : "저장하기"}>{fav ? <BookmarkCheck className="size-[18px] text-primary" /> : <Bookmark className="size-[18px]" />}</button>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[12px]">
                  <Badge size="sm" tone="outline">{j.segment} {j.careerMin ? `${j.careerMin}년+` : ""}</Badge>
                  <Badge size="sm" tone="outline"><MapPin />{j.location}</Badge>
                  <Badge size="sm" tone="outline">{j.remote}</Badge>
                  <Badge size="sm" tone={left <= 7 ? "error" : "neutral"}><Clock />{dday(v.deadline ?? j.deadline)}</Badge>
                  {v.version > 1 && <Badge size="sm" tone="warning">변경 v{v.version}</Badge>}
                </div>
                <p className="mt-3 line-clamp-2 text-[13px] text-fg-2">{j.summary}</p>
                <div className="mt-3 rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-fg-2">필수요건 {m.requiredTotal}개 중 <b className="num text-primary">{m.requiredMet}개</b> 근거 확인 · {ROLES[j.roleKey].name}</div>
                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
                  <Link href={`/jobs/${j.id}?instant=1`} className={cn(buttonVariants({ size: "xs" }), "flex-1")}>공고 분석</Link>
                  <Link href={`/companies/${j.companyId}?job=${j.id}`} className={cn(buttonVariants({ size: "xs", variant: "secondary" }), "flex-1")}><Building2 />기업 분석</Link>
                  <Button size="xs" variant={cmp ? "soft" : "secondary"} onClick={() => compare(j.id)} aria-pressed={cmp} aria-label={cmp ? "비교함에서 빼기" : "비교함에 담기"} title={cmp ? "비교함에 담김 · 누르면 빠져요" : "비교함에 담기 · 2개부터 비교할 수 있어요"}>{cmp ? <Check /> : <GitCompareArrows />}</Button>
                  <Button size="xs" variant={mon ? "soft" : "secondary"} onClick={() => { toggle("monitoredJobs", j.id); toast(mon ? "변경 알림을 껐어요." : "변경 알림을 켰어요.", { description: mon ? "이제 희망 조건에 맞을 때만 알려드려요." : "마감·요건이 바뀌면 희망 조건과 달라도 알림 센터로 알려드려요." }); }} aria-pressed={mon} aria-label={mon ? "변경 알림 끄기" : "변경 알림 켜기"} title={mon ? "변경 알림 켜짐 · 누르면 꺼요" : "변경 알림 켜기 · 마감·요건이 바뀌면 알려드려요"}>{mon ? <BellRing /> : <Bell />}</Button>
                </div>
                <div className="mt-2 text-[11px] text-muted">출처 · {j.source}</div>
              </Card>
            );
          })}
        </div>
      )}

      {pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-1">
          <Button size="xs" variant="ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>이전</Button>
          {Array.from({ length: pages }).map((_, i) => <button key={i} onClick={() => setPage(i + 1)} className={cn("num size-8 rounded-[8px] text-[13px]", page === i + 1 ? "bg-fg text-bg" : "text-fg-2 hover:bg-surface-2")}>{i + 1}</button>)}
          <Button size="xs" variant="ghost" disabled={page === pages} onClick={() => setPage(page + 1)}>다음</Button>
        </div>
      )}

      <CompareTray items={d.compareJobs.flatMap((id) => { const j = JOBS.find((x) => x.id === id); return j ? [{ id, company: co(j.companyId).name, title: currentVersion(j).title }] : []; })} onRemove={compare} onClear={() => update(() => ({ compareJobs: [] }))} onOpen={() => setCmpOpen(true)} />
      <MockCompare open={cmpOpen} onOpenChange={setCmpOpen} />
    </div>
  );
}

function MockCompare({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const rows = d.compareJobs.map((id) => {
    const base = JOBS.find((x) => x.id === id)!, v = latestVersion(d, id) ?? currentVersion(base);
    const m = matchJob({ jobId: id, userId: d.userId, roleKey: base.roleKey, version: v, projects: d.projects, profile: d.profile });
    return { id, base, v, m, c: co(base.companyId) };
  });
  return (
    <CompareDialog open={open} onOpenChange={onOpenChange} onClear={() => update(() => ({ compareJobs: [] }))} desc="필수요건 충족, 조건, 추천 프로젝트를 나란히 비교해요." rows={[
      ["기업 · 직무", rows.map((r) => <div key={r.id}><div className="font-semibold">{r.c.name}</div><div className="text-muted">{r.v.title}</div></div>)],
      ["직무 분류", rows.map((r) => ROLES[r.base.roleKey].name)],
      ["요구 경력", rows.map((r) => (r.base.careerMin ? `${r.base.careerMin}년 이상` : "신입"))],
      ["연봉 (가상)", rows.map((r) => (r.base.salaryMin ? `${r.base.salaryMin.toLocaleString()}~${r.base.salaryMax?.toLocaleString()}만원` : "협의"))],
      ["근무 형태", rows.map((r) => `${r.base.location} · ${r.base.remote}`)],
      ["마감", rows.map((r) => dday(r.v.deadline))],
      ["필수요건 근거", rows.map((r) => <b key={r.id} className="num text-primary">{r.m.requiredMet}/{r.m.requiredTotal}</b>)],
      ["확인 필요", rows.map((r) => `${r.m.toConfirm.length + r.m.gaps.length}건`)],
      ["대표 프로젝트", rows.map((r) => r.m.topProjects[0]?.project.name ?? "-")],
    ]} />
  );
}
