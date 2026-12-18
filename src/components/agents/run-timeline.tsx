"use client";
/**
 * 지원 건 화면 '실시간 진행' 탭 (다라 12/18, 강의 S4-2). 실제 백엔드 실행의 진행 기록을 오는 대로 한 줄씩 보여 준다.
 * - 예제 사건을 여기서 바로 보내면 시작부터 끝까지 실시간으로 쌓인다. 지난 실행을 고르면 기록을 처음부터 다시 받는다.
 * - 승인 대기에서 멈추고, 여기서 승인·거절하면 같은 seq 다음부터 이어 받는다(decided → finished).
 * - 새로고침해도 기록은 서버 DB에 있어서 같은 seq·같은 줄이 다시 나온다.
 * 기록에는 이름·개수·출처 이름만 있다(경력 문장·결과물 본문은 서버가 넣지 않는다).
 */
import * as React from "react";
import { Activity, Bot, CheckCircle2, CircleDot, Flag, Hand, ListTodo, Play, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty, NativeSelect } from "@/components/ui/primitives";
import { SIGNAL_REASONS } from "@/features/agent/signals";
import { sendEvent } from "@/features/backend/client";
import { followRun, type RunLogEvent } from "@/features/backend/stream";
import { useBackendState } from "@/features/backend/use-backend";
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
    case "started": return { title: `실행 시작 · ${d.event_id ?? ""}`, detail: d.event_type ? String(d.event_type) : undefined };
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
      return { title: `판단: ${d.action} · ${code}`, detail: SIGNAL_REASONS[code]?.text, tone: d.action === "ACTION" ? "primary" : d.action === "HOLD" ? "warning" : undefined };
    }
    case "approval_waiting": return { title: "승인 대기", detail: "사용자가 승인해야 보내요.", tone: "warning" };
    case "decided": return { title: d.approved ? "사용자가 승인함" : "사용자가 거절함", tone: d.approved ? "success" : undefined };
    case "finished": return { title: `끝 · ${d.status}`, detail: d.reason ? String(d.reason) : undefined, tone: d.status === "실패" ? "error" : "success" };
    default: return { title: e.type };
  }
}

const time = (at?: string) => (at ? new Date(at).toTimeString().slice(0, 8) : ""); // 15:49:36

export function RunTimeline() {
  const { userId, state, error, loading, refresh, decide } = useBackendState();
  const [runId, setRunId] = React.useState<string>("");
  const [eventId, setEventId] = React.useState("");
  const [rows, setRows] = React.useState<RunLogEvent[]>([]);
  const [live, setLive] = React.useState(false);
  const [ended, setEnded] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const seq = React.useRef(0);
  const abort = React.useRef<AbortController | null>(null);

  const runs = React.useMemo(() => state?.runs ?? [], [state]);
  const shown = runId || runs[0]?.id || "";
  const events = state?.events ?? [];
  const picked = eventId || events[0]?.event_id || "";

  /** after부터 'end'까지 받는다. after=0이면 처음부터 다시 그린다. */
  const follow = React.useCallback(async (id: string, after: number) => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    if (after === 0) { setRows([]); seq.current = 0; }
    setLive(true);
    setEnded(null);
    try {
      const done = await followRun(id, (e) => { seq.current = e.seq; setRows((r) => [...r, e]); }, { after, signal: ctrl.signal });
      setEnded(done.status);
      await refresh();
    } catch (e) {
      if (!ctrl.signal.aborted) toast.error("진행 기록을 받지 못했어요.", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      if (abort.current === ctrl) setLive(false);
    }
  }, [refresh]);

  React.useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => follow(shown, 0), 0); // 고른 실행의 기록을 처음부터 받는다
    return () => { clearTimeout(timer); abort.current?.abort(); };
  }, [shown, follow]);

  const start = async () => {
    setBusy(true);
    try {
      const run = await sendEvent(userId, picked);
      await refresh();
      setRunId(run.id); // 위 effect가 새 실행을 처음부터 따라간다
    } catch (e) {
      toast.error("사건을 보내지 못했어요.", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const answer = async (approved: boolean) => {
    setBusy(true);
    try {
      await decide(shown, approved);
      await follow(shown, seq.current); // 승인 대기 다음 줄부터 이어 받는다
    } catch (e) {
      toast.error("처리하지 못했어요.", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Card className="p-6 text-[13px] text-muted">실제 백엔드에 연결하는 중…</Card>;
  if (error || !state) return <Empty icon={<Activity />} title="실제 백엔드에 연결하지 못했어요" desc={error ?? "백엔드가 켜져 있는지 확인해 주세요."} />;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Activity className="size-4 text-primary" />
        <span className="text-[15px] font-semibold">실시간 진행</span>
        <Badge tone="outline" size="sm">실제 백엔드 · {userId.length > 8 ? "내 계정" : userId}</Badge>
        {live && <Badge tone="primary" size="sm"><span className="mr-1 inline-block size-1.5 animate-pulse rounded-full bg-primary" />받는 중</Badge>}
        {!live && ended && <Badge tone={ended === "승인 대기" ? "warning" : "neutral"} size="sm">{ended}</Badge>}
      </div>
      <p className="mt-1 text-[12px] text-muted">에이전트가 일하는 단계를 서버가 보내는 대로 한 줄씩 보여 줘요(SSE). 목업 공고와 별개로 예제 공고 사건을 실제로 처리해요.</p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <NativeSelect aria-label="보낼 예제 사건" value={picked} onChange={(e) => setEventId(e.target.value)} className="h-9 w-auto min-w-[200px] text-[13px]">
          {events.map((e) => <option key={e.event_id} value={e.event_id}>{e.event_id}</option>)}
        </NativeSelect>
        <Button size="sm" onClick={start} loading={busy && !live} disabled={!picked || busy || live}><Bot />이 사건 보내고 보기</Button>
        <span className="text-[12px] text-muted">체험 {state.runs_used}/{state.run_limit}회</span>
        {runs.length > 0 && (
          <NativeSelect aria-label="지난 실행" value={shown} onChange={(e) => setRunId(e.target.value)} className="ml-auto h-9 w-auto min-w-[220px] text-[13px]">
            {runs.map((r) => <option key={r.id} value={r.id}>{r.event_id} · {r.status}</option>)}
          </NativeSelect>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 text-center text-[13px] text-muted">{live ? "첫 기록을 기다리는 중…" : runs.length ? "기록이 없어요." : "아직 실행이 없어요. 위에서 사건을 보내 보세요."}</p>
      ) : (
        <ol className="relative mt-5 space-y-3 border-l border-border pl-5" aria-label="진행 기록" aria-live="polite">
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

      {!live && ended === "승인 대기" && (
        <div className="mt-5 flex flex-wrap items-center gap-2 rounded-[12px] bg-warning-surface p-3">
          <span className="text-[13px]">승인하면 여기서 이어서 보여 줘요.</span>
          <Button size="sm" className="ml-auto" onClick={() => answer(true)} disabled={busy}>승인</Button>
          <Button size="sm" variant="secondary" onClick={() => answer(false)} disabled={busy}>거절</Button>
        </div>
      )}
    </Card>
  );
}
