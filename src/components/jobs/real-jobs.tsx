"use client";
/** 공고 검색 › 실제 공고: 회사들이 공개한 한국 근무 공고. 예시 공고 화면과 같은 틀을 쓴다. */
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Bell, BellRing, Bookmark, BookmarkCheck, Check, Clock, ExternalLink, GitCompareArrows, Loader2, MapPin, Search, X } from "lucide-react";
import { toast } from "sonner";
import { ANALYZE_KEY } from "@/components/dashboard/analyze-input";
import { Sig } from "@/components/brand/sig";
import { CompareTray, flipCompare } from "@/components/jobs/compare";
import { FilterChips, Filters, FilterSelect, plain, RecoChip } from "@/components/jobs/filters";
import { RealCompare, useSaveReal, useWatchReal } from "@/components/jobs/real-actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge, Card, CompanyMark, Empty, Input, NativeSelect, PageHeader, Segmented, Skeleton } from "@/components/ui/primitives";
import { topRecommended } from "@/features/job-recommend";
import type { RealJob } from "@/features/real-jobs/boards";
import { importRealJob, REAL_JOBS } from "@/features/real-jobs/client";
import { NO_PLACE, PLACES } from "@/features/real-jobs/places";
import { JOB_GROUPS, jobGroupOf } from "@/features/real-jobs/groups";
import { jobTitleOf } from "@/features/real-jobs/record";
import { newToday, pageNumbers, searchRealJobs, type RealFilters } from "@/features/real-jobs/search";
import { cn, fmtDateTime, fromNow, readAgo } from "@/lib/utils";
import { ROLES } from "@/mocks/roles";
import { useData, useUserData } from "@/stores/data";

const PER = 9;
const START = { segment: "전체", sort: "추천순", industry: [], place: [], remote: [], groups: [], type: [] } satisfies RealFilters;
type Picks = "industry" | "place" | "remote" | "groups" | "type";

/** 같은 화면이 열려 있어도 새 분석이 시작되게 때를 붙인다 */
const newAnalysis = () => `/jobs/analyze?t=${Date.now()}`;

export function RealJobsScreen({ tabs }: { tabs: React.ReactNode }) {
  const { d } = useUserData();
  const router = useRouter(), sp = useSearchParams();
  const update = useData((s) => s.update);
  const { data, isLoading, isError, refetch } = useQuery(REAL_JOBS);
  const top = React.useMemo(() => topRecommended(d.projects, 3, d.profile.desiredRoles[0]), [d.projects, d.profile.desiredRoles]);
  const [q, setQ] = React.useState("");
  const [f, setF] = React.useState<RealFilters & Record<Picks, string[]>>(START);
  const [reco, setReco] = React.useState(sp.get("reco") === "1"); // 내 경험의 '추천 공고'에서 오면 켜 둔다
  const [comparing, setComparing] = React.useState(false);
  const save = useSaveReal(), watch = useWatchReal();
  const [page, setPage] = React.useState(1);
  const [opening, setOpening] = React.useState<string | null>(null);

  const jobs = React.useMemo(() => data?.jobs ?? [], [data]);
  const count = (key: "company" | "industry") => [...jobs.reduce((m, j) => m.set(j[key], (m.get(j[key]) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const topRoles = top.map((r) => r.role);
  const list = searchRealJobs(jobs, { ...f, q, roles: reco ? topRoles : undefined }, topRoles);
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const now = Math.min(page, pages);
  const change = (next: Partial<typeof f>) => { setF((x) => ({ ...x, ...next })); setPage(1); };
  const flip = (key: Picks) => (v: string) => change({ [key]: f[key].includes(v) ? f[key].filter((x) => x !== v) : [...f[key], v] });
  const active = f.industry.length + f.place.length + f.remote.length + f.groups.length + f.type.length + [f.company, f.yearsMax !== undefined, f.days, reco].filter(Boolean).length;
  // 회사가 적지 않은 조건으로 거르면 그 공고는 빠진다. 왜 줄었는지 알려 준다
  const unsaid = [(f.segment !== "전체" || f.yearsMax !== undefined) && "경력", f.place.length > 0 && "지역", f.type.length > 0 && "고용 형태", f.remote.length > 0 && "근무 형태"].filter(Boolean);
  const places = React.useMemo(() => { const have = new Set(jobs.map((j) => j.place)); return PLACES.filter((p) => have.has(p)); }, [jobs]);
  const today = React.useMemo(() => newToday(jobs), [jobs]);
  const groups = React.useMemo(() => { const have = new Set(jobs.map((j) => jobGroupOf(j.title))); return JOB_GROUPS.filter((g) => have.has(g)); }, [jobs]);
  const picked = d.compareReal ?? [];
  const compare = (job: RealJob) => update((dd) => ({ compareReal: flipCompare(dd.compareReal ?? [], job, (x) => x.id === job.id) }));

  /** 공고 본문을 가져와 '공고 직접 분석'으로 넘긴다 */
  const analyze = async (job: RealJob) => {
    if (opening) return;
    setOpening(job.id);
    try {
      const posting = await importRealJob(job);
      sessionStorage.setItem(ANALYZE_KEY, JSON.stringify({
        text: posting.text, segment: job.entry ? "신입" : job.years ? "경력" : d.profile.segment || "경력",
        source: { source: posting.source, url: job.url, company: posting.company },
      }));
      router.push(newAnalysis());
    } catch (error) {
      toast.error((error as Error).message, { action: { label: "원문 보기", onClick: () => window.open(job.url, "_blank", "noopener,noreferrer") } });
    } finally { setOpening(null); }
  };

  return (
    <div>
      <PageHeader title="공고 검색" desc="회사들이 채용 페이지에 직접 올린 한국 근무 공고예요. 공고 분석을 누르면 입사 후 미리보기와 나와의 적합도를 볼 수 있어요."
        eyebrow={<><Badge tone="success">무료 기능</Badge><Badge tone="success" size="sm">실제 공고</Badge></>} actions={tabs} />

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="기업명, 직무명, 키워드 (예: 쿠팡, 마케팅, PM)" className="pl-10" aria-label="실제 공고 검색" />{q && <button onClick={() => { setQ(""); setPage(1); }} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted" aria-label="지우기"><X className="size-4" /></button>}</div>
        <Segmented value={f.segment} onChange={(v) => change({ segment: v })} options={[{ value: "전체", label: "전체" }, { value: "경력", label: "경력" }, { value: "신입", label: "신입" }]} />
        <NativeSelect value={f.sort} onChange={(e) => change({ sort: e.target.value as RealFilters["sort"] })} className="md:w-[150px]" aria-label="정렬"><option>추천순</option><option>최신순</option></NativeSelect>
        <Link href="/jobs/analyze" className={buttonVariants({ variant: "secondary" })}>공고 직접 분석</Link>
      </div>

      {data && (
        <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-fg-2" title={`${fmtDateTime(data.at)}에 회사 채용 페이지에서 읽은 목록이에요.`}>
          <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-success" aria-hidden />1시간마다 새로 읽어요</span>
          <span className="text-muted">마지막으로 읽은 때 · {readAgo(data.at)}</span>
          <button type="button" aria-pressed={f.days === 1} onClick={() => change({ days: f.days === 1 ? undefined : 1 })} className="font-medium text-primary hover:underline">{f.days === 1 ? "전체 공고 보기" : `하루 안에 올라온 공고 ${today}건 보기`}</button>
        </div>
      )}

      <Filters active={active} onReset={() => { setF({ ...START, sort: f.sort, segment: f.segment }); setReco(false); setPage(1); }} note="연봉, 학력, 마감일은 회사가 거의 적지 않아서 필터에 없어요. 원문 보기에서 확인해 주세요.">
        <FilterChips label="직무" options={plain(groups)} picked={f.groups} onFlip={flip("groups")} first={<RecoChip on={reco} roles={top.map((r) => r.title)} onClick={() => { setReco(!reco); setPage(1); }} />} />
        <FilterChips label="산업" options={plain(count("industry").map(([v]) => v))} picked={f.industry} onFlip={flip("industry")} />
        <FilterChips label="지역" options={plain(places)} picked={f.place} onFlip={flip("place")} />
        <div className="grid gap-3 lg:grid-cols-[auto_1fr] lg:gap-x-8">
          <FilterChips label="고용 형태" options={plain(["정규직", "계약직", "인턴", "파트타임"])} picked={f.type} onFlip={flip("type")} />
          <FilterChips label="근무 형태" options={plain(["출근", "하이브리드", "원격"])} picked={f.remote} onFlip={flip("remote")} />
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-x-8">
          <FilterSelect label="기업" value={f.company} onChange={(v) => change({ company: v || undefined })} options={count("company").map(([v, n]) => ({ value: v, label: `${v} (${n})` }))} />
          <FilterSelect label="요구 경력" value={f.yearsMax} onChange={(v) => change({ yearsMax: v ? Number(v) : undefined })} options={[0, 2, 3, 5, 7, 10].map((n) => ({ value: n, label: n ? `${n}년 이하` : "신입·인턴" }))} />
          <FilterSelect label="올라온 때" value={f.days} onChange={(v) => change({ days: v ? Number(v) : undefined })} options={[{ value: 1, label: "하루 안" }, { value: 3, label: "3일 안" }, { value: 7, label: "일주일 안" }, { value: 30, label: "한 달 안" }]} />
        </div>
      </Filters>

      <div className="mt-5 mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] text-muted">
        <span>{isLoading ? "공고를 불러오고 있어요" : <>검색 결과 <b className="num text-fg">{list.length}</b>건</>}{!isLoading && unsaid.length > 0 && ` · ${unsaid.join("·")}이 적혀 있지 않은 공고는 빠졌어요`}</span>
        <span className="flex flex-wrap items-center gap-x-3">{watch.signedIn && <span className="inline-flex items-center gap-1"><BellRing className="size-3.5" aria-hidden />변경 알림 켠 공고 {watch.count}건</span>}{data && <span>기업 {data.companies}곳의 공고 {jobs.length.toLocaleString()}건</span>}</span>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="공고를 읽고 있어요">{Array.from({ length: 6 }).map((_, i) => <Card key={i} className="space-y-3 p-5"><Skeleton className="h-9 w-9" /><Skeleton className="w-2/3" /><Skeleton className="w-1/2" /><Skeleton className="h-12" /></Card>)}</div>
      ) : isError || !jobs.length ? (
        <Card><Empty title="실제 공고를 불러오지 못했어요." desc="잠시 후 다시 시도해 주세요. 예시 공고는 그대로 볼 수 있어요." action={<Button size="sm" onClick={() => void refetch()}>다시 시도</Button>} /></Card>
      ) : reco && !top.length ? (
        <Card><Empty icon={<Sig size={64} mood="thinking" />} title="아직 추천할 직무가 없어요." desc="내 경험에 경력기술서를 올리면, 프로젝트와 어울리는 직무의 공고만 골라 드려요." action={<div className="flex flex-wrap justify-center gap-2"><Button size="sm" onClick={() => setReco(false)}>모든 공고 보기</Button><Link href="/career/experience" className={buttonVariants({ size: "sm", variant: "secondary" })}>자료 넣으러 가기</Link></div>} /></Card>
      ) : list.length === 0 ? (
        <Card><Empty icon={<Sig size={64} mood="thinking" />} title="조건에 맞는 공고가 없어요." desc="필터를 줄여 보거나, 다른 사이트에서 본 공고라면 URL·본문을 넣어 직접 분석해 보세요." action={<Link href="/jobs/analyze" className={buttonVariants({ size: "sm" })}>공고 직접 분석</Link>} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.slice((now - 1) * PER, now * PER).map((job) => { const fav = save.isSaved(job), mon = watch.on(job), cmp = picked.some((x) => x.id === job.id); return (
            <Card key={job.id} className={cn("group flex flex-col p-5 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]", cmp && "border-primary ring-2 ring-[var(--ring)]")}>
              <div className="flex items-start gap-3">
                <CompanyMark name={job.company} color={job.color} size={40} />
                <div className="min-w-0 flex-1"><div className="text-[13px] text-muted">{job.company} · {job.industry}</div><button type="button" onClick={() => void analyze(job)} className="mt-0.5 block text-left text-[16px] leading-snug font-semibold [overflow-wrap:anywhere] group-hover:text-primary">{job.title}</button></div>
                <button type="button" onClick={() => void save.toggle(job)} disabled={save.busy === job.id} className="rounded-[8px] p-1 text-muted hover:bg-surface-2" aria-pressed={fav} aria-label={fav ? "저장 해제" : "저장하기"} title={fav ? "저장됨 · 직무 탐색 › 관심 공고에서 볼 수 있어요" : "저장하기"}>{save.busy === job.id ? <Loader2 className="size-[18px] animate-spin" /> : fav ? <BookmarkCheck className="size-[18px] text-primary" /> : <Bookmark className="size-[18px]" />}</button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[12px]">
                {(job.entry || job.years) && <Badge size="sm" tone="outline">{job.type === "인턴" ? "인턴" : job.entry ? "신입" : `경력 ${job.years}년+`}</Badge>}
                {job.place !== NO_PLACE && <Badge size="sm" tone="outline"><MapPin />{job.place}</Badge>}
                {job.remote && <Badge size="sm" tone="outline">{job.remote}</Badge>}
                {job.type && job.type !== "인턴" && <Badge size="sm" tone="outline">{job.type}</Badge>}
                <Badge size="sm" tone="neutral" title="공고가 올라온 때"><Clock />{fromNow(job.on)}</Badge>
              </div>
              {job.summary && <p className="mt-3 line-clamp-2 text-[13px] text-fg-2">{job.summary}</p>}
              {job.role && <div className="mt-3 rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-fg-2">{topRoles.includes(job.role) && <><b className="text-primary">내 추천 직무</b> · </>}{ROLES[job.role].name}</div>}
              <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
                <Button size="xs" className="flex-1" disabled={!!opening} onClick={() => void analyze(job)}>{opening === job.id ? "공고 가져오는 중…" : "공고 분석"}</Button>
                <a href={job.url} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "xs", variant: "secondary" }), "flex-1")}><ExternalLink />원문 보기</a>
                <Button size="xs" variant={cmp ? "soft" : "secondary"} onClick={() => compare(job)} aria-pressed={cmp} aria-label={cmp ? "비교함에서 빼기" : "비교함에 담기"} title={cmp ? "비교함에 담김 · 누르면 빠져요" : "비교함에 담기 · 2개부터 비교할 수 있어요"}>{cmp ? <Check /> : <GitCompareArrows />}</Button>
                <Button size="xs" variant={mon ? "soft" : "secondary"} disabled={watch.busy === job.id} onClick={() => void watch.toggle(job)} aria-pressed={mon} aria-label={mon ? "변경 알림 끄기" : "변경 알림 켜기"} title={mon ? "변경 알림 켜짐 · 누르면 꺼요" : "변경 알림 켜기 · 공고가 바뀌거나 마감되면 알려드려요"}>{watch.busy === job.id ? <Loader2 className="animate-spin" /> : mon ? <BellRing /> : <Bell />}</Button>
              </div>
              <div className="mt-2 text-[11px] text-muted">출처 · {job.company} 채용 페이지 ({job.source})</div>
            </Card>
          ); })}
        </div>
      )}

      {pages > 1 && !isLoading && (
        <div className="mt-6 flex items-center justify-center gap-1">
          <Button size="xs" variant="ghost" disabled={now === 1} onClick={() => setPage(now - 1)}>이전</Button>
          {pageNumbers(now, pages).map((n, i) => n ? <button key={n} onClick={() => setPage(n)} aria-current={now === n ? "page" : undefined} className={cn("num size-8 rounded-[8px] text-[13px]", now === n ? "bg-fg text-bg" : "text-fg-2 hover:bg-surface-2")}>{n}</button> : <span key={`gap-${i}`} className="px-1 text-[13px] text-muted">…</span>)}
          <Button size="xs" variant="ghost" disabled={now === pages} onClick={() => setPage(now + 1)}>다음</Button>
        </div>
      )}

      <CompareTray items={picked.map((job) => ({ id: job.id, company: job.company, title: jobTitleOf(job) }))} onRemove={(id) => update((dd) => ({ compareReal: (dd.compareReal ?? []).filter((x) => x.id !== id) }))} onClear={() => update(() => ({ compareReal: [] }))} onOpen={() => setComparing(true)} />
      <RealCompare jobs={picked} open={comparing} onOpenChange={setComparing} onClear={() => update(() => ({ compareReal: [] }))} />
    </div>
  );
}
