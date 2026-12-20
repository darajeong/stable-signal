"use client";
/**
 * 나와의 적합도 (하위 메뉴 6개)
 * ① 한눈에 보기 ② 요구사항별 비교 ③ 객관적 준비사항 ④ 주관적 준비사항 ⑤ 지원서에 넣을 프로젝트 상위 5개 ⑥ 앞으로 준비할 것 상위 5개
 */
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Building2, Check, CircleHelp, Minus, PenLine, RotateCcw, X } from "lucide-react";
import type { CompetencyKey, JobAnalysis, MatchResult, RoleKey } from "@/types";
import { Badge, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useData, useUserData } from "@/stores/data";
import { compareRows, objectiveItems, prepTop5, readiness, subjectiveItems, type ObjItem } from "@/features/fit";
import { JumpBar, Sec, type SecDef } from "@/components/jobs/sections";

export const FIT_SECTIONS: SecDef[] = [
  { id: "fit-glance", label: "한눈에 보기", kind: "mine", desc: "지금 지원할 수 있는지, 조금 더 준비하고 도전할지" },
  { id: "fit-compare", label: "요구사항별 비교", kind: "mine", desc: "요구사항 → 지금 가진 것 → 부족한 것 → 준비할 것" },
  { id: "fit-obj", label: "객관적 준비사항", kind: "mine", desc: "공고로 확인할 수 있는 역량·기술·경력 · 현재 수준은 직접 고칠 수 있어요" },
  { id: "fit-subj", label: "주관적 준비사항", kind: "mine", desc: "공고엔 없지만 합격하려면 필요한 것" },
  { id: "fit-projects", label: "지원서에 넣을 프로젝트 상위 5개", kind: "mine", desc: "공고와 가장 잘 이어지는 내 프로젝트" },
  { id: "fit-top5", label: "앞으로 준비할 것 상위 5개", kind: "mine", desc: "위 결과를 모아 우선순위대로 정리했어요" },
];

const ST = {
  충족: { tone: "success" as const, icon: Check },
  "부분 충족": { tone: "info" as const, icon: Minus },
  미충족: { tone: "error" as const, icon: X },
  "확인 필요": { tone: "warning" as const, icon: CircleHelp },
};

export function FitPanel({ m, a, roleKey, jobId, companyId, industry, careerMin, reqTexts }: { m: MatchResult; a: JobAnalysis; roleKey: RoleKey; jobId?: string; companyId?: string; industry?: string; careerMin?: number; reqTexts: string[] }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const projects = d.projects.filter((p) => !p.archived);
  const ready = readiness(m, d.profile, careerMin ?? 0);
  const rows = compareRows(m, projects, d.profile);
  const obj = objectiveItems({ roleKey, competencies: a.competencies as { key: CompetencyKey; weight: number }[], m, projects, profile: d.profile, careerMin, reqTexts, levels: d.skillLevels });
  const subj = subjectiveItems({ m, projects, practiceCount: d.practice.filter((p) => !companyId || !p.companyId || p.companyId === companyId).length, hasResume: !!jobId && d.resumes.some((r) => r.jobId === jobId), industry, jobId, companyId });
  const top5 = prepTop5(rows, obj, subj, jobId);
  const setLevel = (id: string, v: number | null) => update((dd) => { const next = { ...(dd.skillLevels ?? {}) }; if (v === null) delete next[id]; else next[id] = v; return { skillLevels: next }; });
  const now = ready.verdict === "지금 지원 가능";

  return (
    <div>
      <JumpBar items={FIT_SECTIONS} />
      <div className="space-y-12 pt-6">
        {/* ① 한눈에 보기 */}
        <Sec s={FIT_SECTIONS[0]}>
          <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
            <Card className={cn("p-6", now ? "border-success/40 bg-success-surface/40" : "border-warning/40 bg-warning-surface/40")}>
              <div className="text-[13px] text-muted">이 공고는 지금 나에게</div>
              <div className={cn("mt-1 text-[26px] font-bold tracking-tight", now ? "text-success" : "text-warning")}>{ready.verdict}</div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-3" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={ready.score} aria-label="준비도"><div className={cn("h-full rounded-full", now ? "bg-success" : "bg-warning")} style={{ width: `${ready.score}%` }} /></div>
              <div className="mt-1.5 flex justify-between text-[12px] text-muted"><span>준비도 <b className="num text-fg">{ready.score}</b>/100</span><span>60 이상이면 지금 지원을 권해요</span></div>
            </Card>
            <Card className="p-6">
              <div className="text-[14px] font-semibold">이렇게 판단했어요</div>
              <ul className="mt-3 space-y-2 text-[14px]">{ready.reasons.map((r) => <li key={r} className="flex gap-2"><span className="mt-[9px] size-1 shrink-0 rounded-full bg-fg-2" />{r}</li>)}</ul>
              <p className="mt-4 text-[12px] leading-relaxed text-muted">{now ? "부족한 부분은 아래 '앞으로 준비할 것'을 지원서·면접에서 보완하면 돼요." : "지금 지원해도 되지만, 아래 상위 5개를 먼저 채우면 합격 가능성이 훨씬 올라가요."}</p>
            </Card>
          </div>
        </Sec>

        {/* ② 요구사항별 비교 */}
        <Sec s={FIT_SECTIONS[1]}>
          <div className="hidden grid-cols-[1.1fr_1.2fr_1fr_1fr] gap-4 px-5 pb-2 text-[12px] font-medium text-muted lg:grid"><span>요구사항</span><span>지금 가진 것</span><span>부족한 것</span><span>준비할 것</span></div>
          <ul className="space-y-2.5">
            {rows.map((r) => { const s = ST[r.status]; return (
              <li key={r.kind + r.text} className="grid gap-3 rounded-[14px] border border-border bg-surface p-5 lg:grid-cols-[1.1fr_1.2fr_1fr_1fr] lg:gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5"><Badge tone={r.kind === "필수" ? "dark" : "outline"} size="sm">{r.kind}</Badge><Badge tone={s.tone} size="sm"><s.icon />{r.status}</Badge></div>
                  <div className="mt-2 text-[14px] font-semibold">{r.text}</div>
                </div>
                <Cell label="지금 가진 것"><ul className="space-y-1">{r.have.map((h) => <li key={h} className="text-fg-2">{h}</li>)}</ul></Cell>
                <Cell label="부족한 것"><span className={r.lack === "—" ? "text-muted" : "text-fg"}>{r.lack}</span></Cell>
                <Cell label="준비할 것"><span className="font-medium">{r.prep}</span></Cell>
              </li>
            ); })}
          </ul>
        </Sec>

        {/* ③ 객관적 준비사항 */}
        <Sec s={FIT_SECTIONS[2]}>
          <div className="grid gap-4 lg:grid-cols-3">
            {(["역량", "기술·도구", "경력·어학·자격"] as const).map((g) => {
              const list = obj.filter((o) => o.group === g);
              if (!list.length) return null;
              return (
                <Card key={g} className="p-5">
                  <div className="text-[14px] font-semibold">{g}</div>
                  <ul className="mt-3 divide-y divide-border">{list.map((o) => <ObjRow key={o.id} o={o} onSet={setLevel} />)}</ul>
                </Card>
              );
            })}
          </div>
          <p className="mt-2 text-[12px] text-muted">현재 수준은 내 프로젝트·보유 기술로 추정했어요. 실제와 다르면 − / + 로 고쳐 주세요. 고친 값은 다른 공고에도 그대로 쓰여요.</p>
        </Sec>

        {/* ④ 주관적 준비사항 */}
        <Sec s={FIT_SECTIONS[3]}>
          {(() => { const weak = subj.find((x) => !x.ok); return weak && <p className="mb-3 rounded-[12px] bg-warning-surface/60 px-4 py-3 text-[14px]"><b className="font-semibold">지금 가장 부족해 보이는 점</b> · {weak.name} — {weak.why}</p>; })()}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {subj.map((s) => (
              <Card key={s.name} className="flex flex-col p-5">
                <div className="flex items-center justify-between gap-2"><div className="text-[15px] font-semibold">{s.name}</div><Badge tone={s.ok ? "success" : "warning"} size="sm">{s.ok ? "준비됨" : "보완 필요"}</Badge></div>
                <p className="mt-1.5 text-[13px] text-muted">{s.why}</p>
                <p className="mt-3 flex-1 text-[14px] leading-relaxed"><span className="text-[12px] font-semibold text-muted">준비 방법 </span>{s.how}</p>
                {s.href && !s.ok && <Link href={s.href} className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">바로 하기<ArrowRight className="size-3.5" /></Link>}
              </Card>
            ))}
          </div>
        </Sec>

        {/* ⑤ 지원서에 넣을 프로젝트 상위 5개 */}
        <Sec s={FIT_SECTIONS[4]}>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-[13px]">
              <thead><tr className="border-b border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="w-12 px-5 py-2.5 font-medium">순위</th><th className="px-3 py-2.5 font-medium">프로젝트</th><th className="px-3 py-2.5 font-medium">왜 넣나요</th><th className="px-3 py-2.5 font-medium">이어지는 공고 문장</th><th className="px-3 py-2.5 font-medium">강조할 성과</th><th className="px-5 py-2.5 font-medium">보완할 점</th></tr></thead>
              <tbody>
                {m.topProjects.map((t) => (
                  <tr key={t.project.id} className="border-b border-border align-top last:border-0">
                    <td className="num px-5 py-3.5 text-[18px] font-bold text-primary">{t.rank}</td>
                    <td className="px-3 py-3.5"><div className="font-semibold">{t.project.name}</div><div className="text-[12px] text-muted">{t.project.period.start} – {t.project.period.end}</div></td>
                    <td className="px-3 py-3.5 text-fg-2">{t.reason}</td>
                    <td className="px-3 py-3.5"><span className="rounded bg-primary-surface px-1 text-primary">&ldquo;{t.jdQuote}&rdquo;</span></td>
                    <td className="px-3 py-3.5 font-medium">{t.outcome}</td>
                    <td className="px-5 py-3.5 text-fg-2">{t.supplement}</td>
                  </tr>
                ))}
                {!m.topProjects.length && <tr><td colSpan={6} className="px-5 py-6 text-center text-muted">공고와 이어지는 프로젝트가 아직 없어요. <Link href="/career/experience" className="text-primary hover:underline">내 경험에 자료 올리기</Link></td></tr>}
              </tbody>
            </table>
          </Card>
          {m.topProjects.length > 0 && m.topProjects.length < 5 && <p className="mt-2 text-[12px] text-muted">공고와 이어지는 프로젝트가 {m.topProjects.length}개라 있는 만큼만 보여 드려요.</p>}
        </Sec>

        {/* ⑥ 앞으로 준비할 것 상위 5개 */}
        <Sec s={FIT_SECTIONS[5]}>
          <ol className="space-y-2.5">
            {top5.map((t, i) => (
              <li key={t.title} className="flex flex-wrap items-start gap-4 rounded-[14px] border border-border bg-surface p-5">
                <span className="num flex size-8 shrink-0 items-center justify-center rounded-full bg-fg text-[14px] font-bold text-bg">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-[15px] font-semibold">{t.title}</span><Badge tone="outline" size="sm">{t.tag}</Badge></div>
                  <p className="mt-1 text-[13px] text-muted">{t.why}</p>
                  <p className="mt-2 text-[14px]"><span className="text-[12px] font-semibold text-muted">준비 방법 </span>{t.how}</p>
                </div>
                {t.href && <Link href={t.href}><Button size="sm" variant="secondary">바로 하기<ArrowRight /></Button></Link>}
              </li>
            ))}
            {!top5.length && <li className="rounded-[14px] border border-border p-6 text-center text-[14px] text-muted">지금 바로 보완할 큰 빈칸이 없어요. 지원서를 다듬는 데 집중해 보세요.</li>}
          </ol>
          <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-[16px] bg-fg p-6 text-bg md:flex-row md:items-center">
            <div><div className="text-[17px] font-semibold">이 결과로 지원서를 바로 만들어 볼까요?</div><div className="mt-1 text-[14px] opacity-70">상위 5개 프로젝트와 부족한 점 보완 방향이 지원서에 그대로 반영돼요.</div></div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/studio/resume${jobId ? `?job=${jobId}&mode=compare` : ""}`}><Button className="bg-bg text-fg hover:bg-bg/90" size="sm"><PenLine />이 공고용 경력기술서 만들기</Button></Link>
              {companyId && <Link href={`/companies/${companyId}${jobId ? `?job=${jobId}` : ""}`}><Button variant="secondary" size="sm" className="border-white/20 bg-transparent text-bg hover:bg-white/10"><Building2 />기업 분석 보기</Button></Link>}
            </div>
          </div>
        </Sec>
      </div>
    </div>
  );
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="text-[13px] leading-relaxed"><div className="mb-1 text-[11px] font-medium text-muted lg:hidden">{label}</div>{children}</div>;
}

function ObjRow({ o, onSet }: { o: ObjItem; onSet: (id: string, v: number | null) => void }) {
  if (o.unit) {
    const ok = o.current >= o.need;
    return (
      <li className="py-3">
        <div className="flex items-center justify-between gap-2 text-[14px]"><span className="font-medium">{o.name}</span><Badge tone={ok ? "success" : "warning"} size="sm">{ok ? "충족" : `${o.need - o.current}년 부족`}</Badge></div>
        <div className="mt-1 text-[13px] text-fg-2">내 경력 <b className="num">{o.current}년</b> · 필요 <b className="num">{o.need}년</b></div>
      </li>
    );
  }
  const gap = o.need - o.current;
  return (
    <li className="py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[14px] font-medium">{o.name}</span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onSet(o.id, Math.max(1, o.current - 1))} disabled={o.current <= 1} aria-label={`${o.name} 현재 수준 낮추기`} className="flex size-6 items-center justify-center rounded-md border border-border text-[14px] hover:bg-surface-2 disabled:opacity-40">−</button>
          <span className="num w-[54px] text-center text-[13px]"><b>{o.current}</b><span className="text-muted"> / {o.need}</span></span>
          <button type="button" onClick={() => onSet(o.id, Math.min(5, o.current + 1))} disabled={o.current >= 5} aria-label={`${o.name} 현재 수준 높이기`} className="flex size-6 items-center justify-center rounded-md border border-border text-[14px] hover:bg-surface-2 disabled:opacity-40">+</button>
        </div>
      </div>
      <div className="mt-2 flex gap-1" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => <span key={n} className={cn("h-1.5 flex-1 rounded-full", n <= o.current ? (gap > 0 ? "bg-warning" : "bg-success") : n <= o.need ? "bg-surface-3 ring-1 ring-inset ring-border-strong" : "bg-surface-2")} />)}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[12px] text-muted">
        <span>{gap > 0 ? `필요 수준까지 ${gap}단계` : "필요 수준 도달"} · {o.note}</span>
        {o.current !== o.auto && <button type="button" onClick={() => onSet(o.id, null)} className="inline-flex shrink-0 items-center gap-0.5 hover:text-fg"><RotateCcw className="size-3" />추정값</button>}
      </div>
    </li>
  );
}
