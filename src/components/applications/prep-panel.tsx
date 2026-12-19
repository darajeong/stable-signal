"use client";
/**
 * 지원 관리(STEP 5) 안에서 보는 준비 흐름(STEP 1~4).
 * - PrepPanel: 기업별 작업 공간 위쪽 "이 공고로 준비하기" — 단계별 현황, 다음 할 일, 단계 변경 제안
 * - PrepMeter: 지원 현황 카드·표에 붙는 4칸 준비도
 */
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Building2, Check, Compass, Mic, PenLine, Sparkles, X } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { prepFor, type Prep, type PrepKey, type PrepState } from "@/features/apply-prep";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const ICON: Record<PrepKey, typeof Compass> = { job: Compass, company: Building2, docs: PenLine, interview: Mic };
const STATE_LABEL: Record<PrepState, string> = { done: "완료", partial: "진행 중", todo: "시작 전" };

/** 4칸 준비도. 완료는 진하게, 진행 중은 반만 */
export function PrepMeter({ prep, className, label = true }: { prep: Prep; className?: string; label?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)} title={prep.steps.map((s) => `${s.title}: ${STATE_LABEL[s.state]}`).join(" · ")}>
      <span className="flex gap-0.5" aria-hidden>
        {prep.steps.map((s) => <span key={s.key} className={cn("h-1.5 w-3 rounded-full", s.state === "done" ? "bg-primary" : s.state === "partial" ? "bg-primary/35" : "bg-border")} />)}
      </span>
      {label && <span className="num text-[11px] text-muted">준비 {prep.doneCount}/4</span>}
      <span className="sr-only">{prep.steps.map((s) => `${s.title} ${STATE_LABEL[s.state]}`).join(", ")}</span>
    </span>
  );
}

export function PrepPanel({ appId, className }: { appId: string; className?: string }) {
  const { d } = useUserData();
  const move = useData((s) => s.moveApplication);
  const app = d.applications.find((a) => a.id === appId);
  const prep = React.useMemo(() => (app ? prepFor(d, app.jobId) : undefined), [d, app]);
  // '아직이에요'로 닫은 제안 (같은 제안은 이 화면에 있는 동안 다시 띄우지 않는다)
  const [dismissed, setDismissed] = React.useState<string | null>(null);
  if (!app || !prep) return null;
  const closed = app.stage === "불합격" || app.stage === "지원 철회";
  const sug = prep.suggestion;
  const sugKey = sug ? (sug.kind === "stage" ? `stage:${sug.to}` : `link:${sug.href}`) : null;
  const changeStage = (to: typeof app.stage) => {
    const r = move(app.id, to);
    if (!r) return;
    (r.decision === "ACTION" ? toast.success : toast)(`'${to}'로 바꿨어요.`, { description: r.run.reason });
  };

  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 pt-5">
        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-semibold tracking-[-0.01em]">이 공고로 준비하기</div>
          <p className="mt-0.5 text-[13px] text-fg-2">
            {closed ? "지난 지원 건이에요. 어디까지 준비했었는지 기록으로 남겨 뒀어요."
              : prep.doneCount === 4 ? "네 단계를 모두 준비했어요. 필요하면 언제든 다시 열어 다듬을 수 있어요."
              : <>공고 분석부터 면접까지 어디까지 준비했는지예요. 누르면 이 공고 기준으로 열려요.</>}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="num text-[13px] font-semibold">{prep.doneCount}<span className="text-muted">/4 준비</span></span>
          <PrepMeter prep={prep} label={false} />
        </div>
      </div>

      <ol className="grid gap-2 p-5 sm:grid-cols-2 lg:grid-cols-4" aria-label="준비 단계">
        {prep.steps.map((s, i) => {
          const Icon = ICON[s.key];
          const isNext = !closed && prep.next?.key === s.key;
          return (
            <li key={s.key} className="min-w-0">
              <Link href={s.href} aria-label={`${i + 1}단계 ${s.title}: ${STATE_LABEL[s.state]}. ${s.detail}`}
                className={cn("group flex h-full flex-col rounded-[12px] border px-3.5 py-3 transition",
                  isNext ? "border-primary/50 bg-primary-surface/40 hover:bg-primary-surface/70" : "border-border bg-surface hover:border-primary/40 hover:bg-surface-2/50")}>
                <div className="flex items-center gap-2">
                  <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                    s.state === "done" ? "bg-success text-white" : isNext ? "bg-primary text-white" : "bg-surface-2 text-muted")}>
                    {s.state === "done" ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <Icon className="size-3.5 text-muted" />
                  <span className="text-[13.5px] font-semibold">{s.title}</span>
                  <span className={cn("ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-medium",
                    isNext ? "bg-primary text-white" : s.state === "done" ? "bg-success-surface text-success" : s.state === "partial" ? "bg-warning-surface text-warning" : "bg-surface-2 text-muted")}>
                    {isNext ? "다음 할 일" : STATE_LABEL[s.state]}
                  </span>
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-fg-2">{s.detail}</p>
                {s.warn && <p className="mt-1 text-[12px] font-medium text-warning">{s.warn}</p>}
                <span className="mt-auto inline-flex items-center gap-1 pt-2 text-[12px] font-medium text-muted group-hover:text-primary">
                  {s.state === "todo" ? "시작하기" : s.state === "partial" ? "이어서 하기" : "다시 보기"}<ArrowRight className="size-3" />
                </span>
              </Link>
            </li>
          );
        })}
      </ol>

      {sug && sugKey !== dismissed && (
        <div className="flex flex-col gap-3 border-t border-border bg-primary-surface/40 px-5 py-3.5 sm:flex-row sm:items-center">
          <Sparkles className="hidden size-4 shrink-0 text-primary sm:block" />
          <p className="flex-1 text-[13px] text-fg-2">{sug.text}</p>
          <div className="flex shrink-0 items-center gap-1.5">
            {sug.kind === "stage"
              ? <Button size="xs" onClick={() => changeStage(sug.to)}>&lsquo;{sug.to}&rsquo;로 바꾸기</Button>
              : <Link href={sug.href}><Button size="xs">{sug.label}<ArrowRight /></Button></Link>}
            <Button size="xs" variant="ghost" onClick={() => setDismissed(sugKey)}><X aria-hidden />아직이에요</Button>
          </div>
        </div>
      )}
    </Card>
  );
}
