"use client";
/**
 * 공고 하나로 이어지는 흐름의 화면 조각들.
 * - JobNextStep: 공고 분석 결과 아래 "이 직무에 관심이 생겼나요?" (STEP 1 → 2)
 * - JourneyBar: 기업 분석·지원서·면접 화면 위에서 '어떤 공고로 준비 중인지'와 단계 이동
 * - CompanyUsesTable / CompanyNextStep: 기업 분석 → 지원 활용, "지원을 준비해 볼까요?" (STEP 2 → 3·4)
 * - ApplicationKit: 지원서 작성 첫 화면의 "○○ 지원서" 묶음 (STEP 3 → 4)
 * - ApplyChip: 단계 줄 오른쪽 끝의 지원 관리 상태 (STEP 5 — 준비 단계와 따로, 상태만 보여 준다)
 */
import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowRight, Bookmark, BookmarkCheck, Building2, Check, ClipboardList, Compass, FileText, KanbanSquare, Mic, PenLine, Plus, Target, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useData, useUserData } from "@/stores/data";
import { newApplication, prepFor, seenKey, type PrepKey } from "@/features/apply-prep";
import { STAGE_DOT } from "@/components/applications/stage-dot";
import { Badge, Card, CompanyMark } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useRecordSave } from "@/components/jobs/job-records";
import { companyUses, journeyFor, withJob, type Journey } from "@/features/job-journey";
import { recordId } from "@/features/job-history";
import { COMPANIES } from "@/mocks/companies";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { cn, dday } from "@/lib/utils";

/** 주소의 ?job= 로 흐름 맥락을 읽는다 */
export function useJourney(): Journey | undefined {
  const sp = useSearchParams();
  const { d } = useUserData();
  const jobId = sp.get("job");
  return React.useMemo(() => journeyFor(d, jobId), [d, jobId]);
}

/** 준비 흐름에서 이 공고로 이 단계를 열어 봤다는 기록 (처음 한 번만 남긴다) */
export function useMarkSeen(stage: PrepKey, jobId: string | undefined) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const has = !!jobId && !!(d.prepSeen ?? {})[seenKey(stage, jobId)];
  React.useEffect(() => {
    if (!jobId || has) return;
    update((dd) => ({ prepSeen: { ...(dd.prepSeen ?? {}), [seenKey(stage, jobId)]: new Date().toISOString() } }));
  }, [stage, jobId, has, update]);
}

/** STEP 5: 단계 줄 끝의 지원 관리 상태. 지원 건이 있으면 단계·마감, 없으면 추가 버튼 */
export function ApplyChip({ jobId, className }: { jobId: string; className?: string }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const router = useRouter();
  const prep = React.useMemo(() => prepFor(d, jobId), [d, jobId]);
  if (!prep) return null;
  const app = prep.app;
  if (app) {
    return (
      <Link href={`/applications/${app.id}`} title="지원 관리에서 이 지원 건 열기" className={cn("group inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-[12.5px] transition hover:border-primary/50 hover:bg-primary-surface/40", className)}>
        <KanbanSquare className="size-3.5 text-muted group-hover:text-primary" />
        <span className="text-muted">지원 관리</span>
        <span className="inline-flex items-center gap-1.5 font-semibold"><span className={cn("size-1.5 rounded-full", STAGE_DOT[app.stage])} aria-hidden />{app.stage}</span>
        <span className="num text-muted">{dday(app.deadline)}</span>
        {prep.suggestion && <span className="size-1.5 rounded-full bg-primary" aria-label="확인할 것이 있어요" />}
      </Link>
    );
  }
  const add = () => {
    const a = newApplication(d, jobId, "준비 흐름에서 추가");
    if (!a) return;
    update((dd) => ({ applications: [a, ...dd.applications] }));
    toast.success(`지원 관리에 '${a.stage}'로 추가했어요.`, { description: "준비한 내용이 작업 공간에 같이 보여요.", action: { label: "작업 공간 열기", onClick: () => router.push(`/applications/${a.id}`) } });
  };
  return (
    <button type="button" onClick={add} className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-1 text-[12.5px] font-medium text-fg-2 transition hover:border-primary hover:text-primary", className)}>
      <Plus className="size-3.5" />지원 관리에 추가
    </button>
  );
}

function NextBox({ title, desc, children, className }: { title: React.ReactNode; desc: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-4 rounded-[16px] border border-primary/30 bg-primary-surface/50 p-5 sm:flex-row sm:items-center", className)}>
      <div className="min-w-0 flex-1">
        <div className="text-[16px] font-semibold tracking-[-0.01em]">{title}</div>
        <p className="mt-1 text-[13px] leading-relaxed text-fg-2">{desc}</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** STEP 1 → 2: 공고 분석 결과 아래 다음 행동 */
export function JobNextStep({ jobId, companyName, text, recId, className }: { jobId?: string; companyName: string; text?: string; recId?: string; className?: string }) {
  const { d } = useUserData();
  const { isSaved, toggle } = useRecordSave();
  useMarkSeen("job", jobId && JOBS.some((x) => x.id === jobId) ? jobId : undefined);
  const company = jobId ? COMPANIES.find((c) => c.id === JOBS.find((j) => j.id === jobId)?.companyId) : COMPANIES.find((c) => c.name === companyName);
  const id = recId || recordId({ jobId, text });
  const rec = { kind: (jobId ? "catalog" : "custom") as "catalog" | "custom", jobId, id, saved: (d.jobHistory ?? []).find((r) => r.id === id)?.saved ?? false };
  const saved = isSaved(rec);
  const name = company?.name ?? companyName;
  return (
    <NextBox
      className={className}
      title="이 직무에 관심이 생겼나요?"
      desc={company ? <>{name}가 어떤 사업을 하고, 왜 이 직무를 채용하는지 알아보세요. 다시 검색할 필요 없이 이 공고를 기준으로 분석해 드려요.</> : <>‘{name}’의 기업 정보는 아직 없어요. 기업 탐색에서 찾아보거나, 공고를 저장해 두고 나중에 다시 볼 수 있어요.</>}
    >
      {company ? (
        <Link href={withJob(`/companies/${company.id}`, jobId)}><Button size="sm"><Building2 />{name} 분석하기<ArrowRight /></Button></Link>
      ) : (
        <Link href="/companies"><Button size="sm" variant="secondary"><Building2 />기업 탐색에서 찾기</Button></Link>
      )}
      <Button size="sm" variant={saved ? "soft" : "secondary"} onClick={() => toggle(rec)} aria-pressed={saved}>{saved ? <BookmarkCheck /> : <Bookmark />}{saved ? "관심 공고에 저장됨" : "관심 공고에 저장"}</Button>
    </NextBox>
  );
}

const STAGES = [
  { key: "job", icon: Compass, t: "공고 분석" },
  { key: "company", icon: Building2, t: "기업 분석" },
  { key: "docs", icon: PenLine, t: "지원서 작성" },
  { key: "interview", icon: Mic, t: "AI 면접" },
] as const;
type Stage = (typeof STAGES)[number]["key"];

export function stageHref(j: Journey, k: Stage) {
  const q = `job=${j.job.id}`;
  return k === "job" ? `/jobs/${j.job.id}/preview` : k === "company" ? `/companies/${j.company.id}?${q}` : k === "docs" ? `/studio?${q}` : `/interview/practice?company=${j.company.id}&${q}`;
}

/** 지금 어떤 공고로 준비 중인지 + 단계 이동 */
export function JourneyBar({ j, current }: { j: Journey; current: Stage }) {
  const path = usePathname();
  const sp = useSearchParams();
  const clear = (() => { const q = new URLSearchParams(sp.toString()); q.delete("job"); const s = q.toString(); return s ? `${path}?${s}` : path; })();
  const { d } = useUserData();
  useMarkSeen(current, j.job.id);
  const prep = React.useMemo(() => prepFor(d, j.job.id), [d, j.job.id]);
  const isDone = (k: Stage) => prep?.steps.find((x) => x.key === k)?.state === "done";
  return (
    <div className="mb-6 flex flex-col gap-3 rounded-[14px] border border-border bg-surface px-4 py-3 md:flex-row md:items-center">
      <div className="flex min-w-0 items-center gap-2.5">
        <CompanyMark name={j.company.name} color={j.company.color} size={30} className="rounded-[8px]" />
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-semibold">{j.company.name} · {j.version.title}</div>
          <div className="text-[11.5px] text-muted">이 공고로 준비 중 · 마감 {dday(j.version.deadline)}</div>
        </div>
        <Link href={clear} className="ml-1 rounded-[6px] p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="공고 기준 해제" title="공고 기준 해제"><X className="size-3.5" /></Link>
      </div>
      <ol className="no-scrollbar flex items-center gap-1 overflow-x-auto md:ml-auto" aria-label="준비 단계">
        {STAGES.map((s, i) => {
          const on = s.key === current;
          return (
            <li key={s.key} className="flex shrink-0 items-center gap-1">
              <Link href={stageHref(j, s.key)} aria-current={on ? "step" : undefined} className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] transition", on ? "bg-fg font-semibold text-bg" : isDone(s.key) ? "text-fg hover:bg-surface-2" : "text-muted hover:bg-surface-2 hover:text-fg")}>
                {isDone(s.key) && !on ? <Check className="size-3.5 text-success" /> : <s.icon className="size-3.5" />}{s.t}
              </Link>
              {i < STAGES.length - 1 && <span className="text-muted" aria-hidden>›</span>}
            </li>
          );
        })}
      </ol>
      <span className="hidden h-5 w-px bg-border md:block" aria-hidden />
      <ApplyChip jobId={j.job.id} className="self-start md:self-auto" />
    </div>
  );
}

/** 기업 이름 아래: 어떤 공고를 기준으로 보고 있는지 */
export function CompanyJobNote({ j }: { j: Journey }) {
  return <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-primary-surface px-2.5 py-1 text-[12.5px] font-medium text-primary"><Target className="size-3.5" />{j.version.title} 직무를 기준으로 분석하고 있어요.</div>;
}

/** 기업 분석 결과 → 지원에 활용하는 법 */
export function CompanyUsesTable({ j }: { j: Journey }) {
  const rows = companyUses(j);
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border px-5 py-4">
        <div className="text-[15px] font-semibold">분석 결과를 지원에 이렇게 써요</div>
        <p className="mt-0.5 text-[12.5px] text-muted">{j.company.name} · {j.version.title} 기준. 예시는 이 회사의 사업 전략·공시와 내 프로젝트에서 가져왔어요.</p>
      </div>
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.what}>
            <Link href={r.href} className="grid gap-1.5 px-5 py-3.5 transition hover:bg-surface-2/60 md:grid-cols-[150px_190px_1fr_16px] md:items-center md:gap-4">
              <span className="text-[13.5px] font-semibold">{r.what}</span>
              <span className="inline-flex items-center gap-1 text-[13px] font-medium text-primary"><ArrowRight className="size-3.5" />{r.use}</span>
              <span className="text-[13px] leading-relaxed text-fg-2">{r.example}</span>
              <ArrowRight className="hidden size-4 text-muted md:block" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** STEP 2 → 3·4: 기업 분석 아래 "지원을 준비해 볼까요?" — 이미 지원서를 썼다면 면접을 앞에 */
export function CompanyNextStep({ companyId, j }: { companyId: string; j?: Journey }) {
  const c = COMPANIES.find((x) => x.id === companyId);
  if (!c) return null;
  const jobId = j?.job.id;
  const docsHref = withJob(`/studio`, jobId) + (jobId ? "" : `?company=${c.id}`);
  const interviewHref = withJob(`/interview/practice?company=${c.id}`, jobId);
  const already = j?.hasDocs;
  return (
    <NextBox
      className="mt-8"
      title={`${c.name} 지원을 준비해 볼까요?`}
      desc={already ? <>이미 작성한 {j?.resume ? "경력기술서" : "자기소개서"}가 있어요. 바로 면접 준비로 넘어가거나, 기업 분석을 반영해 지원서를 다듬을 수 있어요.</> : <>분석한 기업 정보와 내 경험을 바탕으로 지원서를 작성하고 면접을 준비하세요.</>}
    >
      {already ? (
        <>
          <Link href={interviewHref}><Button size="sm"><Mic />AI 면접 준비하기<ArrowRight /></Button></Link>
          <Link href={docsHref}><Button size="sm" variant="secondary"><PenLine />지원서 다듬기</Button></Link>
        </>
      ) : (
        <>
          <Link href={docsHref}><Button size="sm"><PenLine />맞춤 지원서 작성하기<ArrowRight /></Button></Link>
          <Link href={interviewHref}><Button size="sm" variant="secondary"><Mic />AI 면접 준비하기<ArrowRight /></Button></Link>
        </>
      )}
    </NextBox>
  );
}

/** STEP 3: 지원서 작성 첫 화면의 공고별 지원서 묶음 */
export function ApplicationKit({ j }: { j: Journey }) {
  const q = `job=${j.job.id}`;
  const linked: [string, React.ReactNode][] = [
    ["지원 기업", j.company.name],
    ["지원 직무", `${j.version.title} · ${j.job.department}`],
    ["채용공고 원문", <Link key="v" href={`/jobs/${j.job.id}/preview`} className="text-primary hover:underline">v{j.version.version}{j.version.changeNote ? ` · ${j.version.changeNote}` : " · 최신"}</Link>],
    ["요구 역량", j.analysis.competencies.slice(0, 3).map((x) => x.label).join(" · ")],
    ["기업 분석 결과", <Link key="c" href={`/companies/${j.company.id}?${q}`} className="text-primary hover:underline">{j.company.hiringThemes.map((h) => h.change).join(" · ") || "사업 전략"}</Link>],
    ["MY 커리어", <Link key="p" href="/career/projects" className="text-primary hover:underline">이 공고에 맞는 프로젝트 {j.match.topProjects.length}개 (필수요건 {j.match.requiredMet}/{j.match.requiredTotal})</Link>],
  ];
  const docs = [
    { t: "경력기술서 작성", icon: FileText, href: `/studio/resume?${q}`, done: !!j.resume, note: j.resume ? "작성함" : "" },
    { t: "자기소개서 작성", icon: PenLine, href: `/studio/cover-letter?company=${j.company.id}&${q}`, done: !!j.coverLetter, note: j.coverLetter ? "작성함" : "" },
    { t: "강점과 약점 분석", icon: ClipboardList, href: `/my/strengths`, done: false, note: "" },
  ];
  return (
    <Card className="mb-8 overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-6 py-5">
        <CompanyMark name={j.company.name} color={j.company.color} size={44} className="rounded-[12px]" />
        <div className="min-w-0 flex-1">
          <div className="text-[19px] font-bold tracking-[-0.02em]">{j.company.name} {j.version.title} 지원서</div>
          <p className="mt-0.5 text-[13px] text-fg-2">공고·기업 분석·내 경력이 자동으로 연결돼 있어요. 필요한 문서를 골라 작성하세요.</p>
        </div>
        <Badge tone="outline">마감 {dday(j.version.deadline)}</Badge>
      </div>
      <div className="grid gap-6 p-6 lg:grid-cols-[1.1fr_1fr]">
        <ul className="space-y-1.5">
          {linked.map(([k, v]) => (
            <li key={k} className="flex items-start gap-2.5 rounded-[10px] border border-border px-3 py-2 text-[13px]">
              <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-success text-white"><Check className="size-3" /></span>
              <span className="w-[96px] shrink-0 text-muted">{k}</span>
              <span className="min-w-0 flex-1 font-medium">{v}</span>
            </li>
          ))}
        </ul>
        <div>
          <div className="mb-2 text-[12px] font-semibold text-muted">작성할 문서</div>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {docs.map((x) => (
              <Link key={x.t} href={x.href} className="flex items-center gap-2.5 rounded-[12px] border border-border bg-surface px-3.5 py-3 transition hover:border-primary/50 hover:bg-primary-surface/40">
                <x.icon className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 text-[13.5px] font-semibold">{x.t}</span>
                {x.done && <Badge size="sm" tone="success">{x.note}</Badge>}
              </Link>
            ))}
          </div>
          <div className="mt-3 mb-2 text-[12px] font-semibold text-muted">지원서에 먼저 넣을 프로젝트</div>
          <ol className="space-y-1.5">{j.match.topProjects.slice(0, 3).map((t) => <li key={t.project.id} className="flex gap-2.5 rounded-[10px] bg-surface-2 px-3 py-2"><span className="num text-[14px] font-bold text-primary">{t.rank}</span><div className="min-w-0"><div className="truncate text-[12.5px] font-semibold">{t.project.name}</div><div className="line-clamp-1 text-[11.5px] text-muted">{t.reason}</div></div></li>)}</ol>
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t border-border bg-surface-2/40 px-6 py-4 sm:flex-row sm:items-center">
        <p className="flex-1 text-[13px] text-fg-2">작성한 지원서가 그대로 면접 질문의 재료가 돼요.</p>
        <Link href={`/interview/practice?company=${j.company.id}&${q}`}><Button size="sm"><Mic />작성한 지원서로 면접 준비하기<ArrowRight /></Button></Link>
      </div>
    </Card>
  );
}

/** 지원서 작성 첫 화면에서 공고를 아직 안 골랐을 때: 저장·최근·지원 중인 공고에서 고르기 */
export function JobPicker() {
  const { d } = useUserData();
  const ids = [...new Set([
    ...d.applications.filter((a) => !["불합격", "지원 철회"].includes(a.stage)).map((a) => a.jobId),
    ...d.favoriteJobs,
    ...(d.jobHistory ?? []).filter((r) => r.kind === "catalog" && r.jobId).map((r) => r.jobId!),
  ])].slice(0, 6);
  const jobs = ids.map((id) => JOBS.find((j) => j.id === id)).filter(Boolean) as typeof JOBS;
  if (!jobs.length) return null;
  return (
    <Card className="mb-8 p-6">
      <div className="text-[16px] font-semibold">어느 공고로 지원서를 준비할까요?</div>
      <p className="mt-1 text-[13px] text-fg-2">공고를 고르면 기업 분석과 내 프로젝트가 자동으로 연결된 지원서 묶음이 열려요.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {jobs.map((job) => {
          const co = COMPANIES.find((c) => c.id === job.companyId)!;
          const v = currentVersion(job);
          return (
            <Link key={job.id} href={`/studio?job=${job.id}`} className="flex items-center gap-3 rounded-[12px] border border-border px-3.5 py-3 transition hover:border-primary/50 hover:bg-primary-surface/40">
              <CompanyMark name={co.name} color={co.color} size={32} className="rounded-[8px]" />
              <div className="min-w-0 flex-1"><div className="truncate text-[12px] text-muted">{co.name}</div><div className="truncate text-[13.5px] font-semibold">{v.title}</div></div>
              <ArrowRight className="size-4 text-muted" />
            </Link>
          );
        })}
      </div>
    </Card>
  );
}

/** 기업 화면 맨 아래 (주소를 읽으므로 스스로 Suspense) */
export function CompanyNextStepFor({ companyId }: { companyId: string }) {
  return <React.Suspense fallback={null}><CompanyNextStepInner companyId={companyId} /></React.Suspense>;
}
function CompanyNextStepInner({ companyId }: { companyId: string }) {
  const j = useJourney();
  return <CompanyNextStep companyId={companyId} j={j && j.company.id === companyId ? j : undefined} />;
}

/** 기업 개요 위: 공고 기준이 있으면 '지원에 쓰는 법' 표, 없으면 이 기업 공고 중 하나를 고르게 */
export function CompanyUsesFor({ companyId }: { companyId: string }) {
  return <React.Suspense fallback={null}><CompanyUsesInner companyId={companyId} /></React.Suspense>;
}
function CompanyUsesInner({ companyId }: { companyId: string }) {
  const j = useJourney();
  if (j && j.company.id === companyId) return <div className="mb-8"><CompanyUsesTable j={j} /></div>;
  const jobs = JOBS.filter((x) => x.companyId === companyId);
  if (!jobs.length) return null;
  return (
    <div className="mb-8 flex flex-col gap-3 rounded-[14px] border border-dashed border-border px-5 py-4 md:flex-row md:items-center">
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold">어떤 공고로 보고 있나요?</div>
        <p className="mt-0.5 text-[12.5px] text-fg-2">공고를 고르면 이 기업의 분석 결과를 지원동기·포부·면접 답변에 어떻게 쓸지 공고 기준으로 알려 드려요.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {jobs.slice(0, 3).map((x) => <Link key={x.id} href={`/companies/${companyId}?job=${x.id}`}><Button size="sm" variant="secondary"><Target />{currentVersion(x).title}</Button></Link>)}
      </div>
    </div>
  );
}
