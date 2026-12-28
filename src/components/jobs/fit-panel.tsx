"use client";
/**
 * 나와의 적합도
 * ① 종합 적합도(+ 역량별 비교) ② 요건별 충족 여부 ③ 해당 공고에서 나의 강점
 * ④ 부족하거나 확인이 필요한 역량 ⑤ 맞춤형 지원 전략 ⑥ 지원서에 포함할 프로젝트 TOP 5
 */
import * as React from "react";
import Link from "next/link";
import { Building2, CircleCheck, FileSearch, FileText, LoaderCircle, Mic, PenLine, RotateCw, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import type { MatchResult, RoleKey } from "@/types";
import { Badge, Card, Skeleton } from "@/components/ui/primitives";
import { withJob } from "@/features/job-journey";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useUserData } from "@/stores/data";
import { compareRows, fitSummary, type CompareRow } from "@/features/fit";
import { knownYears } from "@/features/career-years";
import { ROLE_STRATEGY } from "@/mocks/role-insight";
import { aiSec, JumpBar, Sec, type SecDef } from "@/components/jobs/sections";
import { AiStatus } from "@/components/ai/ai-status";
import { careerDocs } from "@/features/rag/docs";
import type { AiPosting, StrategyAi } from "@/features/site-ai/client";
import { useSiteAi } from "@/features/site-ai/use-site-ai";
import { CompetencyRadar } from "@/components/jobs/analysis";
import type { RagMatchState } from "@/features/rag/use-rag-match";

export const FIT_SECTIONS: SecDef[] = [
  { id: "fit-overall", label: "종합 적합도", kind: "ai", desc: "내 경험으로 이 공고의 요건을 얼마나 채우는지" },
  { id: "fit-status", label: "요건별 충족 여부", kind: "mine", desc: "필수·우대 요건마다 지금의 판단과 근거" },
  { id: "fit-strength", label: "해당 공고에서 나의 강점", kind: "ai", desc: "이 공고에서 앞세울 수 있는 내 경험" },
  { id: "fit-gap", label: "부족하거나 확인이 필요한 역량", kind: "ai", desc: "보완하거나 실무 수준을 확인해야 할 것" },
  { id: "fit-strategy", label: "맞춤형 지원 전략", kind: "ai", desc: "경력기술서·포트폴리오·면접에서 이렇게 보여 주세요" },
  { id: "fit-projects", label: "지원서에 포함할 프로젝트 TOP 5", kind: "mine", desc: "공고와 가장 잘 이어지는 내 프로젝트" },
];

const JUDGE: Record<CompareRow["status"], { t: string; tone: "success" | "info" | "warning" | "error" }> = {
  충족: { t: "충족", tone: "success" },
  "부분 충족": { t: "부분 충족", tone: "info" },
  "확인 필요": { t: "확인 필요", tone: "warning" },
  미충족: { t: "근거 없음", tone: "error" },
};
const FILTERS = [
  { v: "all", l: "전체" },
  { v: "ok", l: "충족" },
  { v: "fix", l: "보완 필요" },
  { v: "check", l: "확인 필요" },
] as const;
type Filter = (typeof FILTERS)[number]["v"];
const inFilter = (r: CompareRow, f: Filter) => f === "all" || (f === "ok" ? r.status === "충족" : f === "fix" ? r.status === "미충족" || r.status === "부분 충족" : r.status === "확인 필요");

/** 같은 프로젝트에서 나온 근거 문장은 제목 하나로 묶는다 (문장은 3개까지) */
const groupQuotes = (quotes: { title: string; text: string }[]) => {
  const map = new Map<string, string[]>();
  for (const q of quotes.slice(0, 3)) map.set(q.title, [...(map.get(q.title) ?? []), q.text]);
  return [...map.entries()];
};

/** 지금 보이는 판단이 어디서 온 것인지: 찾는 중 → 근거를 찾아 판단함 / 1차 결과만 */
function JudgeStatus({ m, state, onRetry }: { m: MatchResult; state: RagMatchState; onRetry: () => void }) {
  const box = "mb-6 flex items-start gap-2 rounded-[12px] px-4 py-3 text-[13px] leading-relaxed [&>svg]:mt-[3px] [&>span]:min-w-0 [&>span]:flex-1";
  if (state.status === "loading") return (
    <div role="status" className={cn(box, "bg-primary-surface text-fg")}>
      <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
      <span><b className="font-semibold">내 경험에서 요건별 근거를 찾고 있어요.</b> {state.waking ? "서버를 깨우는 중이라 1분쯤 걸려요." : "10초쯤 걸려요."} 지금 보이는 건 낱말로 맞춘 1차 결과예요.</span>
    </div>
  );
  if (state.status === "error" || (state.status === "done" && !state.result.ai)) return (
    <div role="status" className={cn(box, "bg-warning-surface/60")}>
      <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden />
      <span>{state.status === "error" ? state.message : "지금은 AI가 판단하지 못해 찾은 문단만 보여 드려요."} 충족 여부는 직접 확인해 주세요.</span>
      <button type="button" onClick={onRetry} className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline"><RotateCw className="size-3.5" aria-hidden />다시 찾기</button>
    </div>
  );
  if (state.status !== "done" || !m.judgedBy) return null;
  return (
    <div role="status" className={cn(box, "bg-surface-2")}>
      <FileSearch className="size-4 shrink-0 text-primary" aria-hidden />
      <span>내 경험 문단 {state.result.searched}개에서 근거를 찾아 판단했어요. 근거 문장이 없으면 충족으로 세지 않아요. 보낸 글은 서버에 저장하지 않아요.</span>
    </div>
  );
}

export function FitPanel({ posting, m, rag, onRetry, jobId, companyId, companyName, title, roleKey, responsibilities, careerMin = 0 }: { posting: AiPosting; m: MatchResult; rag: RagMatchState; onRetry: () => void; jobId?: string; companyId?: string; companyName: string; title: string; roleKey: RoleKey; responsibilities: string[]; careerMin?: number }) {
  const { d } = useUserData();
  const projects = d.projects.filter((p) => p.userId === d.userId && !p.archived);
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const rows = compareRows(m, projects, d.profile);
  const years = knownYears(d.profile);
  const sum = fitSummary(rows, { companyName, responsibilities, yearsGap: careerMin && years === null ? null : Math.max(0, careerMin - (years ?? 0)) });
  // 지원 전략은 AI가 공고와 내 경험을 함께 읽고 쓴다. 못 쓰면 직무별로 준비한 기본 안내
  const plan = useSiteAi<StrategyAi>("strategy", projects.length ? { posting, documents: careerDocs(d.projects, d.profile) } : null);
  const strat = plan.data ?? ROLE_STRATEGY[roleKey];
  // 적합도·강점·부족한 역량은 요건별 판단을 모은 것이라, 그 판단을 AI가 했을 때만 'AI 분석'으로 표시한다
  const judged = (i: number): SecDef => (m.judgedBy === "ai" ? { ...FIT_SECTIONS[i], kind: "ai" } : rag.status === "loading" ? { ...FIT_SECTIONS[i], kind: "wait" } : { ...FIT_SECTIONS[i], kind: undefined });
  const [filter, setFilter] = React.useState<Filter>("all");
  const shown = rows.filter((r) => inFilter(r, filter));

  return (
    <div>
      <JumpBar items={FIT_SECTIONS} />
      <div className="pt-6"><JudgeStatus m={m} state={rag} onRetry={onRetry} /></div>
      <div className="space-y-12">
        {/* ① 종합 적합도 + 역량별 비교 */}
        <Sec s={judged(0)}>
          <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
            <Card className="flex flex-col p-6">
              <div className="text-[18px] font-semibold tracking-tight">{companyName} | {title}</div>
              <div className="mt-2"><Badge tone={sum.verdict.tone}>{sum.verdict.text}</Badge></div>
              <dl className="mt-5 grid grid-cols-3 gap-3">
                {([["관련 경험 있음", sum.counts.ok, "text-success"], ["보완·확인 필요", sum.counts.check, "text-warning"], ["분석 요건", sum.counts.total, "text-fg"]] as const).map(([k, v, c]) => (
                  <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className={cn("num mt-1 text-[30px] leading-none font-bold tracking-tight", c)}>{v}<span className="ml-0.5 text-[16px] font-semibold">개</span></dd></div>
                ))}
              </dl>
              <div className="mt-5 border-t border-border pt-4">
                <div className="flex items-center gap-1.5 text-[14px] font-semibold"><Sparkles className="size-4 text-primary" aria-hidden />{m.judgedBy === "ai" ? "AI가 판단한 요건을 모은 적합도" : "낱말로 맞춘 1차 적합도"}</div>
                <p className="mt-1.5 text-[14px] leading-relaxed text-fg-2">{sum.judgment}</p>
              </div>
              <p className="mt-auto pt-4 text-[11px] text-muted">근거 없는 합격 확률은 표시하지 않아요. 등록된 프로젝트와 자료만 근거로 사용해요.</p>
            </Card>
            <CompetencyRadar m={m} />
          </div>
        </Sec>

        {/* ② 요건별 충족 여부: AI가 근거를 읽고 판단했을 때만 'AI 분석'을 붙인다(찾는 중·실패일 때 보이는 낱말 비교 결과에는 붙이지 않는다) */}
        <Sec s={m.judgedBy === "ai" ? { ...FIT_SECTIONS[1], kind: "ai" } : FIT_SECTIONS[1]}>
          <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="판단별 보기">
            {FILTERS.map((f) => { const n = rows.filter((r) => inFilter(r, f.v)).length; return (
              <button key={f.v} type="button" role="tab" aria-selected={filter === f.v} onClick={() => setFilter(f.v)} className={cn("rounded-full px-3.5 py-1.5 text-[13px] transition", filter === f.v ? "bg-surface-3 font-semibold text-fg" : "text-muted hover:text-fg")}>{f.l} <span className="num text-[12px] opacity-70">{n}</span></button>
            ); })}
          </div>
          <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label="표 (옆으로 넘겨 보기)">
            <table className="w-full min-w-[640px] text-[14px]">
              <thead><tr className="border-b border-border text-left text-[12px] text-muted"><th className="w-[72px] px-5 py-3 font-medium">구분</th><th className="px-3 py-3 font-medium">요구사항</th><th className="w-[120px] px-3 py-3 font-medium">현재 판단</th><th className="px-5 py-3 font-medium">내 경험 및 근거</th></tr></thead>
              <tbody>
                {shown.map((r) => { const j = JUDGE[r.status]; const project = projectById.get(r.evidence[0]?.projectId); return (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-3.5"><Badge tone={r.kind === "필수" ? "dark" : "outline"} size="sm">{r.kind}</Badge></td>
                    <td className="px-3 py-3.5 font-medium">{r.text}</td>
                    <td className="px-3 py-3.5"><Badge tone={j.tone}>{j.t}</Badge></td>
                    <td className="px-5 py-3.5 text-[13px] text-fg-2">{r.quotes ? <>
                      <div className="text-fg">{r.reason}</div>
                      {groupQuotes(r.quotes).map(([title, texts]) => <div key={title} className="mt-1.5 border-l-2 border-primary/40 pl-2 text-[12px] leading-relaxed"><b className="font-semibold">{title}</b>{texts.map((t) => <div key={t}>{t}</div>)}</div>)}
                    </> : project ? <>
                      <Link className="font-medium text-primary hover:underline" href={`/career/experience?open=${encodeURIComponent(project.id)}#project-archive`}>{project.name}</Link>
                      <p className="mt-1">{project.role} · {project.process || r.evidence[0]?.why}</p>
                      {d.documents.filter((doc) => doc.userId === d.userId && doc.inUse && project.evidence.includes(doc.id)).map((doc) => (
                        <Link key={doc.id} className="mt-1 mr-3 inline-block break-all text-xs text-primary hover:underline" href={`/career/experience?open=${encodeURIComponent(project.id)}&doc=${encodeURIComponent(doc.id)}#career-materials`}>{doc.name}</Link>
                      ))}
                    </> : <p>{r.have[0]}</p>}
                    {!r.quotes && r.status !== "충족" && <p className="mt-2 text-xs text-muted">{r.lack}</p>}</td>
                  </tr>
                ); })}
                {!shown.length && <tr><td colSpan={4} className="px-5 py-6 text-center text-[13px] text-muted">해당하는 요건이 없어요.</td></tr>}
              </tbody>
            </table>
          </Card>
        </Sec>

        {/* ③ 해당 공고에서 나의 강점 */}
        <Sec s={judged(2)}>
          <Card className="divide-y divide-border">
            {sum.strengths.map((s) => (
              <div key={s.title} className="flex gap-3 px-6 py-4">
                <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
                <div><div className="text-[15px] font-semibold">{s.title}</div><p className="mt-1 text-[14px] leading-relaxed text-fg-2">{s.desc}</p></div>
              </div>
            ))}
            {!sum.strengths.length && <p className="px-6 py-5 text-[14px] text-muted">아직 이 공고와 바로 이어지는 강점이 없어요. 내 경험에 관련 프로젝트를 올려 보세요.</p>}
          </Card>
        </Sec>

        {/* ④ 부족하거나 확인이 필요한 역량 */}
        <Sec s={judged(3)}>
          {sum.gaps.length ? (
            <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label="표 (옆으로 넘겨 보기)">
              <table className="w-full min-w-[560px] text-[14px]">
                <thead><tr className="border-b border-border text-left text-[12px] text-muted"><th className="w-[34%] px-6 py-3 font-medium">역량</th><th className="px-6 py-3 font-medium">보완 및 확인 방향</th></tr></thead>
                <tbody>{sum.gaps.map((g) => (
                  <tr key={g.name} className="border-b border-border last:border-0">
                    <td className="px-6 py-3.5"><div className="font-medium">{g.name}</div><div className="mt-1 flex gap-1"><Badge tone={g.kind === "필수" ? "dark" : "outline"} size="sm">{g.kind}</Badge><Badge tone={JUDGE[g.status].tone} size="sm">{JUDGE[g.status].t}</Badge></div></td>
                    <td className="px-6 py-3.5 text-fg-2">{g.how}</td>
                  </tr>
                ))}</tbody>
              </table>
            </Card>
          ) : <Card className="p-6 text-[14px] text-muted">보완하거나 확인할 역량이 없어요. 모든 요건을 내 경험으로 뒷받침하고 있어요.</Card>}
        </Sec>

        {/* ⑤ 맞춤형 지원 전략 */}
        <Sec s={aiSec(FIT_SECTIONS[4], plan)}>
          <AiStatus ai={plan} doing="AI가 공고와 내 경험을 함께 읽고 전략을 쓰고 있어요." fallback="지금 보이는 건 직무별로 준비한 기본 안내예요." className="mb-3" />
          {plan.loading ? <Skeleton className="h-64" /> : <Card className="divide-y divide-border">
            {([
              [FileText, "경력기술서 강조 방향", strat.resume],
              [PenLine, "포트폴리오 강조 방향", strat.portfolio],
              [ShieldCheck, "지원 전 확인 사항", sum.checks.length ? sum.checks.join(" 및 ") : "제출 서류와 마감일만 확인하면 돼요"],
              [Mic, "면접 핵심 메시지", plan.data ? strat.interview : `“${strat.interview}”`],
            ] as const).map(([Icon, k, v]) => (
              <div key={k} className="grid gap-1 px-6 py-4 sm:grid-cols-[190px_1fr] sm:gap-4">
                <div className="flex items-center gap-2 text-[14px] font-semibold"><Icon className="size-4 text-primary" aria-hidden />{k}</div>
                <p className="text-[14px] leading-relaxed">{v}</p>
              </div>
            ))}
          </Card>}
        </Sec>

        {/* ⑥ 지원서에 포함할 프로젝트 TOP 5 */}
        <Sec s={FIT_SECTIONS[5]}>
          <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label="표 (옆으로 넘겨 보기)">
            <table className="w-full min-w-[820px] text-[13px]">
              <thead><tr className="border-b border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="w-12 px-5 py-2.5 font-medium">순위</th><th className="px-3 py-2.5 font-medium">프로젝트</th><th className="px-3 py-2.5 font-medium">왜 넣나요</th><th className="px-3 py-2.5 font-medium">이어지는 공고 문장</th><th className="px-3 py-2.5 font-medium">강조할 성과</th><th className="px-5 py-2.5 font-medium">보완할 점</th></tr></thead>
              <tbody>
                {m.topProjects.map((t) => (
                  <tr key={t.project.id} className="border-b border-border align-top last:border-0">
                    <td className="num px-5 py-3.5 text-[18px] font-bold text-primary">{t.rank}</td>
                    <td className="px-3 py-3.5"><div className="font-semibold">{t.project.name}</div><div className="text-[12px] text-muted">{t.project.period.start} – {t.project.period.end}</div></td>
                    <td className="px-3 py-3.5 text-fg-2">{t.reason}</td>
                    <td className="px-3 py-3.5"><span className="rounded bg-primary-surface px-1 text-primary">&ldquo;{t.jdQuote}&rdquo;</span>{rows.some((row) => row.text === t.jdQuote && row.note) && <p className="mt-1 text-xs text-muted">실무 요건 별도 확인</p>}</td>
                    <td className="px-3 py-3.5 font-medium">{t.outcome}</td>
                    <td className="px-5 py-3.5 text-fg-2">{t.supplement}</td>
                  </tr>
                ))}
                {!m.topProjects.length && <tr><td colSpan={6} className="px-5 py-6 text-center text-muted">공고와 이어지는 프로젝트가 아직 없어요. <Link href="/career/experience" className="text-primary hover:underline">내 경험에 자료 올리기</Link></td></tr>}
              </tbody>
            </table>
          </Card>
          {m.topProjects.length > 0 && m.topProjects.length < 5 && <p className="mt-2 text-[12px] text-muted">공고와 이어지는 프로젝트가 {m.topProjects.length}개라 있는 만큼만 보여 드려요.</p>}
          <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-[16px] bg-fg p-6 text-bg md:flex-row md:items-center">
            <div><div className="text-[17px] font-semibold">이 결과로 지원서를 바로 만들어 볼까요?</div><div className="mt-1 text-[14px] opacity-70">이 공고를 선택한 상태로 지원서 작업을 시작해요.</div></div>
            <div className="flex flex-wrap gap-2">
              <Link href={jobId ? withJob("/studio", jobId) : "/studio/resume/write"} className={cn(buttonVariants({ size: "sm" }), "bg-bg text-fg hover:bg-bg/90")}><PenLine />{jobId ? "이 공고로 지원 시작" : "경력기술서 작성"}</Link>
              {companyId && <Link href={withJob(`/companies/${companyId}`, jobId)} className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "border-white/20 bg-transparent text-bg hover:bg-white/10")}><Building2 />기업 분석 보기</Link>}
            </div>
          </div>
        </Sec>
      </div>
    </div>
  );
}

