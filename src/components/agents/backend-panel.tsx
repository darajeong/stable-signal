"use client";
/**
 * /demo '실제 백엔드' 카드 (노션 12/17 다라 '사이트 → 백엔드 연결').
 * 목업 엔진 대신 파이썬 백엔드(LangGraph)로 공고 사건을 보내고, 판단·근거·결과물과 승인/거절을 보여 준다.
 * 백엔드가 꺼져 있으면 안내만 보이고, 아래 목업 시뮬레이터는 그대로 쓸 수 있다.
 * 이 카드는 늘 예제 사용자(U1~U4)만 다룬다. 로그인한 사람은 계정 세션 대신 체험용 게스트 세션("demo")으로 부른다.
 */
import * as React from "react";
import { CheckCircle2, Loader2, RotateCcw, Send, Server, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge, Callout, Card, CardHeader, Label, NativeSelect } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ALL_REASONS } from "@/features/agent/engine";
import { useData, useUserData } from "@/stores/data";
import { recordSent, useAccountId } from "@/features/backend/use-backend";
import { RunTimeline } from "@/components/agents/run-timeline";
import { DraftText } from "@/components/agents/draft-text";
import { MemoryList, RejectBox } from "@/components/agents/sig-memory";
import {
  BackendError, changeStatus, decideRun, readState, resetSession, sendEvent, slackStatus, waitRun, wakeBackend,
  type BackendRun, type BackendState, type Rejection,
} from "@/features/backend/client";

const ACTION_TONE = { ACTION: "success", SILENT: "neutral", HOLD: "warning" } as const;

/** 예제 공고의 회사. 사건 번호만으로는 어느 공고인지 알 수 없어서 고르는 칸에 같이 보여 준다 (data/jobs) */
const COMPANY: Record<string, string> = {
  "JOB-001": "무신사", "JOB-002": "카카오헬스케어", "JOB-003": "데이원컴퍼니", "JOB-004": "쏘카", "JOB-005": "쿠팡",
  "JOB-006": "쿠팡", "JOB-007": "토스", "JOB-008": "배달의민족", "JOB-009": "쏘카",
};
const eventLabel = (eventId: string) => {
  const company = COMPANY[eventId.match(/JOB-\d{3}/)?.[0] ?? ""];
  return company ? `${company} · ${eventId}` : eventId;
};

function statusTone(status: string) {
  if (status === "발송됨" || status === "완료") return "success" as const;
  if (status === "승인 대기") return "primary" as const;
  if (status === "실패" || status === "거절" || status === "무효") return "error" as const;
  return "outline" as const;
}

export function BackendPanel() {
  const accountId = useAccountId();
  // 로그인·로그아웃하면 세션이 바뀌므로 카드를 처음부터 다시 연다(앞 세션의 실행이 남아 있지 않게).
  return <Panel key={accountId ?? "guest"} loggedIn={accountId !== null} />;
}

function Panel({ loggedIn }: { loggedIn: boolean }) {
  const { user } = useUserData();
  const update = useData((s) => s.update);
  const userId = user.backendId;
  const [state, setState] = React.useState<BackendState | null>(null);
  const [eventId, setEventId] = React.useState("JOB-001-v1");
  const [run, setRun] = React.useState<BackendRun | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [slack, setSlack] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [waking, setWaking] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const [rejecting, setRejecting] = React.useState<string | null>(null); // 거절 이유를 고르는 중인 실행

  const refresh = React.useCallback(async (uid: string) => {
    try {
      const s = await readState(uid, "demo");
      setState(s);
      setError(null);
      return s;
    } catch (e) {
      setState(null);
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }, []);

  // 처음 열 때 서버부터 깨운다. 잠들어 있으면 '서버 깨우는 중'을 띄우고 깨어날 때까지 기다린다.
  React.useEffect(() => {
    let alive = true;
    wakeBackend(() => { if (alive) setWaking(true); })
      .then(() => readState(userId, "demo"))
      .then((s) => { if (alive) { setState(s); setError(null); } return slackStatus("demo"); })
      .then((s) => { if (alive) setSlack(s); })
      .catch((e) => { if (alive) { setState(null); setError(e instanceof Error ? e.message : String(e)); } })
      .finally(() => { if (alive) setWaking(false); });
    return () => { alive = false; };
  }, [userId, attempt]);

  const reconnect = () => { setError(null); setAttempt((n) => n + 1); };

  const send = async (id: string) => {
    setBusy(true);
    try {
      // 사건 5(서류 합격)는 지원 상태를 먼저 바꾼다. 이미 그 상태면 서버가 그대로 둔다.
      const ev = state?.events.find((e) => e.event_id === id);
      if (ev?.event_type === "STAGE_CHANGED" && ev.to) await changeStatus(userId, ev.job_id, ev.to, "demo");
      const started = await sendEvent(userId, id, "demo");
      setRun(started);
      const done = await waitRun(started.id, setRun, undefined, "demo");
      const d = done.result.decision;
      if (d) (d.action === "ACTION" ? toast.success : d.action === "HOLD" ? toast.warning : toast)(`${d.action} · ${d.reason_code}`, { description: d.reason });
      else if (done.status === "실패") toast.error("실행이 실패했어요.", { description: done.result.error });
      await refresh(userId);
    } catch (e) {
      if (e instanceof BackendError && (e.status === 502 || e.status === 504)) {
        // 오래 쉬어서 서버가 다시 잠든 경우. 깨운 뒤 다시 누르게 한다(같은 사건이 두 번 가지 않게 자동 재전송은 안 함).
        setWaking(true);
        try {
          await wakeBackend();
          toast("서버를 깨웠어요. 한 번 더 눌러 주세요.");
        } catch (err) {
          toast.error("서버가 깨어나지 않았어요.", { description: err instanceof Error ? err.message : String(err) });
        } finally {
          setWaking(false);
        }
        return;
      }
      const msg = e instanceof BackendError && e.status === 429 ? `이 세션의 체험 횟수 ${state?.run_limit ?? 30}회를 다 썼어요. '전체 사용자 서버 기록 초기화'는 기록만 지우고 횟수는 그대로예요.` : e instanceof Error ? e.message : String(e);
      toast.error("보내지 못했어요.", { description: msg });
    } finally {
      setBusy(false);
    }
  };

  const decide = async (approved: boolean, rejection?: Rejection) => {
    if (!run) return;
    setBusy(true);
    try {
      const next = await decideRun(run.id, approved, "demo", rejection);
      setRun(next);
      setRejecting(null);
      recordSent(update, next, next.result.draft ?? run.result.draft);
      // 승인 응답이 '승인 처리 중' 등으로 끝날 수 있어, 실제 상태를 보고 알린다(알림함 카드와 같은 규칙).
      if (next.status === "발송됨") toast.success("승인했어요. 보낸 기록에 남겼어요(실제 발송 없음).", { description: next.result.slack_approved === "보냄" ? "슬랙으로도 알렸어요." : undefined });
      else if (next.status === "거절") toast.message("거절했어요. 발송하지 않아요.", { description: rejection?.feedback || rejection?.mute ? "말씀하신 내용을 기억했어요. 다음부터 반영할게요." : undefined });
      else toast.warning(`처리되지 않았어요: ${next.status}`, { description: next.result.outcome_reason });
      await refresh(userId);
    } catch (e) {
      toast.error("처리하지 못했어요.", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!window.confirm("이 세션의 네 사용자 모두의 서버 기록을 초기화할까요? 브라우저 시뮬레이션 기록과 체험 횟수는 유지돼요.")) return;
    setBusy(true);
    try {
      await resetSession("demo");
      setRun(null);
      await refresh(userId);
      toast("이 게스트 세션을 처음 상태로 돌렸어요.", { description: "기록만 지웠어요. 체험 횟수는 그대로예요." });
    } catch (e) {
      toast.error("초기화하지 못했어요.", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const decision = run?.result.decision;
  const application = state?.applications.find((a) => a.job_id === run?.job_id)?.status;

  return (
    <section id="backend-execution" className="scroll-mt-32">
      <Card className="overflow-hidden">
        <CardHeader
          icon={<Server className="size-4 text-primary" />}
          title="실제 백엔드 실행 (LangGraph)"
          desc="무신사 JOB-001 등 예제 공고를 서버의 AI가 실제로 처리하고, 과정과 결과를 보여 줘요. LG전자·삼성전자 체험은 아래 빠른 시뮬레이션에서 열 수 있어요. 서버 승인 결과는 보낸 기록에 남아요."
          action={state && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="outline" size="sm">예제 재생</Badge>
              <Badge tone={state.has_model ? "primary" : "outline"} size="sm">{state.has_model ? "모델 사용" : "모델 없음 · 임시 초안"}</Badge>
              <Badge tone="neutral" size="sm">실행 {state.runs_used}/{state.run_limit}</Badge>
            </div>
          )}
        />
        <div className="grid gap-5 p-5 lg:grid-cols-[320px_1fr]">
          <div className="space-y-3">
            <div><Label>선택한 데모 사용자</Label><p className="mt-2 font-semibold">{user.name} · {userId}</p><p className="mt-1 text-[12px] text-muted">위에서 사용자를 전환하면 함께 바뀌어요.</p>
              {loggedIn && <p className="mt-1 text-[12px] text-muted">로그인 중이어도 여기서는 예제 사용자로 체험해요. 내 계정 자료와 기록은 쓰지 않아요.</p>}</div>
            <div><Label>보낼 공고 사건</Label>
              <NativeSelect aria-label="보낼 사건" value={eventId} onChange={(e) => setEventId(e.target.value)} disabled={!state}>
                {(state?.events ?? [{ event_id: eventId }]).map((ev) => <option key={ev.event_id} value={ev.event_id}>{eventLabel(ev.event_id)}</option>)}
              </NativeSelect>
            </div>
            <Button className="w-full" onClick={() => send(eventId)} disabled={!state || busy} loading={busy}><Send />사건 보내기</Button>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="secondary" disabled={!state || busy} onClick={() => send("JOB-001-v1")} title="새 공고 JOB-001 v1을 보낸다">신규 예제 보내기</Button>
              <Button size="sm" variant="secondary" disabled={!state || busy || !run} onClick={() => { if (run) void send(run.event_id); }} title="방금 보낸 사건을 한 번 더 보낸다">직전 사건 재전송</Button>
            </div>
            <Button size="sm" variant="secondary" className="w-full" disabled={!state || busy || userId !== "U1"} onClick={() => send("U1-JOB-001-docpass")} title="U1의 JOB-001을 서류 합격으로 바꾸고 면접 패키지를 만든다. 한 번 더 누르면 SILENT, JOB-003은 면접 일정이 없어 HOLD">사건 5 서류 합격 (U1 · JOB-001)</Button>
            <Button size="sm" variant="secondary" className="w-full" disabled={!state || busy} onClick={() => send("MARKET-001")} title="최근 공고 5건의 필수 요건을 세어 자주 나온 경험이 경력기술서 뒤쪽에 있는지 본다. U1 ACTION, U2 HOLD(성과 수치 없음), U3·U4 SILENT, U1 승인 뒤 다시 누르면 SILENT">사건 3 숨은 강점 확인 (최근 공고 5건)</Button>
            <Button size="sm" variant="secondary" className="w-full" disabled={!state || busy || userId !== "U1"} onClick={() => send("U1-JOB-001-eve")} title="면접 하루 전(12/22 11시)으로 시간을 옮겨 1페이지 브리핑을 만든다. 사건 5 서류 합격 다음에 누른다. 한 번 더 누르면 SILENT, JOB-003은 면접 시간·장소가 없어 HOLD">사건 8 면접 전날로 시간 이동 (U1 · JOB-001)</Button>
            <Button size="sm" variant="secondary" className="w-full" disabled={!state || busy || userId !== "U1"} onClick={() => send("U1-JOB-001-deadline")} title="접수 마감 3일 전(12/25 09시)으로 시간을 옮겨 남은 할 일 체크리스트를 만든다. 한 번 더 누르면 SILENT. U1 JOB-003은 상시 채용이라 HOLD">사건 7 마감 3일 전으로 시간 이동 (U1 · JOB-001)</Button>
            <Button size="sm" variant="secondary" className="w-full" disabled={!state || busy} onClick={() => send("JOB-005-v1")} title="쿠팡이츠 광고 매니저 공고(JOB-005)를 보낸다. 같은 회사(쿠팡)에서 떨어지거나 철회한 기록이 있으면 재도전으로 판단한다. U1 ACTION(재도전 전략서), U2 HOLD(철회 사유 없음), U3 SILENT(같은 유형 직무)">사건 2 재도전 (쿠팡이츠 · JOB-005)</Button>
            <Button size="sm" variant="ghost" className="w-full" disabled={!state || busy} onClick={reset}><RotateCcw />전체 사용자 서버 기록 초기화</Button>
            {state && <p className="text-[12px] text-muted">보낸 기록 {state.outbox.length}건 · 이 세션 실행 기록 {state.runs.length}건{slack?.ok ? ` · ${slack.text}` : ""}</p>}
            {state?.memories && <MemoryList key={userId} userId={userId} memories={state.memories} session="demo" onChange={() => refresh(userId)} />}
            {slack && !slack.ok && <p role="status" className="text-[12px] font-medium text-error">{slack.text}</p>}
          </div>

          <div className="min-w-0">
            {state && state.runs.length > 0 && !waking && !error && (
              <div className="mb-4 flex items-center justify-end gap-2">
                <span className="text-[12px] text-muted">지난 실행 보기</span>
                <NativeSelect aria-label="지난 실행" value={run?.id ?? ""} disabled={busy} className="h-9 w-auto max-w-[260px] text-[13px]"
                  onChange={(e) => setRun(state.runs.find((r) => r.id === e.target.value) ?? null)}>
                  <option value="">고르기</option>
                  {run && !state.runs.some((r) => r.id === run.id) && <option value={run.id}>{eventLabel(run.event_id)} · {run.status}</option>}
                  {state.runs.map((r) => <option key={r.id} value={r.id}>{eventLabel(r.event_id)} · {r.status}</option>)}
                </NativeSelect>
              </div>
            )}
            {waking ? (
              <Callout tone="info" title="서버 깨우는 중…" icon={<Loader2 className="size-4 animate-spin" />}>
                <p>무료 서버라 오래 쉬면 잠들어요. 깨어나는 데 1분쯤 걸리고, 깨면 자동으로 이어져요.</p>
              </Callout>
            ) : error ? (
              <Callout tone="warning" title="백엔드에 연결하지 못했어요">
                <p>{error}</p>
                <Button size="xs" variant="secondary" className="mt-2" onClick={reconnect}><RotateCcw />다시 연결</Button>
                <p className="mt-2 text-[12px]">개발 중이라면 백엔드를 켜 주세요: <code>cd backend</code> → <code>.venv\Scripts\python -m uvicorn app.main:app --reload</code>. 배포 사이트는 Vercel 환경변수 <code>BACKEND_URL</code>이 필요해요. 그동안 아래 목업 시뮬레이터는 그대로 쓸 수 있어요.</p>
              </Callout>
            ) : !run ? (
              <div className="flex h-full min-h-[200px] items-center justify-center rounded-[12px] border border-dashed border-border p-6 text-center text-[13px] text-muted">
                사건을 보내면 진행 과정과 결과가 여기에 표시돼요.<br />같은 사건을 두 번 보내면 두 번째는 SILENT(중복)예요.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold">{eventLabel(run.event_id)}</span>
                  <Badge tone={statusTone(run.status)}>{run.status === "처리 중" && <Loader2 className="animate-spin" />}{run.status}</Badge>
                  {decision && <Badge tone={ACTION_TONE[decision.action]}>{decision.action}</Badge>}
                  {decision && <span className="font-mono text-[12px] text-muted">{decision.reason_code} · 규칙 {decision.rule}</span>}
                  <span className="text-[12px] text-muted">지원 상태: {run.application_status}{application && application !== run.application_status ? ` → 지금 ${application}` : ""}</span>
                </div>
                {decision && (
                  <div className="rounded-[10px] bg-surface-2 px-4 py-3 text-[13px]">
                    <div>{decision.reason}</div>
                    {ALL_REASONS[decision.reason_code] && <div className="mt-1 text-[12px] text-muted">화면 문구: {ALL_REASONS[decision.reason_code].text}</div>}
                  </div>
                )}
                {run.result.missing && run.result.missing.length > 0 && <Callout tone="warning" title="부족한 정보">{run.result.missing.join(", ")}</Callout>}
                {run.result.evidence && Object.keys(run.result.evidence).length > 0 && (
                  <div>
                    <div className="mb-2 text-[13px] font-semibold">요건별 근거 (원문 위치)</div>
                    <ul className="space-y-1.5 text-[12px]">
                      {Object.entries(run.result.evidence).map(([req, rows]) => (
                        <li key={req} className="rounded-[8px] border border-border px-3 py-2">
                          <div className="font-medium">{req}</div>
                          {rows.length ? rows.map((row) => <div key={row.ref} className="mt-1 text-fg-2"><span className="font-mono text-primary">{row.ref}</span> {row.text.slice(0, 80)}{row.text.length > 80 ? "…" : ""}</div>) : <div className="mt-1 text-muted">근거 없음</div>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {run.result.draft && (
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold">결과물 <Badge tone="outline" size="sm">{run.result.draft.kind === "retry_strategy" ? "재도전 전략서" : run.result.draft.kind === "interview_briefing" ? "면접 전날 브리핑" : run.result.draft.kind === "interview_package" ? "면접 패키지" : run.result.draft.kind === "interview_questions" ? "면접 준비 자료" : run.result.draft.kind === "disclosure_points" ? "공시 면접 포인트" : run.result.draft.kind === "deadline_checklist" ? "마감 D-3 체크리스트" : "경력기술서 수정안"}</Badge><Badge tone="outline" size="sm">{run.result.draft.made_by === "agent" ? "Deep Agents" : "임시 초안"}</Badge></div>
                    <div className="text-[12px] text-muted">받는 곳 {run.result.draft.recipient} · 제목 {run.result.draft.subject}</div>
                    <DraftText className="mt-2 max-h-[240px] overflow-auto rounded-[10px] border border-border bg-surface-2 p-3 font-sans text-[13px] leading-6 whitespace-pre-wrap scroll-thin" draft={run.result.draft} />
                  </div>
                )}
                {!!run.result.wishes?.length && <Callout tone="info" title="기억한 부탁을 반영했어요">{run.result.wishes.join(" · ")}</Callout>}
                {!!run.result.wishes_skipped?.length && <p className="text-[12px] text-muted">반영하지 않은 부탁: {run.result.wishes_skipped.join(" · ")} (경력에 없는 내용은 쓰지 않아요)</p>}
                {[run.result.slack, run.result.slack_approved].map((sent, i) => sent && <p key={i} className="text-[12px] text-muted">{sent === "보냄" ? (i ? "지원 준비가 끝났다고 슬랙으로 알렸어요." : "슬랙으로 소식을 알렸어요.") : `슬랙 알림을 ${sent}`}</p>)}
                {run.status === "승인 대기" && (rejecting === run.id && state?.memories ? (
                  <RejectBox busy={busy} onReject={(r) => void decide(false, r)} onCancel={() => setRejecting(null)} />
                ) : (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => decide(true)} disabled={busy}><CheckCircle2 />승인하기</Button>
                    <Button size="sm" variant="secondary" onClick={() => (state?.memories ? setRejecting(run.id) : void decide(false))} disabled={busy}><XCircle />거절</Button>
                  </div>
                ))}
                <div className="border-t border-border pt-4"><RunTimeline key={run.id} runId={run.id} status={run.status} session="demo" /></div>
                <div className="font-mono text-[11px] text-muted">실행 ID {run.id}</div>
              </div>
            )}
          </div>
        </div>
      </Card>
    </section>
  );
}
