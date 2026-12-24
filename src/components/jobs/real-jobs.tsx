"use client";
/** 공고 검색 › 실제 공고: 회사들이 공개한 한국 근무 공고. 예시 공고 화면과 같은 틀을 쓴다. */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Check, Clock, ExternalLink, MapPin, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { ANALYZE_KEY } from "@/components/dashboard/analyze-input";
import { Sig } from "@/components/brand/sig";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge, Card, Chip, CompanyMark, Empty, Input, NativeSelect, PageHeader, Segmented, Skeleton } from "@/components/ui/primitives";
import { topRecommended } from "@/features/job-recommend";
import type { ImportedJob } from "@/features/job-import/parse";
import type { RealJob, RealJobs } from "@/features/real-jobs/boards";
import { pageNumbers, searchRealJobs, type RealFilters } from "@/features/real-jobs/search";
import { cn, fmtDateTime, fromNow } from "@/lib/utils";
import { COMPANIES } from "@/mocks/companies";
import { ROLES } from "@/mocks/roles";
import { useUserData } from "@/stores/data";

const PER = 9;
const START: RealFilters = { segment: "전체", sort: "추천순", industry: [], place: [], remote: [] };

async function load(): Promise<RealJobs> {
  const response = await fetch("/api/real-jobs");
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

/** 같은 화면이 열려 있어도 새 분석이 시작되게 때를 붙인다 */
const newAnalysis = () => `/jobs/analyze?t=${Date.now()}`;

/** Lever·Ashby는 회사 이름 대신 영어 주소를 준다. 읽기 좋은 이름으로 바꿔 분석에 넘긴다 */
function withName(posting: ImportedJob, job: RealJob) {
  if (posting.source === "Greenhouse") return posting;
  const company = COMPANIES.find((c) => c.name === job.company)?.nameEn ?? job.company;
  return { ...posting, company, text: posting.text.replace(/^\[[^\]]*\]/, `[${company}]`) };
}

export function RealJobsScreen({ tabs }: { tabs: React.ReactNode }) {
  const { d } = useUserData();
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["real-jobs"], queryFn: load, staleTime: 10 * 60_000, retry: 1 });
  const top = React.useMemo(() => topRecommended(d.projects, 3, d.profile.desiredRoles[0]), [d.projects, d.profile.desiredRoles]);
  const [q, setQ] = React.useState("");
  const [f, setF] = React.useState<RealFilters>(START);
  const [reco, setReco] = React.useState(false);
  const [showFilters, setShowFilters] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [opening, setOpening] = React.useState<string | null>(null);

  const jobs = React.useMemo(() => data?.jobs ?? [], [data]);
  const count = (key: "company" | "industry" | "place") => [...jobs.reduce((m, j) => m.set(j[key], (m.get(j[key]) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const topRoles = top.map((r) => r.role);
  const list = searchRealJobs(jobs, { ...f, q, roles: reco ? topRoles : undefined }, topRoles);
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const now = Math.min(page, pages);
  const change = (next: Partial<RealFilters>) => { setF((x) => ({ ...x, ...next })); setPage(1); };
  const flip = (key: "industry" | "place" | "remote", v: string) => change({ [key]: f[key].includes(v) ? f[key].filter((x) => x !== v) : [...f[key], v] });
  const active = f.industry.length + f.place.length + f.remote.length + (f.company ? 1 : 0) + (f.yearsMax !== undefined ? 1 : 0);
  const byYears = f.segment !== "전체" || f.yearsMax !== undefined;

  /** 공고 본문을 가져와 '공고 직접 분석'으로 넘긴다 */
  const analyze = async (job: RealJob) => {
    if (opening) return;
    setOpening(job.id);
    const original = { label: "원문 보기", onClick: () => window.open(job.url, "_blank", "noopener,noreferrer") };
    try {
      const response = await fetch(`/api/job-import?url=${encodeURIComponent(job.importUrl)}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { toast.error(body.detail ?? "공고를 불러오지 못했어요.", { action: original }); return; }
      const posting = withName(body as ImportedJob, job);
      sessionStorage.setItem(ANALYZE_KEY, JSON.stringify({
        text: posting.text, segment: job.entry ? "신입" : job.years ? "경력" : d.profile.segment || "경력",
        source: { source: posting.source, url: job.url, company: posting.company },
      }));
      router.push(newAnalysis());
    } catch {
      toast.error("공고를 불러오지 못했어요. 잠시 후 다시 눌러 주세요.", { action: original });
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
        <Button variant="secondary" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal />필터{active ? ` ${active}` : ""}</Button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Chip active={reco} onClick={() => { setReco(!reco); setPage(1); }}>{reco ? <Check /> : <Sparkles />}내 추천 직무만</Chip>
        <span className="text-[12px] text-muted">
          {top.length ? <>MY 커리어 추천: {top.map((r) => r.title).join(" · ")}</> : "내 경험을 올리면 추천 직무가 생겨요"} · <Link href="/career/experience?tab=recommend" className="underline-offset-2 hover:text-fg hover:underline">추천 직무 보기</Link>
        </span>
      </div>

      {showFilters && (
        <Card className="mt-3 space-y-4 p-4 animate-fade-in">
          <div className="flex flex-wrap items-center gap-2"><span className="w-16 text-[12px] font-medium text-muted">산업</span>{count("industry").map(([v]) => <Chip key={v} active={f.industry.includes(v)} onClick={() => flip("industry", v)}>{v}</Chip>)}</div>
          <div className="flex flex-wrap items-center gap-2"><span className="w-16 text-[12px] font-medium text-muted">근무 형태</span>{["출근", "하이브리드", "원격"].map((v) => <Chip key={v} active={f.remote.includes(v)} onClick={() => flip("remote", v)}>{v}</Chip>)}
            <span className="ml-4 w-10 text-[12px] font-medium text-muted">지역</span>{count("place").filter(([v]) => v !== "한국").map(([v]) => <Chip key={v} active={f.place.includes(v)} onClick={() => flip("place", v)}>{v}</Chip>)}</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-[12px] text-muted">기업<NativeSelect value={f.company ?? ""} onChange={(e) => change({ company: e.target.value || undefined })} className="mt-1 h-9"><option value="">전체</option>{count("company").map(([v, n]) => <option key={v} value={v}>{v} ({n})</option>)}</NativeSelect></label>
            <label className="text-[12px] text-muted">요구 경력 (내 경력 이하)<NativeSelect value={f.yearsMax ?? ""} onChange={(e) => change({ yearsMax: e.target.value ? Number(e.target.value) : undefined })} className="mt-1 h-9"><option value="">전체</option>{[0, 2, 3, 5, 7, 10].map((n) => <option key={n} value={n}>{n ? `${n}년 이하 요구` : "신입·인턴"}</option>)}</NativeSelect></label>
          </div>
          <p className="text-[12px] text-muted">연봉과 마감일은 회사가 거의 적지 않아서 필터에 없어요. 원문 보기에서 확인해 주세요.</p>
          {active > 0 && <button onClick={() => { setF({ ...START, sort: f.sort, segment: f.segment }); setPage(1); }} className="text-[12px] text-primary">필터 초기화</button>}
        </Card>
      )}

      <div className="mt-5 mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] text-muted">
        <span>검색 결과 <b className="num text-fg">{list.length}</b>건{byYears && " · 경력이 적혀 있지 않은 공고는 빠졌어요"}</span>
        {data && <span>기업 {data.companies}곳 · {fmtDateTime(data.at)}에 읽었어요</span>}
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="공고를 읽고 있어요">{Array.from({ length: 6 }).map((_, i) => <Card key={i} className="space-y-3 p-5"><Skeleton className="h-9 w-9" /><Skeleton className="w-2/3" /><Skeleton className="w-1/2" /><Skeleton className="h-12" /></Card>)}</div>
      ) : isError || !jobs.length ? (
        <Card><Empty title="실제 공고를 불러오지 못했어요." desc="잠시 후 다시 시도해 주세요. 예시 공고는 그대로 볼 수 있어요." action={<Button size="sm" onClick={() => void refetch()}>다시 시도</Button>} /></Card>
      ) : list.length === 0 ? (
        <Card><Empty icon={<Sig size={64} mood="thinking" />} title="조건에 맞는 공고가 없어요." desc="필터를 줄여 보거나, 다른 사이트에서 본 공고라면 URL·본문을 넣어 직접 분석해 보세요." action={<Link href="/jobs/analyze" className={buttonVariants({ size: "sm" })}>공고 직접 분석</Link>} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.slice((now - 1) * PER, now * PER).map((job) => (
            <Card key={job.id} className="group flex flex-col p-5 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]">
              <div className="flex items-start gap-3">
                <CompanyMark name={job.company} color={job.color} size={40} />
                <div className="min-w-0 flex-1"><div className="text-[13px] text-muted">{job.company} · {job.industry}</div><button type="button" onClick={() => void analyze(job)} className="mt-0.5 block text-left text-[16px] leading-snug font-semibold [overflow-wrap:anywhere] group-hover:text-primary">{job.title}</button></div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[12px]">
                {(job.entry || job.years) && <Badge size="sm" tone="outline">{job.type === "인턴" ? "인턴" : job.entry ? "신입" : `경력 ${job.years}년+`}</Badge>}
                <Badge size="sm" tone="outline"><MapPin />{job.place}</Badge>
                {job.remote && <Badge size="sm" tone="outline">{job.remote}</Badge>}
                {job.type && job.type !== "인턴" && <Badge size="sm" tone="outline">{job.type}</Badge>}
                <Badge size="sm" tone="neutral" title="공고가 올라온 때"><Clock />{fromNow(job.on)}</Badge>
              </div>
              {job.summary && <p className="mt-3 line-clamp-2 text-[13px] text-fg-2">{job.summary}</p>}
              {job.role && <div className="mt-3 rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-fg-2">{topRoles.includes(job.role) && <><b className="text-primary">내 추천 직무</b> · </>}{ROLES[job.role].name}</div>}
              <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
                <Button size="xs" className="flex-1" disabled={!!opening} onClick={() => void analyze(job)}>{opening === job.id ? "공고 가져오는 중…" : "공고 분석"}</Button>
                <a href={job.url} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "xs", variant: "secondary" }), "flex-1")}><ExternalLink />원문 보기</a>
              </div>
              <div className="mt-2 text-[11px] text-muted">출처 · {job.company} 채용 페이지 ({job.source})</div>
            </Card>
          ))}
        </div>
      )}

      {pages > 1 && !isLoading && (
        <div className="mt-6 flex items-center justify-center gap-1">
          <Button size="xs" variant="ghost" disabled={now === 1} onClick={() => setPage(now - 1)}>이전</Button>
          {pageNumbers(now, pages).map((n, i) => n ? <button key={n} onClick={() => setPage(n)} aria-current={now === n ? "page" : undefined} className={cn("num size-8 rounded-[8px] text-[13px]", now === n ? "bg-fg text-bg" : "text-fg-2 hover:bg-surface-2")}>{n}</button> : <span key={`gap-${i}`} className="px-1 text-[13px] text-muted">…</span>)}
          <Button size="xs" variant="ghost" disabled={now === pages} onClick={() => setPage(now + 1)}>다음</Button>
        </div>
      )}
    </div>
  );
}
