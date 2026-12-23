"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { topRecommended } from "@/features/job-recommend";
import { useQuery } from "@tanstack/react-query";
import { Bell, BellRing, Building2, Bookmark, BookmarkCheck, Check, Clock, GitCompareArrows, MapPin, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { services } from "@/services";
import type { JobFilters } from "@/services/interfaces";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, Chip, CompanyMark, Empty, Input, MockBadge, NativeSelect, PageHeader, Segmented, Skeleton } from "@/components/ui/primitives";
import { latestVersion } from "@/features/agent/engine";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { RealJobsScreen } from "@/components/jobs/real-jobs";
import { co } from "@/lib/lookup";
import { ROLES } from "@/mocks/roles";
import { currentVersion, JOBS } from "@/mocks/jobs";
import { matchJob } from "@/features/analysis";
import { cn, dday, daysLeft } from "@/lib/utils";
import { toast } from "sonner";

const INDUSTRIES = ["전자·가전", "반도체", "IT·플랫폼", "모빌리티", "미디어·콘텐츠", "이커머스", "핀테크", "로컬·커뮤니티", "패션·리테일", "푸드테크"];
const PER = 9;

export default function JobsPage() {
  return <React.Suspense><JobsTabs /></React.Suspense>;
}

/** 예시 공고(가상)와 실제 공고(회사들이 공개한 공고)는 섞지 않고 탭으로 나눈다. 주소에 ?tab=real을 남겨 뒤로 오면 그 탭이 열린다 */
function JobsTabs() {
  const sp = useSearchParams();
  const [tab, setTab] = React.useState<"mock" | "real">(sp.get("tab") === "real" ? "real" : "mock");
  const pick = (v: "mock" | "real") => { setTab(v); window.history.replaceState(null, "", v === "real" ? "/jobs?tab=real" : "/jobs"); };
  const tabs = <Segmented value={tab} onChange={pick} options={[{ value: "mock", label: "예시 공고" }, { value: "real", label: "실제 공고" }]} />;
  return tab === "real" ? <RealJobsScreen tabs={tabs} /> : <JobsInner tabs={tabs} />;
}

function JobsInner({ tabs }: { tabs: React.ReactNode }) {
  const { d } = useUserData();
  const sp = useSearchParams();
  // '내 추천 직무만': MY 커리어 › 추천 직무 상위 3개 직무의 공고만 (추천 직무 화면에서 ?reco=1, 특정 직무면 &role=)
  const top = React.useMemo(() => topRecommended(d.projects, 3, d.profile.desiredRoles[0]), [d.projects, d.profile.desiredRoles]);
  const [reco, setReco] = React.useState(sp.get("reco") === "1");
  const [roleOnly, setRoleOnly] = React.useState<string | null>(sp.get("role"));
  const recoKeys: string[] = roleOnly ? [roleOnly] : top.map((r) => r.role);
  const update = useData((s) => s.update);
  const [f, setF] = React.useState<JobFilters>({ sort: "추천순", segment: "전체" });
  const [q, setQ] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [showFilters, setShowFilters] = React.useState(false);
  const [cmpOpen, setCmpOpen] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => { setF((x) => ({ ...x, q })); setPage(1); }, 250); return () => clearTimeout(t); }, [q]);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["jobs", f, d.scheduleDay], queryFn: () => services.jobs.searchJobs(f, d.scheduleDay) });
  const list = (data ?? []).filter((j) => !reco || recoKeys.includes(j.roleKey));
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const shown = list.slice((page - 1) * PER, page * PER);
  const toggle = (key: "favoriteJobs" | "monitoredJobs" | "compareJobs", id: string, max?: number) => update((dd) => {
    const has = dd[key].includes(id);
    if (!has && max && dd[key].length >= max) { toast.error(`최대 ${max}개까지 비교할 수 있어요.`); return {}; }
    return { [key]: has ? dd[key].filter((x) => x !== id) : [...dd[key], id] };
  });
  const setArr = (k: "industry" | "remote" | "location", v: string) => { setF((x) => { const arr = x[k] ?? []; return { ...x, [k]: arr.includes(v) ? arr.filter((y) => y !== v) : [...arr, v] }; }); setPage(1); };
  const active = (f.industry?.length ?? 0) + (f.remote?.length ?? 0) + (f.location?.length ?? 0) + (f.careerMax !== undefined ? 1 : 0) + (f.salaryMin ? 1 : 0) + (f.deadlineWithin ? 1 : 0);

  return (
    <div>
      <PageHeader title="공고 검색" desc="예시 공고를 직무·지역·경력으로 찾고, 공고 분석에서 입사 후 미리보기와 나와의 적합도를 확인해 보세요."
        eyebrow={<><Badge tone="success">무료 기능</Badge><MockBadge label="가상 공고" /></>} actions={tabs} />

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="기업명, 직무명, 키워드 (예: 제휴, TVOD, PM)" className="pl-10" aria-label="공고 검색" />{q && <button onClick={() => setQ("")} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted" aria-label="지우기"><X className="size-4" /></button>}</div>
        <Segmented value={f.segment ?? "전체"} onChange={(v) => setF({ ...f, segment: v })} options={[{ value: "전체", label: "전체" }, { value: "경력", label: "경력" }, { value: "신입", label: "신입" }]} />
        <NativeSelect value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value as JobFilters["sort"] })} className="md:w-[150px]" aria-label="정렬"><option>추천순</option><option>최신순</option><option>마감 임박순</option></NativeSelect>
        <Link href="/jobs/analyze" className={buttonVariants({ variant: "secondary" })}>공고 직접 분석</Link>
        <Button variant="secondary" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal />필터{active ? ` ${active}` : ""}</Button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Chip active={reco} onClick={() => { setReco(!reco); if (reco) setRoleOnly(null); setPage(1); }}>{reco ? <Check /> : <Sparkles />}내 추천 직무만</Chip>
        {reco && roleOnly && ROLES[roleOnly as keyof typeof ROLES] && <Chip active onClick={() => setRoleOnly(null)}>{ROLES[roleOnly as keyof typeof ROLES].name}만<X /></Chip>}
        <span className="text-[12px] text-muted">
          {top.length ? <>MY 커리어 추천: {top.map((r) => r.title).join(" · ")}</> : "내 경험을 올리면 추천 직무가 생겨요"} · <Link href="/career/experience?tab=recommend" className="underline-offset-2 hover:text-fg hover:underline">추천 직무 보기</Link>
        </span>
      </div>

      {showFilters && (
        <Card className="mt-3 space-y-4 p-4 animate-fade-in">
          <div className="flex flex-wrap items-center gap-2"><span className="w-16 text-[12px] font-medium text-muted">산업</span>{INDUSTRIES.map((i) => <Chip key={i} active={f.industry?.includes(i)} onClick={() => setArr("industry", i)}>{i}</Chip>)}</div>
          <div className="flex flex-wrap items-center gap-2"><span className="w-16 text-[12px] font-medium text-muted">근무 형태</span>{["출근", "하이브리드", "원격"].map((i) => <Chip key={i} active={f.remote?.includes(i)} onClick={() => setArr("remote", i)}>{i}</Chip>)}
            <span className="ml-4 w-10 text-[12px] font-medium text-muted">지역</span>{["서울", "경기", "제주"].map((i) => <Chip key={i} active={f.location?.includes(i)} onClick={() => setArr("location", i)}>{i}</Chip>)}</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-[12px] text-muted">요구 경력 (내 경력 이하)<NativeSelect value={f.careerMax ?? ""} onChange={(e) => setF({ ...f, careerMax: e.target.value ? Number(e.target.value) : undefined })} className="mt-1 h-9"><option value="">전체</option>{[0, 2, 3, 5, 7].map((n) => <option key={n} value={n}>{n}년 이하 요구</option>)}</NativeSelect></label>
            <label className="text-[12px] text-muted">연봉 (상한 기준)<NativeSelect value={f.salaryMin ?? ""} onChange={(e) => setF({ ...f, salaryMin: e.target.value ? Number(e.target.value) : undefined })} className="mt-1 h-9"><option value="">전체</option>{[6000, 7000, 8000, 9000].map((n) => <option key={n} value={n}>{n.toLocaleString()}만원 이상</option>)}</NativeSelect></label>
            <label className="text-[12px] text-muted">마감일<NativeSelect value={f.deadlineWithin ?? ""} onChange={(e) => setF({ ...f, deadlineWithin: e.target.value ? Number(e.target.value) : undefined })} className="mt-1 h-9"><option value="">전체</option><option value={7}>7일 이내</option><option value={14}>14일 이내</option><option value={30}>30일 이내</option></NativeSelect></label>
          </div>
          {active > 0 && <button onClick={() => setF({ sort: f.sort, segment: f.segment, q: f.q })} className="text-[12px] text-primary">필터 초기화</button>}
        </Card>
      )}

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
                  <Button size="xs" variant={cmp ? "soft" : "secondary"} onClick={() => toggle("compareJobs", j.id, 3)} aria-pressed={cmp} aria-label={cmp ? "비교함에서 빼기" : "비교함에 담기"} title={cmp ? "비교함에 담김 · 누르면 빠져요" : "비교함에 담기 · 2개부터 비교할 수 있어요"}>{cmp ? <Check /> : <GitCompareArrows />}</Button>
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

      <CompareTray ids={d.compareJobs} onRemove={(id) => toggle("compareJobs", id)} onClear={() => update(() => ({ compareJobs: [] }))} onOpen={() => setCmpOpen(true)} />
      <CompareDialog open={cmpOpen} onOpenChange={setCmpOpen} />
    </div>
  );
}

/** 비교함: 공고를 하나라도 담으면 화면 아래에 떠서, 무엇이 담겼고 몇 개 더 담으면 되는지 보여 준다 (쇼핑몰 상품 비교처럼) */
function CompareTray({ ids, onRemove, onClear, onOpen }: { ids: string[]; onRemove: (id: string) => void; onClear: () => void; onOpen: () => void }) {
  if (!ids.length) return null;
  const items = ids.map((id) => JOBS.find((x) => x.id === id)).filter((x): x is (typeof JOBS)[number] => !!x);
  const ready = items.length >= 2;
  return (
    <>
    {/* 비교함이 마지막 카드를 가리지 않게 아래 여백 */}
    <div aria-hidden className="h-24" />
    <div role="region" aria-label="공고 비교함" className="fixed inset-x-0 bottom-[76px] z-40 flex justify-center px-3 lg:bottom-6">
      <div className="flex w-full max-w-[760px] items-center gap-3 rounded-[18px] border border-border bg-surface/95 p-2.5 pl-4 shadow-pop backdrop-blur-md">
        <div className="hidden shrink-0 text-[13px] font-semibold sm:block">비교함 <span className="num text-primary">{items.length}</span><span className="text-muted">/3</span></div>
        <ul className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {items.map((j) => (
            <li key={j.id} className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface-2 py-1 pr-1 pl-2.5 text-[12px]">
              <span className="max-w-[160px] truncate"><b className="font-semibold">{co(j.companyId).name}</b><span className="hidden sm:inline"> · {currentVersion(j).title}</span></span>
              <button type="button" onClick={() => onRemove(j.id)} aria-label={`${co(j.companyId).name} 비교함에서 빼기`} className="rounded-full p-0.5 text-muted hover:bg-surface-3 hover:text-fg"><X className="size-3.5" /></button>
            </li>
          ))}
          {!ready && <li className="hidden shrink-0 items-center px-1 text-[12px] text-muted sm:flex">1개 더 담으면 비교할 수 있어요</li>}
        </ul>
        <button type="button" onClick={onClear} className="hidden shrink-0 text-[12px] text-muted hover:text-fg sm:block">비우기</button>
        <Button size="sm" disabled={!ready} onClick={onOpen} title={ready ? undefined : "2개부터 비교할 수 있어요"}><GitCompareArrows />{ready ? "비교하기" : <><span className="sm:hidden">1개 더 담기</span><span className="hidden sm:inline">비교하기</span></>}</Button>
      </div>
    </div>
    </>
  );
}

function CompareDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const rows = d.compareJobs.map((id) => {
    const vs = d.jobVersions[id]; const v = vs[vs.length - 1];
    const base = JOBS.find((x) => x.id === id)!;
    const m = matchJob({ jobId: id, userId: d.userId, roleKey: base.roleKey, version: v, projects: d.projects, profile: d.profile });
    return { id, base, v, m, c: co(base.companyId) };
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="공고 비교" desc="필수요건 충족, 조건, 추천 프로젝트를 나란히 비교해요." size="xl" footer={<Button variant="secondary" size="sm" onClick={() => update(() => ({ compareJobs: [] }))}>비교 목록 비우기</Button>}>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[720px] text-[13px]">
            <tbody>
              {[["기업 · 직무", (r: typeof rows[number]) => <div><div className="font-semibold">{r.c.name}</div><div className="text-muted">{r.v.title}</div></div>],
                ["직무 분류", (r: typeof rows[number]) => ROLES[r.base.roleKey].name],
                ["요구 경력", (r: typeof rows[number]) => `${r.base.careerMin}년 이상`],
                ["연봉 (가상)", (r: typeof rows[number]) => r.base.salaryMin ? `${r.base.salaryMin.toLocaleString()}~${r.base.salaryMax?.toLocaleString()}만원` : "협의"],
                ["근무 형태", (r: typeof rows[number]) => `${r.base.location} · ${r.base.remote}`],
                ["마감", (r: typeof rows[number]) => dday(r.v.deadline)],
                ["필수요건 근거", (r: typeof rows[number]) => <b className="num text-primary">{r.m.requiredMet}/{r.m.requiredTotal}</b>],
                ["확인 필요", (r: typeof rows[number]) => r.m.toConfirm.length + r.m.gaps.length + "건"],
                ["대표 프로젝트", (r: typeof rows[number]) => r.m.topProjects[0]?.project.name ?? "-"],
              ].map(([label, fn]) => (
                <tr key={label as string} className="border-b border-border"><th className="w-[130px] py-3 pr-3 text-left font-medium text-muted">{label as string}</th>{rows.map((r) => <td key={r.id} className="py-3 pr-3 align-top">{(fn as (r: typeof rows[number]) => React.ReactNode)(r)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
