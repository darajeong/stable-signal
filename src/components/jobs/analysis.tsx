"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Bookmark, Building2, Check, CircleAlert, CircleHelp, Minus, PenLine, TriangleAlert, X } from "lucide-react";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from "recharts";
import type { JobAnalysis, MatchResult } from "@/types";
import { Badge, Card, CardHeader, InferBadge, SourceBadge, Progress, Chip } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Legend, ChartTooltip } from "@/components/charts/chart-kit";
import { cn } from "@/lib/utils";

export const STATUS_STYLE = {
  충족: { tone: "success" as const, icon: Check },
  "부분 충족": { tone: "info" as const, icon: Minus },
  미충족: { tone: "error" as const, icon: X },
  "확인 필요": { tone: "warning" as const, icon: CircleHelp },
};

export function DayTimeline({ a }: { a: JobAnalysis }) {
  const [sel, setSel] = React.useState(0);
  const t = a.day[sel];
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <ol className="relative space-y-1 before:absolute before:top-3 before:bottom-3 before:left-[62px] before:w-px before:bg-border">
        {a.day.map((d, i) => (
          <li key={d.time}>
            <button onClick={() => setSel(i)} className={cn("relative flex w-full items-center gap-4 rounded-[10px] px-3 py-3 text-left transition", sel === i ? "bg-primary-surface" : "hover:bg-surface-2")} aria-pressed={sel === i}>
              <span className={cn("num w-11 text-[13px] font-semibold", sel === i ? "text-primary" : "text-muted")}>{d.time}</span>
              <span className={cn("relative z-10 size-2.5 rounded-full border-2", sel === i ? "border-primary bg-primary" : "border-border-strong bg-surface")} />
              <span className={cn("text-[14px]", sel === i ? "font-semibold" : "text-fg-2")}>{d.task}</span>
            </button>
          </li>
        ))}
      </ol>
      <Card className="h-fit p-6">
        <div className="flex items-center gap-2"><span className="num text-[13px] font-semibold text-primary">{t.time}</span><InferBadge /></div>
        <h3 className="mt-1.5 text-[19px] font-semibold tracking-tight">{t.task}</h3>
        <div className="mt-4 text-[12px] font-medium text-muted">업무 목적</div>
        <p className="mt-1 text-[14px] leading-relaxed">{t.purpose}</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {([["필요한 툴", t.tools], ["관련 부서", t.teams], ["준비할 역량", t.skills]] as const).map(([k, v]) => (
            <div key={k}><div className="text-[12px] font-medium text-muted">{k}</div><div className="mt-1.5 flex flex-wrap gap-1">{v.map((x) => <Badge key={x} tone="outline">{x}</Badge>)}</div></div>
          ))}
        </div>
        <p className="mt-6 border-t border-border pt-3 text-[12px] text-muted">공고와 직무 특성으로 AI가 추론한 예상 일과예요. 실제 조직마다 다를 수 있어요.</p>
      </Card>
    </div>
  );
}

export function LongTerm({ a }: { a: JobAnalysis }) {
  const [sel, setSel] = React.useState(1);
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">{a.longTerm.map((l, i) => <Chip key={l.when} active={sel === i} onClick={() => setSel(i)}>{l.when}</Chip>)}</div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card className="p-5"><div className="text-[12px] font-medium text-muted">{a.longTerm[sel].when} · 예상 업무</div><ul className="mt-2 space-y-2 text-[14px]">{a.longTerm[sel].tasks.map((t) => <li key={t} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />{t}</li>)}</ul></Card>
        <Card className="p-5"><div className="text-[12px] font-medium text-muted">필요한 성장 역량</div><ul className="mt-2 space-y-2 text-[14px]">{a.longTerm[sel].growth.map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" />{t}</li>)}</ul></Card>
      </div>
      <div className="mt-4 flex items-center gap-1">{a.longTerm.map((l, i) => <div key={l.when} className={cn("h-1.5 flex-1 rounded-full", i <= sel ? "bg-primary" : "bg-surface-3")} />)}</div>
    </div>
  );
}

export function LeaderView({ a, companyName, title }: { a: JobAnalysis; companyName: string; title: string }) {
  const keys = Object.keys(a.leaderView);
  const [p, setP] = React.useState(keys[keys.length - 1]);
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">{keys.map((k) => <Chip key={k} active={p === k} onClick={() => setP(k)}>{k}</Chip>)}</div>
      <div className="mt-4 rounded-[12px] bg-surface-2 px-4 py-3 text-[14px] text-fg-2">&ldquo;{p} {companyName} {title} 담당자는 어떤 고민과 애로사항을 가지고 있을까?&rdquo;</div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {a.leaderView[p].map((c) => (
          <Card key={c.concern} className="p-5">
            <div className="flex items-start justify-between gap-2"><div className="text-[15px] font-semibold">{c.concern}</div>{c.basis === "AI 추론" ? <InferBadge /> : <SourceBadge />}</div>
            <dl className="mt-3 space-y-2 text-[13px]">
              <div className="grid grid-cols-[96px_1fr] gap-2"><dt className="text-muted">채용자가 원하는 역량</dt><dd>{c.wants}</dd></div>
              <div className="grid grid-cols-[96px_1fr] gap-2"><dt className="text-muted">강조할 경험</dt><dd>{c.emphasize}</dd></div>
              <div className="grid grid-cols-[96px_1fr] gap-2"><dt className="text-muted">예상 면접 질문</dt><dd className="font-medium">{c.question}</dd></div>
            </dl>
          </Card>
        ))}
      </div>
    </div>
  );
}

function ReqList({ list, title }: { list: MatchResult["required"]; title: string }) {
  return (
    <div>
      <div className="mb-2 text-[13px] font-semibold">{title}</div>
      <ul className="divide-y divide-border rounded-[12px] border border-border">
        {list.map((r) => {
          const s = STATUS_STYLE[r.status];
          return (
            <li key={r.req.id} className="flex gap-3 px-4 py-3">
              <s.icon className={cn("mt-0.5 size-4 shrink-0", `text-${s.tone}`)} />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium">{r.req.text}</div>
                {r.evidence.length > 0 ? <ul className="mt-1 space-y-0.5">{r.evidence.slice(0, 2).map((e) => <li key={e.projectId} className="text-[12px] text-muted">↳ {e.why}</li>)}</ul> : <div className="mt-1 text-[12px] text-muted">연결되는 근거 경험을 찾지 못했어요.</div>}
              </div>
              <Badge tone={s.tone} size="sm" className="h-fit">{r.status}</Badge>
            </li>
          );
        })}
        {list.length === 0 && <li className="px-4 py-3 text-[13px] text-muted">해당 항목이 없어요.</li>}
      </ul>
    </div>
  );
}

export function MatchPanel({ m, jobId, applicationHref, companyId }: { m: MatchResult; jobId?: string; applicationHref?: string; companyId?: string }) {
  const [check, setCheck] = React.useState(m.checklist);
  React.useEffect(() => setCheck(m.checklist), [m]);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Card className="p-5">
          <div className="text-[13px] text-muted">필수요건 근거 확인</div>
          <div className="num mt-1 text-[40px] leading-none font-bold tracking-tight">{m.requiredMet}<span className="text-[20px] text-muted"> / {m.requiredTotal}</span></div>
          <Progress value={(m.requiredMet / Math.max(1, m.requiredTotal)) * 100} className="mt-3" />
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[["경험 부족", m.gaps.length, "text-error"], ["확인 필요", m.toConfirm.length, "text-warning"], ["우대 충족", m.preferred.filter((p) => p.status === "충족").length, "text-success"]].map(([l, v, c]) => (
              <div key={l as string} className="rounded-[10px] bg-surface-2 py-2.5"><div className={cn("num text-[18px] font-bold", c as string)}>{v}</div><div className="text-[11px] text-muted">{l}</div></div>
            ))}
          </div>
          <p className="mt-4 text-[12px] text-muted">근거 없는 합격 확률은 표시하지 않아요. 등록된 프로젝트와 자료만 근거로 사용해요.</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between"><div className="text-[14px] font-semibold">역량별 비교</div><Legend items={[{ label: "나의 근거", color: "var(--chart-1)" }, { label: "직무 요구", color: "var(--chart-2)" }]} /></div>
          <div className="h-[260px]">
            <ResponsiveContainer>
              <RadarChart data={m.radar} outerRadius="72%">
                <PolarGrid stroke="var(--chart-grid)" />
                <PolarAngleAxis dataKey="axis" tick={{ fill: "var(--fg-2)", fontSize: 12 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar name="직무 요구" dataKey="job" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.08} strokeWidth={2} strokeDasharray="4 3" />
                <Radar name="나의 근거" dataKey="me" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.18} strokeWidth={2} />
                <Tooltip content={<ChartTooltip />} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <ReqList list={m.required} title="필수요건별 충족 여부" />
        <ReqList list={m.preferred} title="우대사항별 충족 여부" />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {[["경험이 부족한 영역", m.gaps, TriangleAlert, "text-error"], ["확인이 필요한 영역", m.toConfirm, CircleAlert, "text-warning"]].map(([t, list, Icon, c]) => (
          <Card key={t as string} className="p-5">
            <div className="flex items-center gap-2 text-[14px] font-semibold">{React.createElement(Icon as typeof X, { className: cn("size-4", c as string) })}{t as string}</div>
            <ul className="mt-3 space-y-2 text-[13px] text-fg-2">{(list as string[]).length ? (list as string[]).map((g) => <li key={g}>• {g}</li>) : <li className="text-muted">없음</li>}</ul>
          </Card>
        ))}
        <Card className="p-5">
          <div className="text-[14px] font-semibold">지원 전 체크리스트</div>
          <ul className="mt-3 space-y-2">
            {check.map((c, i) => (
              <li key={c.text}><label className="flex cursor-pointer items-start gap-2.5 text-[13px]"><input type="checkbox" checked={c.done} onChange={() => setCheck(check.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))} className="mt-0.5 size-4 accent-[var(--primary)]" /><span className={cn(c.done && "text-muted line-through")}>{c.text}</span></label></li>
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader title="지원서에 포함할 프로젝트 TOP 5" desc="JD 원문과 연결되는 근거, 강조할 역할·성과, 보완할 정보를 함께 보여드려요." />
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[880px] text-[13px]">
            <thead><tr className="border-y border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="w-12 px-5 py-2.5 font-medium">순위</th><th className="px-3 py-2.5 font-medium">프로젝트</th><th className="px-3 py-2.5 font-medium">추천 이유</th><th className="px-3 py-2.5 font-medium">연결되는 JD 원문</th><th className="px-3 py-2.5 font-medium">강조할 역할</th><th className="px-3 py-2.5 font-medium">강조할 성과</th><th className="px-5 py-2.5 font-medium">보완할 정보</th></tr></thead>
            <tbody>
              {m.topProjects.map((t) => (
                <tr key={t.project.id} className="border-b border-border align-top last:border-0">
                  <td className="num px-5 py-3.5 text-[18px] font-bold text-primary">{t.rank}</td>
                  <td className="px-3 py-3.5"><div className="font-semibold">{t.project.name}</div><div className="text-[12px] text-muted">{t.project.period.start} – {t.project.period.end}</div></td>
                  <td className="px-3 py-3.5 text-fg-2">{t.reason}</td>
                  <td className="px-3 py-3.5"><span className="rounded bg-primary-surface px-1 text-primary">&ldquo;{t.jdQuote}&rdquo;</span></td>
                  <td className="px-3 py-3.5 text-fg-2">{t.role}</td>
                  <td className="px-3 py-3.5 font-medium">{t.outcome}</td>
                  <td className="px-5 py-3.5 text-fg-2">{t.supplement}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {m.topProjects.length < 5 && <div className="px-5 py-3 text-[12px] text-muted">조건에 맞는 프로젝트가 {m.topProjects.length}건이라 존재하는 만큼만 표시했어요.</div>}
      </Card>

      <div className="flex flex-col items-start justify-between gap-4 rounded-[16px] bg-fg p-6 text-bg md:flex-row md:items-center">
        <div><div className="text-[17px] font-semibold">무료 분석은 여기까지예요.</div><div className="mt-1 text-[14px] opacity-70">이 결과를 바탕으로 경력기술서와 기업 심층 분석을 이어서 준비해 보세요.</div></div>
        <div className="flex flex-wrap gap-2">
          <Link href={applicationHref ?? `/studio/resume${jobId ? `?job=${jobId}&mode=compare` : ""}`}><Button className="bg-bg text-fg hover:bg-bg/90" size="sm"><PenLine />이 직무에 맞는 경력기술서 만들기</Button></Link>
          {companyId && <Link href={`/companies/${companyId}/report`}><Button variant="secondary" size="sm" className="border-white/20 bg-transparent text-bg hover:bg-white/10"><Building2 />기업 심층 분석 시작하기</Button></Link>}
          {jobId && <SaveInterest jobId={jobId} />}
        </div>
      </div>
    </div>
  );
}

import { useData, useUserData } from "@/stores/data";
import { toast } from "sonner";
import { JOBS } from "@/mocks/jobs";
function SaveInterest({ jobId }: { jobId: string }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const exists = d.applications.some((a) => a.jobId === jobId);
  return (
    <Button variant="secondary" size="sm" className="border-white/20 bg-transparent text-bg hover:bg-white/10" disabled={exists} onClick={() => {
      const j = JOBS.find((x) => x.id === jobId)!;
      const now = new Date().toISOString();
      update((dd) => ({ applications: [{ id: `app-${dd.userId}-${jobId}`, userId: dd.userId, jobId, companyId: j.companyId, stage: "관심 기업", jobVersion: j.currentVersion, createdAt: now, updatedAt: now, deadline: j.deadline, starred: true, notes: "", history: [{ at: now, to: "관심 기업" }], aiStatus: "최신", hrMails: [] }, ...dd.applications], favoriteCompanies: dd.favoriteCompanies.includes(j.companyId) ? dd.favoriteCompanies : [...dd.favoriteCompanies, j.companyId] }));
      toast.success("관심 기업으로 저장했어요.", { description: "지원 관리에서 작업 공간이 만들어졌어요." });
    }}><Bookmark />{exists ? "저장됨" : "관심 기업으로 저장하기"}</Button>
  );
}

/** 적합도 개요: 필수요건 근거 확인 + 역량별 비교(레이더) */
export function FitOverview({ m }: { m: MatchResult }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
      <Card className="p-5">
        <div className="text-[14px] font-semibold">역량별로 보면</div>
        <p className="mt-1 text-[12px] leading-relaxed text-muted">직무가 요구하는 수준(주황 눈금)과 내 프로젝트가 보여 주는 근거(파란 막대)를 역량마다 비교했어요. 파란 막대가 눈금을 넘으면 충분해요.</p>
        <ul className="mt-4 space-y-3">
          {m.radar.map((r) => {
            const gap = r.me - r.job;
            const st = gap >= 0 ? { t: "충분", c: "text-success" } : gap >= -20 ? { t: "조금 부족", c: "text-warning" } : { t: "부족", c: "text-error" };
            return (
              <li key={r.axis}>
                <div className="flex items-center justify-between gap-2 text-[13px]"><span className="font-medium">{r.axis}</span><span className={cn("text-[12px] font-semibold", st.c)}>{st.t}</span></div>
                <div className="relative mt-1.5 h-2 rounded-full bg-surface-3" aria-hidden>
                  <span className="absolute inset-y-0 left-0 rounded-full bg-[var(--chart-1)]" style={{ width: `${Math.min(100, r.me)}%` }} />
                  <span className="absolute -top-0.5 h-3 w-0.5 rounded bg-[var(--chart-2)]" style={{ left: `calc(${Math.min(100, r.job)}% - 1px)` }} />
                </div>
                <div className="mt-1 text-[11px] text-muted">내 근거 {r.me} · 직무 요구 {r.job}</div>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card className="p-5">
        <div className="flex items-center justify-between"><div className="text-[14px] font-semibold">역량별 비교</div><Legend items={[{ label: "나의 근거", color: "var(--chart-1)" }, { label: "직무 요구", color: "var(--chart-2)" }]} /></div>
        <div className="h-[260px]">
          <ResponsiveContainer>
            <RadarChart data={m.radar} outerRadius="72%">
              <PolarGrid stroke="var(--chart-grid)" />
              <PolarAngleAxis dataKey="axis" tick={{ fill: "var(--fg-2)", fontSize: 12 }} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Radar name="직무 요구" dataKey="job" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.08} strokeWidth={2} strokeDasharray="4 3" />
              <Radar name="나의 근거" dataKey="me" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.18} strokeWidth={2} />
              <Tooltip content={<ChartTooltip />} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
