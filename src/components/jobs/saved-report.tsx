"use client";
/** 관심 공고 › 내 관심 공고 종합 리포트 */
import * as React from "react";
import { ChevronDown, ChevronUp, FileBarChart } from "lucide-react";
import { Badge, Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { useUserData } from "@/stores/data";
import type { JobRecord } from "@/features/job-history";
import { buildSavedReport } from "@/features/saved-report";
import { useOpenRecord } from "@/components/jobs/job-records";

export function SavedReport({ records }: { records: JobRecord[] }) {
  const { d } = useUserData();
  const [open, setOpen] = React.useState(true);
  const openRec = useOpenRecord();
  const rep = React.useMemo(() => buildSavedReport(records, d.projects, d.profile), [records, d.projects, d.profile]);

  if (rep.total < 2) {
    return (
      <Card className="mb-6 flex items-center gap-3 p-5 text-[14px]">
        <FileBarChart className="size-5 shrink-0 text-primary" aria-hidden />
        <span>공고를 <b className="font-semibold">2개 이상</b> 저장하면, 공통으로 요구하는 역량과 공부 우선순위를 모아서 보여 드려요. <span className="text-muted">(5개 이상이면 더 정확해요)</span></span>
      </Card>
    );
  }

  return (
    <Card className="mb-6 overflow-hidden">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 px-6 py-5 text-left hover:bg-surface-2/50">
        <FileBarChart className="size-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="text-[17px] font-semibold tracking-tight">내 관심 공고 종합 리포트</div>
          <div className="mt-0.5 text-[13px] text-muted">저장한 공고 {rep.total}개를 한꺼번에 비교했어요 · 지금 지원 가능 {rep.now.length}개 · 준비 후 도전 {rep.later.length}개</div>
        </div>
        {open ? <ChevronUp className="size-5 text-muted" /> : <ChevronDown className="size-5 text-muted" />}
      </button>
      {open && (
        <div className="grid gap-6 border-t border-border p-6 lg:grid-cols-2">
          {/* 공통 요구사항 */}
          <section aria-labelledby="rep-common">
            <h3 id="rep-common" className="text-[15px] font-semibold">공고들이 공통으로 요구하는 것</h3>
            <p className="mt-0.5 text-[12px] text-muted">많이 나올수록 먼저 준비할 가치가 커요. 초록은 내 근거가 있는 공고 수예요.</p>
            <ul className="mt-4 space-y-3">
              {rep.common.map((c) => (
                <li key={c.key}>
                  <div className="flex items-center justify-between gap-2 text-[14px]">
                    <span className="font-medium">{c.label}{c.required > 0 && <Badge tone="dark" size="sm" className="ml-1.5">필수 {c.required}</Badge>}</span>
                    <span className="num text-fg-2">{rep.total}개 중 <b className="text-fg">{c.count}개</b></span>
                  </div>
                  <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                    <span className="bg-success" style={{ width: `${(c.covered / rep.total) * 100}%` }} />
                    <span className="bg-warning" style={{ width: `${((c.count - c.covered) / rep.total) * 100}%` }} />
                  </div>
                  <div className="mt-1 text-[12px] text-muted">내 근거 있음 {c.covered} · 부족 {c.count - c.covered}</div>
                </li>
              ))}
            </ul>
          </section>

          <div className="space-y-6">
            {/* 공부 우선순위 */}
            <section aria-labelledby="rep-study">
              <h3 id="rep-study" className="text-[15px] font-semibold">앞으로 가장 먼저 준비할 것 상위 5개</h3>
              <ol className="mt-3 space-y-2.5">
                {rep.study.map((s, i) => (
                  <li key={s.label} className="flex gap-3 rounded-[12px] border border-border p-3.5">
                    <span className="num flex size-7 shrink-0 items-center justify-center rounded-full bg-fg text-[13px] font-bold text-bg">{i + 1}</span>
                    <div className="min-w-0 text-[13px]"><div className="text-[14px] font-semibold">{s.label}</div><div className="mt-0.5 text-muted">{s.why}</div><div className="mt-1.5"><span className="font-semibold text-muted">준비 방법 </span>{s.how}</div></div>
                  </li>
                ))}
                {!rep.study.length && <li className="text-[13px] text-muted">저장한 공고의 요구사항을 모두 내 경험으로 뒷받침하고 있어요.</li>}
              </ol>
            </section>

            {/* 현실적인 포지션 vs 목표 포지션 */}
            <section aria-labelledby="rep-split">
              <h3 id="rep-split" className="text-[15px] font-semibold">지금 지원할 곳 vs 준비해서 도전할 곳</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {([["지금 지원 가능", rep.now, "success"], ["1~2년 준비 후 도전", rep.later, "warning"]] as const).map(([t, list, tone]) => (
                  <div key={t} className={cn("rounded-[12px] p-4", tone === "success" ? "bg-success-surface/50" : "bg-warning-surface/50")}>
                    <div className={cn("text-[13px] font-semibold", tone === "success" ? "text-success" : "text-warning")}>{t} · {list.length}개</div>
                    <ul className="mt-2 space-y-1.5">
                      {list.map((p) => <li key={p.id}><button type="button" onClick={() => openRec(p.rec, "match")} className="w-full text-left text-[13px] hover:underline"><span className="font-medium">{p.label}</span> <span className="num text-muted">· 준비도 {p.score}</span></button></li>)}
                      {!list.length && <li className="text-[13px] text-muted">없어요</li>}
                    </ul>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[12px] text-muted">공고를 누르면 그 공고의 나와의 적합도가 열려요.</p>
            </section>
          </div>
        </div>
      )}
    </Card>
  );
}
