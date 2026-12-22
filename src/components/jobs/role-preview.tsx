"use client";
/**
 * 입사 후 미리보기: AI가 이 공고를 읽고 쓴 예상 시나리오. AI를 못 쓰면 직무 유형별로 준비한 글(ROLE_INSIGHT)을 보여 준다.
 * 나의 하루 → 실제로 해결하게 될 문제 → 커리어 성장 → 확장할 수 있는 직무
 */
import * as React from "react";
import { ArrowDown, ArrowRight, Briefcase, Info, MessageCircle, Moon, Sun } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { fillCo, type RoleInsight } from "@/mocks/role-insight";

export type DayPreview = Pick<RoleInsight, "essence" | "day" | "problem">;
export type CareerPreview = Pick<RoleInsight, "growth" | "tracks" | "take">;

/** 입사 후 나의 하루: 오전·오후로 나눠 시간순으로 */
export function MyDay({ ins }: { ins: DayPreview }) {
  return (
    <div className="space-y-4">
      <p className="rounded-[12px] bg-primary-surface/50 px-5 py-4 text-[15px] leading-relaxed text-fg">{ins.essence}</p>
      {/* 오전 · 오후를 두 열로 나란히: 하루가 한 화면에 들어오게 */}
      <div className="grid gap-4 lg:grid-cols-2">
      {ins.day.map((p) => (
        <Card key={p.period} className="p-5">
          <div className="flex items-center gap-2 text-[16px] font-semibold">
            {p.period === "오전" ? <Sun className="size-[18px] text-warning" aria-hidden /> : <Moon className="size-[18px] text-primary" aria-hidden />}
            {p.period} <span className="font-normal text-fg-2">— {p.theme}</span>
          </div>
          <ol className="mt-4 space-y-5">
            {p.items.map((it) => (
              <li key={`${it.time}-${it.title}`} className="grid grid-cols-[50px_1fr] gap-3">
                <div className="num pt-0.5 text-[14px] font-semibold text-primary">{it.time}</div>
                <div className="min-w-0 border-l border-border pl-3.5">
                  <div className="text-[15px] font-semibold">{it.title}</div>
                  {it.scene && <p className="mt-1.5 rounded-[8px] bg-surface-2 px-3 py-2 text-[13px] leading-relaxed text-fg-2">{it.scene}</p>}
                  <ul className="mt-2 space-y-1">
                    {it.bullets.map((b) => <li key={b} className="flex gap-2 text-[13.5px] leading-relaxed"><span className="mt-[9px] size-1 shrink-0 rounded-full bg-fg-2" aria-hidden />{b}</li>)}
                  </ul>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      ))}
      </div>
    </div>
  );
}

function Flow({ tone, label, steps, value, metric }: { tone: "before" | "after"; label: string; steps: string[]; value: string; metric: string }) {
  return (
    <Card className={cn("flex flex-col p-5", tone === "after" && "border-primary/40 bg-primary-surface/30")}>
      <div className={cn("text-[12px] font-semibold tracking-wide", tone === "after" ? "text-primary" : "text-muted")}>{label}</div>
      <ol className="mt-3 flex-1 space-y-1">
        {steps.map((s, i) => (
          <li key={`${i}-${s}`}>
            <div className={cn("rounded-[10px] border px-3.5 py-2.5 text-[14px]", tone === "after" ? "border-primary/25 bg-surface" : "border-border bg-surface-2/60")}>{s}</div>
            {i < steps.length - 1 && <ArrowDown className="mx-auto my-0.5 size-3.5 text-muted" aria-hidden />}
          </li>
        ))}
      </ol>
      <div className="mt-4 border-t border-border pt-3">
        <div className={cn("num text-[28px] leading-none font-bold tracking-tight", tone === "after" && "text-primary")}>{value}</div>
        <div className="mt-1 text-[12px] text-muted">{metric}</div>
      </div>
    </Card>
  );
}

/** 내가 실제로 해결하게 될 문제: AS-IS → TO-BE */
export function SolveProblem({ ins }: { ins: DayPreview }) {
  const pr = ins.problem;
  return (
    <div>
      <p className="text-[15px] leading-relaxed">{pr.setup}</p>
      <div className="mt-4 grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
        <Flow tone="before" label="AS-IS · 개선 전" steps={pr.asIs} value={pr.asIsValue} metric={pr.metric} />
        <div className="flex items-center justify-center"><ArrowRight className="size-5 rotate-90 text-primary md:rotate-0" aria-hidden /></div>
        <Flow tone="after" label="TO-BE · 개선 후" steps={pr.toBe} value={pr.toBeValue} metric={pr.metric} />
      </div>
      <p className="mt-2 text-[12px] text-muted">이해를 돕기 위한 가상의 개선 사례와 수치예요.</p>
      <p className="mt-4 text-[15px] leading-relaxed font-medium">{pr.takeaway}</p>
    </div>
  );
}

/** 입사 후 나의 커리어 성장: 1년 · 3년 · 5년 · 10년 */
export function CareerGrowth({ ins, companyName }: { ins: CareerPreview; companyName: string }) {
  const g = ins.growth;
  return (
    <ol className="relative grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {g.map((s, i) => (
        <li key={s.when}>
          <Card className="flex h-full flex-col p-5">
            <div className="flex items-center gap-2">
              <span className={cn("num flex size-7 items-center justify-center rounded-full text-[12px] font-bold", i === 0 ? "bg-primary text-white" : "bg-primary-surface text-primary")}>{i + 1}</span>
              <span className="text-[13px] font-semibold text-primary">{s.when}</span>
            </div>
            <div className="mt-3 text-[16px] leading-snug font-semibold">{s.title}</div>
            <ul className="mt-3 flex-1 space-y-1.5">
              {s.bullets.map((b) => <li key={b} className="flex gap-2 text-[13px] leading-relaxed text-fg-2"><span className="mt-[8px] size-1 shrink-0 rounded-full bg-fg-2" aria-hidden />{fillCo(b, companyName)}</li>)}
            </ul>
            <p className="mt-4 rounded-[10px] bg-surface-2 px-3 py-2.5 text-[13px] leading-relaxed font-medium">{s.persona}</p>
          </Card>
        </li>
      ))}
    </ol>
  );
}

/** 향후 확장할 수 있는 직무 + AI 매니저의 한마디 + 안내 */
export function CareerTracks({ ins, companyName }: { ins: CareerPreview; companyName: string }) {
  const { tracks, take } = ins;
  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex shrink-0 items-center gap-2 rounded-[12px] bg-fg px-4 py-3 text-[14px] font-semibold text-bg lg:w-[220px]">
            <Briefcase className="size-4 shrink-0" aria-hidden />{tracks.start}
          </div>
          <ArrowRight className="hidden size-5 shrink-0 text-muted lg:block" aria-hidden />
          <ul className="grid flex-1 gap-2">
            {tracks.routes.map((r) => (
              <li key={r.role} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[12px] border border-border px-4 py-3">
                <div className="min-w-[180px]"><div className="text-[15px] font-semibold">{r.role}</div><div className="text-[12px] text-muted">{r.focus}</div></div>
                <ArrowRight className="size-4 text-muted" aria-hidden />
                <div className="text-[15px] font-semibold text-primary">{r.top}</div>
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <Card className="p-5 sm:p-6">
        <div className="flex items-center gap-2 text-[14px] font-semibold"><MessageCircle className="size-4 text-primary" aria-hidden />AI 매니저의 한마디</div>
        <div className="mt-3 space-y-2 text-[15px] leading-relaxed">
          <p>{take.charm}</p>
          <p>{take.aim}</p>
          <p className="rounded-[10px] bg-warning-surface/60 px-3.5 py-2.5 text-[14px]">{take.check}</p>
        </div>
      </Card>
      <p className="flex gap-2 text-[12px] leading-relaxed text-muted"><Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />위의 일과와 성장 경로는 채용 공고를 바탕으로 구성한 예상 시나리오이며, {companyName} 내부의 실제 업무 일정이나 승진 체계를 확인한 것은 아니에요.</p>
    </div>
  );
}

