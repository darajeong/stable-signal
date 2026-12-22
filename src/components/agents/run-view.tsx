"use client";
import * as React from "react";
import { Check, ChevronDown, CircleSlash, FileCode2, Loader2, RotateCcw, Square, Wrench, Clock, Database } from "lucide-react";
import type { AgentRun, AgentStep } from "@/types";
import { Badge, SimBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { cn, fmtDateTime } from "@/lib/utils";
import { DECISION_COPY } from "@/features/agent/engine";

export const decisionTone = { ACTION: "primary", SILENT: "neutral", HOLD: "warning" } as const;

export function DecisionBadge({ d, code }: { d: AgentRun["decision"]; code?: string }) {
  return <Badge tone={decisionTone[d]} size="sm" title={code}>{DECISION_COPY[d]}</Badge>;
}

function StepRow({ s, state, index, live }: { s: AgentStep; state: AgentStep["status"]; index: number; live: boolean }) {
  const [open, setOpen] = React.useState(false);
  const icon = state === "완료" ? <Check className="size-3.5" /> : state === "진행 중" ? <Loader2 className="size-3.5 animate-spin" /> : state === "취소" ? <CircleSlash className="size-3.5" /> : <span className="num text-[11px]">{index + 1}</span>;
  const label = state === "완료" ? s.doneLabel : state === "진행 중" ? `${s.label} 중…` : s.label;
  return (
    <li className="relative pl-9">
      <span className={cn("absolute top-0.5 left-0 flex size-6 items-center justify-center rounded-full border", state === "완료" ? "border-success bg-success-surface text-success" : state === "진행 중" ? "border-primary bg-primary-surface text-primary" : state === "취소" ? "border-border bg-surface-2 text-muted" : "border-border bg-surface text-muted")}>{icon}</span>
      <button onClick={() => setOpen(!open)} className="flex w-full items-start gap-2 text-left" aria-expanded={open}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("text-[11px] font-semibold", state === "대기" ? "text-muted" : "text-primary")}>{state === "완료" ? "완료" : state === "진행 중" ? "분석 중" : state}</span>
            <span className={cn("text-[14px]", state === "대기" ? "text-muted" : "text-fg")}>{label}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted"><span>{s.agent}</span>{live && state === "완료" && <><span>·</span><span className="num inline-flex items-center gap-0.5"><Clock className="size-3" />{(s.durationMs / 1000).toFixed(1)}s</span></>}</div>
        </div>
        {state !== "대기" && <ChevronDown className={cn("mt-1 size-4 text-muted transition", open && "rotate-180")} />}
      </button>
      {open && state !== "대기" && (
        <div className="mt-2 space-y-2 rounded-[10px] border border-border bg-surface-2 p-3 text-[12px] animate-fade-in">
          <div><span className="inline-flex items-center gap-1 font-medium text-fg-2"><Database className="size-3" />사용 자료</span><div className="mt-1 flex flex-wrap gap-1">{s.sources.map((x) => <Badge key={x} size="sm">{x}</Badge>)}</div></div>
          <div><span className="inline-flex items-center gap-1 font-medium text-fg-2"><Wrench className="size-3" />도구 호출</span>
            <ul className="mt-1 space-y-1">{s.tools.map((t, i) => <li key={i} className="font-mono text-[11px] text-fg-2"><span className="text-primary">{t.name}</span>({t.input}) → {t.output}</li>)}</ul>
          </div>
          {s.artifact && (
            <div><span className="inline-flex items-center gap-1 font-medium text-fg-2"><FileCode2 className="size-3" />기록된 파일 · {s.artifact.name}</span>
              <pre className="mt-1 max-h-40 overflow-auto rounded-[8px] border border-border bg-surface p-2.5 font-mono text-[11px] whitespace-pre-wrap text-fg-2 scroll-thin">{s.artifact.content || "(내용 없음)"}</pre>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/** AI 에이전트 실행 과정 — live=true면 단계별 진행을 재생한다 (시뮬레이션) */
export function RunView({ run, live = false, onDone, speed = 1, className, onRetry }: { run: AgentRun; live?: boolean; onDone?: () => void; speed?: number; className?: string; onRetry?: () => void }) {
  const [idx, setIdx] = React.useState(live ? 0 : run.steps.length);
  const [cancelled, setCancelled] = React.useState(false);
  const [elapsed, setElapsed] = React.useState(0);
  const done = idx >= run.steps.length;
  const fired = React.useRef(false);
  React.useEffect(() => {
    if (!live || cancelled || done) { if (done && live && !fired.current) { fired.current = true; onDone?.(); } return; }
    const t = setTimeout(() => setIdx((i) => i + 1), Math.min(1400, run.steps[idx].durationMs * 0.45) / speed);
    return () => clearTimeout(t);
  }, [idx, live, cancelled, done, run.steps, speed, onDone]);
  React.useEffect(() => {
    if (!live || done || cancelled) return;
    const i = setInterval(() => setElapsed((e) => e + 100), 100);
    return () => clearInterval(i);
  }, [live, done, cancelled]);
  const state = (i: number): AgentStep["status"] => !live ? run.steps[i].status : cancelled && i >= idx ? (i === idx ? "취소" : "대기") : i < idx ? "완료" : i === idx ? "진행 중" : "대기";
  return (
    <div className={cn("rounded-[14px] border border-border bg-surface", className)}>
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4">
        <Sig size={36} mood={done ? (run.decision === "HOLD" ? "concerned" : "happy") : cancelled ? "calm" : "working"} animate={!done && !cancelled} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{run.title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <span className="font-mono">실행 ID {run.id}</span><span>·</span><span>{fmtDateTime(run.createdAt)}</span>
            {live && <><span>·</span><span className="num">{(elapsed / 1000).toFixed(1)}s</span></>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SimBadge label="시뮬레이션 실행 기록" />
          {done && !cancelled && <DecisionBadge d={run.decision} code={run.reasonCode} />}
          {live && !done && !cancelled && <Button variant="secondary" size="xs" onClick={() => setCancelled(true)}><Square />작업 취소</Button>}
          {(cancelled || (done && onRetry)) && <Button variant="secondary" size="xs" onClick={() => { fired.current = false; setCancelled(false); setIdx(0); setElapsed(0); onRetry?.(); }}><RotateCcw />재시도</Button>}
        </div>
      </div>
      <ol className="space-y-4 px-5 py-5 [&>li:not(:last-child)]:after:absolute [&>li:not(:last-child)]:after:top-7 [&>li:not(:last-child)]:after:bottom-[-14px] [&>li:not(:last-child)]:after:left-3 [&>li:not(:last-child)]:after:w-px [&>li:not(:last-child)]:after:bg-border">
        {run.steps.map((s, i) => <StepRow key={s.id} s={s} index={i} state={state(i)} live={live} />)}
      </ol>
      {done && !cancelled && (
        <div className="border-t border-border px-5 py-3.5 text-[13px]">
          <span className="font-medium">결과 · </span><span className="text-fg-2">{run.reason}</span>
          <span className="ml-2 font-mono text-[11px] text-muted">{run.reasonCode}{run.evidenceRetries ? ` · 근거 재검색 ${run.evidenceRetries}/2` : ""}</span>
        </div>
      )}
      {cancelled && <div className="border-t border-border px-5 py-3.5 text-[13px] text-muted">사용자가 작업을 취소했어요. 생성된 결과물은 없습니다.</div>}
    </div>
  );
}
