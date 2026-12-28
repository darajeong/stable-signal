"use client";
/**
 * 시그 레이더의 '실제 백엔드' 칸 (노션 12/17 다라 '화면 연결'·'실행 기록 화면').
 * 화면에는 사건 번호와 ACTION·SILENT·HOLD 대신 쉬운 이름을 쓴다. 번호는 펼친 상세에만 둔다.
 * - PendingRuns(승인 대기): 백엔드 승인 대기 실행을 승인·거절 (POST /runs/{id}/decision)
 * - BackendInbox(전체 처리 기록): 실행 기록. 열면 팀장의 계획·위임(/plan.json), /work/requirements.md, /work/matching.json, 적합도, LangSmith Trace 링크
 * 백엔드가 꺼져 있으면 한 줄 안내만 보인다.
 */
import * as React from "react";
import { ArrowRight, CheckCircle2, ChevronDown, Circle, CircleDot, ExternalLink, Loader2, Server, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card, Empty } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";
import { Button } from "@/components/ui/button";
import { REASONS } from "@/features/agent/engine";
import { DECISION_SHORT } from "@/features/backend/demo-events";
import { runTitle } from "@/features/backend/real-postings";
import { useMe } from "@/stores/data";
import { BackendError, type BackendRun, type BackendState } from "@/features/backend/client";
import { traceUrl, useAccountId, useBackendState } from "@/features/backend/use-backend";
import { cn, fromNow } from "@/lib/utils";

const ACTION_TONE = { ACTION: "success", SILENT: "neutral", HOLD: "warning" } as const;

function statusTone(status: string) {
  if (status === "발송됨" || status === "완료") return "success" as const;
  if (status === "승인 대기") return "primary" as const;
  if (status === "실패" || status === "거절" || status === "무효") return "error" as const;
  return "outline" as const;
}

export const waitingRuns = (state: BackendState | null) => state?.runs.filter((run) => run.status === "승인 대기") ?? [];

/** 서버가 준비하고 승인을 기다리는 결과물. alone: 아래에 다른 요청 목록이 없어서, 없으면 없다고 알려야 한다 */
export function PendingRuns({ backend, alone }: { backend: ReturnType<typeof useBackendState>; alone: boolean }) {
  const { state, error, waking, loading, decide } = backend;
  const accountId = useAccountId();
  const pending = waitingRuns(state);
  const [busy, setBusy] = React.useState<string | null>(null);

  const onDecide = async (run: BackendRun, approved: boolean) => {
    setBusy(run.id);
    try {
      const next = await decide(run.id, approved);
      if (next.status === "발송됨") toast.success("승인했어요. 전체 처리 기록에 남겼어요(실제 발송 없음).");
      else if (next.status === "거절") toast.message("거절했어요. 발송하지 않아요.");
      else toast.warning(`처리되지 않았어요: ${next.status}`, { description: next.result.outcome_reason });
    } catch (e) {
      toast.error("처리하지 못했어요.", { description: e instanceof BackendError ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  if (state && !loading && pending.length > 0) return (
    <Card className="mb-5 p-4">
      {!accountId && <div className="mb-3"><Header count={pending.length} /></div>}
      <ul className="space-y-2">
        {pending.map((run) => (
          <li key={run.id} className="rounded-[10px] border border-border p-3">
            <RunLine run={run} title={runTitle(state, run)} />
            {run.result.draft && <div className="mt-1 text-[12px] text-fg-2">{run.result.draft.subject} → {run.result.draft.recipient || "받는 곳 없음"}</div>}
            <div className="mt-2 flex gap-2">
              <Button size="xs" onClick={() => onDecide(run, true)} loading={busy === run.id} disabled={!!busy}><CheckCircle2 />승인하기</Button>
              <Button size="xs" variant="secondary" onClick={() => onDecide(run, false)} disabled={!!busy}><XCircle />거절</Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
  if (!alone) return null;
  if (loading || waking) return <Card className="p-5"><p role="status" className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-3.5 animate-spin" />{waking ? "서버 깨우는 중… (1분쯤 걸려요)" : "불러오는 중…"}</p></Card>;
  if (error || !state) return <Card className="p-5"><p className="text-[13px] text-warning">승인을 기다리는 일을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p></Card>;
  return <Card><Empty icon={<Sig size={60} mood="calm" />} title="승인을 기다리는 일이 없어요." desc="지원 현황에서 서류 합격이나 처우 협의로 옮기면, 시그가 준비한 자료를 여기에서 확인하고 승인해요." /></Card>;
}

function Header({ count }: { count?: number }) {
  const accountId = useAccountId();
  const { user } = useMe();
  return (
    <div className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
      <Server className="size-4 text-primary" />AI 실제 실행
      <Badge tone="outline" size="sm">{accountId ? "내 계정" : `가상 사용자 ${user.name}`}</Badge>
      {count !== undefined && <Badge tone="neutral" size="sm">{count}건</Badge>}
    </div>
  );
}

const FEW = 5;

/** 전체 처리 기록의 실제 실행 기록. alone: 아래에 다른 기록이 없어서, 없으면 없다고 알려야 한다 */
export function BackendInbox({ backend, alone }: { backend: ReturnType<typeof useBackendState>; alone: boolean }) {
  const { state, error, waking, loading } = backend;
  const accountId = useAccountId();
  const [all, setAll] = React.useState(false);
  if (loading || waking) {
    return <Card className="mb-5 p-4">{!accountId && <Header />}<p className="mt-2 flex items-center gap-2 text-[12px] text-muted"><Loader2 className="size-3.5 animate-spin" />{waking ? "서버 깨우는 중… (1분쯤 걸려요)" : "불러오는 중…"}</p></Card>;
  }
  if (error || !state) {
    if (accountId) return <Card className="mb-5 p-5"><p className="text-[13px] text-warning">처리 기록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p></Card>;
    return <Card className="mb-5 p-4"><Header /><p className="mt-2 text-[12px] text-muted">서버에 연결하지 못했어요. 아래 예시는 그대로 볼 수 있어요. ({error})</p></Card>;
  }

  if (accountId && !state.runs.length) return alone ? <Card><Empty icon={<Sig size={60} mood="calm" />} title="아직 처리한 기록이 없어요." desc="공고 검색에서 공고의 변경 알림을 켜면, 시그가 다시 읽고 판단한 것이 여기에 남아요." /></Card> : null;

  return (
    <Card className="mb-5 p-4">
      {!accountId && <div className={state.runs.length ? "mb-3" : undefined}><Header count={state.runs.length} /></div>}
      {state.runs.length === 0 ? <p className="mt-2 text-[12px] text-muted">아직 실제 실행 기록이 없어요.</p> : (
        <ul className="space-y-2">{(all ? state.runs : state.runs.slice(0, FEW)).map((run) => <ActivityRow key={run.id} run={run} state={state} />)}</ul>
      )}
      {state.runs.length > FEW && <Button size="sm" variant="ghost" className="mt-2 w-full" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "접기" : `${state.runs.length - FEW}개 더 보기`}</Button>}
    </Card>
  );
}

/** 정보 누락은 무엇이 빠졌는지(마감·요건)를 서버가 적어 주므로 그 말을 쓴다. 화면 엔진의 문구는 제출 서류 누락용이다. */
const lineReason = (code: string, reason: string) => code === "MISSING_REQUIRED_INFO" ? reason : REASONS[code]?.text ?? reason;

function RunLine({ run, title }: { run: BackendRun; title: string }) {
  const d = run.result.decision;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13px]">
      <span className="font-semibold">{title}</span>
      <Badge tone={statusTone(run.status)} size="sm">{run.status === "처리 중" && <Loader2 className="animate-spin" />}{run.status}</Badge>
      {d && <Badge tone={ACTION_TONE[d.action]} size="sm">{DECISION_SHORT[d.action]}</Badge>}
      {d && <span className="text-[12px] text-muted">{lineReason(d.reason_code, d.reason)}</span>}
      <span className="ml-auto text-[12px] text-muted">{fromNow(run.created_at)}</span>
    </div>
  );
}

function ActivityRow({ run, state }: { run: BackendRun; state: BackendState }) {
  const [open, setOpen] = React.useState(false);
  const files = run.result.draft?.files ?? {};
  const requirements = files["/work/requirements.md"];
  const agentMatching = files["/work/matching.json"];
  const plan = readPlan(files["/plan.json"]);
  const matching = run.result.matching;
  const trace = traceUrl(state, run);
  return (
    <li className="rounded-[10px] border border-border">
      <button className="flex w-full items-center gap-2 p-3 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <div className="min-w-0 flex-1"><RunLine run={run} title={runTitle(state, run)} /></div>
        <ChevronDown className={cn("size-4 shrink-0 text-muted transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-border p-3 text-[12px]">
          {run.result.draft && <div className="text-fg-2">{run.result.draft.subject} → {run.result.draft.recipient || "받는 곳 없음"}</div>}
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-muted">{run.event_id} · 실행 ID {run.id}</span>
            {trace
              ? <a href={trace} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">LangSmith Trace 열기 <ExternalLink className="size-3" /></a>
              : <span className="text-muted">LangSmith에서 실행 이름 <code>{run.event_id} {run.user_id}</code>로 찾을 수 있어요 (backend/.env의 LANGSMITH_PROJECT_URL을 넣으면 바로 열려요)</span>}
          </div>
          {plan && <PlanBlock plan={plan} />}
          {plan?.checks && <CheckBlock checks={plan.checks} />}
          {matching && (
            <div>
              <div className="mb-1 font-semibold">적합도 {matching.fit.score}점 · 필수 {matching.fit.required[0]}/{matching.fit.required[1]} · 우대 {matching.fit.preferred[0]}/{matching.fit.preferred[1]}</div>
              {matching.top_projects.length > 0 && <div className="text-fg-2">앞에 둘 프로젝트: {matching.top_projects.map((p) => `${p.title} (${p.project})`).join(" · ")}</div>}
            </div>
          )}
          <FileBlock name="job_requirements.md (posting-analyst)" text={requirements} empty={run.result.draft?.made_by === "template" ? "모델 없이 만든 임시 초안이라 팀원 파일이 없어요." : "이 실행에는 파일이 없어요."} />
          <FileBlock name="matching.json (career-matcher)" text={agentMatching ?? (matching ? JSON.stringify(matching, null, 2) : undefined)} note={agentMatching ? undefined : "모델 없이 계산한 적합도"} />
          {run.result.error && <div className="text-error">{run.result.error}</div>}
        </div>
      )}
    </li>
  );
}

interface Plan {
  todos: { content: string; status: string }[];
  plan_updates: number;
  delegations: { to: string; task: string }[];
  checks?: Checks;
}

/** 서버 결과물 검사(backend/app/steps/draft_check.py). 작성자가 쓴 뒤 문장마다 출처 문단과 대조하고, 문제가 있으면 고친다(최대 2번) */
interface Found {
  unknown_refs: string[];
  no_refs?: boolean;
  leaks: string[];
  missed_changes: string[];
  weak: { sentence: string; problem: string }[];
  understated?: { sentence: string; refs: string[] }[];
}
interface Checks {
  changes?: string[];
  first?: Found;
  repaired?: boolean;
  rounds?: number;
  worse?: number;
  repair_rejected?: string;
  after?: Found;
  error?: string;
}

function readPlan(text?: string): Plan | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as Plan;
  } catch {
    return null;
  }
}

const ROLE_NAME: Record<string, string> = {
  "posting-analyst": "공고 분석가",
  "career-matcher": "경력 대조가",
  writer: "작성자",
};

/** 팀장이 write_todos로 세운 계획과 task로 맡긴 순서. LangSmith를 열지 않아도 Deep Agents 흐름이 보인다 */
function PlanBlock({ plan }: { plan: Plan }) {
  const done = plan.todos.filter((t) => t.status === "completed").length;
  return (
    <div className="rounded-[8px] border border-border bg-surface-2 p-2.5">
      <div className="mb-1.5 font-semibold">
        팀장의 계획 <span className="font-normal text-muted">· write_todos {plan.plan_updates}번 갱신 · {done}/{plan.todos.length} 완료</span>
      </div>
      {plan.todos.length > 0 ? (
        <ol className="space-y-1">
          {plan.todos.map((t, i) => (
            <li key={i} className="flex items-start gap-1.5">
              {t.status === "completed" ? <CheckCircle2 className="mt-px size-3.5 shrink-0 text-success" /> : t.status === "in_progress" ? <CircleDot className="mt-px size-3.5 shrink-0 text-primary" /> : <Circle className="mt-px size-3.5 shrink-0 text-muted" />}
              <span className={cn(t.status === "completed" && "text-fg-2")}>{t.content}</span>
            </li>
          ))}
        </ol>
      ) : <div className="text-muted">이 실행은 계획 도구를 쓰기 전에 만들어졌어요.</div>}
      {plan.delegations.length > 0 && (
        <div className="mt-2">
          <div className="mb-1 font-semibold">팀원에게 맡긴 순서 (task)</div>
          <div className="flex flex-wrap items-center gap-1">
            {plan.delegations.map((d, i) => (
              <React.Fragment key={i}>
                {i > 0 && <ArrowRight className="size-3 text-muted" />}
                <Badge title={d.task}>{ROLE_NAME[d.to] ?? d.to}</Badge>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function count(found?: Found): string {
  if (!found) return "";
  const parts = [
    found.weak.length && `근거가 약한 문장 ${found.weak.length}`,
    found.understated?.length && `있는 경력을 없다고 한 문장 ${found.understated.length}`,
    found.unknown_refs.length && `없는 출처 ${found.unknown_refs.length}`,
    found.no_refs && "경력 출처 없음",
    found.leaks.length && `내부 파일 이름 ${found.leaks.length}`,
    found.missed_changes.length && `빠진 공고 변경점 ${found.missed_changes.length}`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "문제 없음";
}

/** 서버 검사 기록: 처음 찾은 문제 → 고친 뒤 남은 문제. 남은 문장은 승인 전에 직접 확인한다 */
function CheckBlock({ checks }: { checks: Checks }) {
  const left = checks.after ?? checks.first;
  return (
    <div className="rounded-[8px] border border-border bg-surface-2 p-2.5">
      <div className="mb-1 font-semibold">서버 검사 <span className="font-normal text-muted">· 작성 뒤 문장마다 출처 문단과 대조</span></div>
      {checks.error ? <div className="text-muted">{checks.error}</div> : (
        <>
          <div>처음: {count(checks.first)}</div>
          {checks.repaired && <div>작성자가 고친 뒤({checks.rounds ?? 1}번): {count(checks.after)}</div>}
          {!!checks.worse && <div className="text-muted">고친 글이 더 나빠서 버린 횟수 {checks.worse}</div>}
          {checks.repair_rejected && <div className="text-muted">{checks.repair_rejected}</div>}
          {checks.changes && checks.changes.length > 0 && <div className="mt-1 text-fg-2">공고 변경점(규칙으로 비교): {checks.changes.join(" / ")}</div>}
          {left && (left.weak.length > 0 || (left.understated?.length ?? 0) > 0) && (
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-fg-2">
              {left.weak.map((w, i) => <li key={i}><Badge size="sm" tone="outline">{w.problem || "확인 필요"}</Badge> {w.sentence}</li>)}
              {(left.understated ?? []).map((u, i) => <li key={`u${i}`}><Badge size="sm" tone="outline">있는 경력</Badge> {u.sentence} ({u.refs.join(", ")})</li>)}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function FileBlock({ name, text, empty, note }: { name: string; text?: string; empty?: string; note?: string }) {
  return (
    <div>
      <div className="mb-1 font-semibold">{name}{note && <span className="ml-1 font-normal text-muted">· {note}</span>}</div>
      {text ? <pre className="max-h-[220px] overflow-auto rounded-[8px] border border-border bg-surface-2 p-2 font-mono text-[11px] whitespace-pre-wrap scroll-thin">{text}</pre> : <div className="text-muted">{empty ?? "없음"}</div>}
    </div>
  );
}
