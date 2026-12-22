"use client";
/**
 * 시그 데모 'AI 실제 실행' 안의 진행 과정 (다라 12/18, 강의 S4-2). 고른 실행의 기록을 오는 대로 한 줄씩 보여 준다.
 * - 사건 보내기와 승인·거절은 backend-panel이 한다. 승인하면 같은 seq 다음부터 이어 받는다(decided → finished).
 * - 새로고침해도 기록은 서버 DB에 있어서 같은 seq·같은 줄이 다시 나온다.
 * 기록에는 이름·개수·출처 이름만 있다(경력 문장·결과물 본문은 서버가 넣지 않는다).
 */
import * as React from "react";
import { Activity, CheckCircle2, CircleDot, Flag, Hand, ListTodo, Play, Search, Users } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { SIGNAL_REASONS } from "@/features/agent/signals";
import { DECISION_LABEL, exampleTitle } from "@/features/backend/demo-events";
import type { SessionKind } from "@/features/backend/client";
import { followRun, type RunLogEvent } from "@/features/backend/stream";
import { cn } from "@/lib/utils";

const ICON: Record<string, React.ElementType> = {
  started: Play, step: CircleDot, evidence: Search, plan: ListTodo, teammate: Users,
  decision: Flag, approval_waiting: Hand, decided: CheckCircle2, finished: CheckCircle2,
};

const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

/** 기록 한 줄을 사람이 읽는 문장으로 */
export function describe(e: RunLogEvent): { title: string; detail?: string; chips?: string[]; tone?: "primary" | "warning" | "success" | "error" } {
  const d = e.data;
  switch (e.type) {
    case "started": return { title: `실행 시작 · ${exampleTitle(String(d.event_id ?? ""))}` };
    case "step": return { title: `${d.label ?? d.node} 단계 끝` };
    case "evidence": return {
      title: `근거 ${d.count ?? 0}개 찾음`,
      detail: `요구사항 ${d.found ?? 0}/${d.requirements ?? 0}개에 근거${Number(d.missing) ? ` · 근거 없는 요구사항 ${d.missing}개` : ""}`,
      chips: list(d.refs),
    };
    case "plan": return { title: "Deep Agents 조정자가 계획을 세움", chips: list(d.todos) };
    case "teammate": return { title: `팀원 ${d.name}에게 맡김`, detail: d.task ? String(d.task) : undefined };
    case "decision": {
      const code = String(d.reason_code ?? "");
      return { title: `판단 · ${DECISION_LABEL[String(d.action)] ?? d.action}`, detail: SIGNAL_REASONS[code]?.text, tone: d.action === "ACTION" ? "primary" : d.action === "HOLD" ? "warning" : undefined };
    }
    case "approval_waiting": return { title: "승인 대기", detail: "사용자가 승인해야 보내요.", tone: "warning" };
    case "decided": return { title: d.approved ? "사용자가 승인함" : "사용자가 거절함", tone: d.approved ? "success" : undefined };
    case "finished": return { title: `끝 · ${d.status}`, detail: d.reason ? String(d.reason) : undefined, tone: d.status === "실패" ? "error" : "success" };
    default: return { title: e.type };
  }
}

const time = (at?: string) => (at ? new Date(at).toTimeString().slice(0, 8) : ""); // 15:49:36

/** 실행마다 새로 그린다(key={runId}). status가 끝으로 바뀌면 받던 곳 다음부터 이어 받는다. */
export function RunTimeline({ runId, status, session }: { runId: string; status: string; session?: SessionKind }) {
  const [rows, setRows] = React.useState<RunLogEvent[]>([]);
  const [live, setLive] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const seq = React.useRef(0);
  const over = !["처리 중", "승인 대기", "승인 처리 중"].includes(status);

  React.useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLive(true);
      setFailed(false);
      try {
        await followRun(runId, (e) => { seq.current = e.seq; setRows((r) => [...r, e]); }, { after: seq.current, signal: ctrl.signal, session });
      } catch {
        if (!ctrl.signal.aborted) setFailed(true);
      } finally {
        if (!ctrl.signal.aborted) setLive(false);
      }
    }, 0);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [runId, over, session]);

  return (
    <div>
      <div className="flex items-center gap-2 text-[13px] font-semibold">
        <Activity className="size-4 text-primary" />진행 과정
        {live && <Badge tone="primary" size="sm"><span className="mr-1 inline-block size-1.5 animate-pulse rounded-full bg-primary" />받는 중</Badge>}
      </div>
      {rows.length === 0 ? (
        <p className="mt-2 text-[12px] text-muted">{failed ? "진행 과정을 받지 못했어요." : live ? "첫 기록을 기다리는 중…" : "기록이 없어요."}</p>
      ) : (
        <ol className="relative mt-3 ml-2 space-y-3 border-l border-border pl-5" aria-label="진행 기록" aria-live="polite">
          {rows.map((e) => {
            const v = describe(e);
            const Icon = ICON[e.type] ?? CircleDot;
            return (
              <li key={e.seq} className="relative">
                <span className={cn("absolute -left-[29px] top-0.5 flex size-[18px] items-center justify-center rounded-full border border-border bg-bg",
                  v.tone === "primary" && "border-primary text-primary", v.tone === "warning" && "border-warning text-warning",
                  v.tone === "success" && "border-success text-success", v.tone === "error" && "border-error text-error")}>
                  <Icon className="size-3" />
                </span>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-[13px] font-medium">{v.title}</span>
                  <span className="text-[11px] tabular-nums text-muted">#{e.seq} · {time(e.at)}</span>
                </div>
                {v.detail && <p className="mt-0.5 text-[12px] text-fg-2">{v.detail}</p>}
                {v.chips && v.chips.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">{v.chips.map((c) => <Badge key={c} tone="neutral" size="sm" className="max-w-full truncate">{c}</Badge>)}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
