"use client";
/**
 * 지원 현황 칸반 · 사건 5 서류 합격을 실제 백엔드로 돌리는 카드 (노션 사건 5 '칸반 → STAGE_CHANGED').
 * - 칸반에서 카드를 '서류 합격'으로 옮기면(KANBAN_DOC_PASSED_EVENT) 고른 예제 지원 건의 지원 상태를 서류 합격으로 바꾸고
 *   서류 합격 사건(STAGE_CHANGED)을 백엔드로 보낸다. 화면 칸반의 목업 공고와 예제 공고(JOB-001 등)는 다른 데이터라 카드에 적는다.
 * - 이미 승인 대기거나 보낸 면접 패키지가 있으면 다시 보내지 않는다(세션 체험 횟수 절약). 백엔드도 두 번째는 SILENT다.
 * - 승인하면 모의 발송함과 화면 '보낸 기록'에 1건. 홈의 '내일 면접 브리핑'(사건 8)은 이 다음 단계다.
 * - 서류 합격 사건이 없는 사용자(U2, U4)와 서버가 꺼진 경우에는 짧은 안내만 보이고 칸반은 그대로다.
 */
import * as React from "react";
import Link from "next/link";
import { BriefcaseBusiness, CheckCircle2, ChevronDown, ChevronUp, Clock3, Loader2, RotateCcw, Server, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge, Callout, Card, CardHeader, NativeSelect } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useData } from "@/stores/data";
import { BackendError, changeStatus, sendEvent, waitRun } from "@/features/backend/client";
import { recordSent, useBackendState } from "@/features/backend/use-backend";
import { DOC_PASSED, docPassEvents, KANBAN_DOC_PASSED_EVENT, summarizePackage } from "@/features/backend/stage";
import { DraftText } from "@/components/agents/draft-text";

const STATUS_TONE: Record<string, "primary" | "success" | "error" | "neutral"> = { "승인 대기": "primary", 발송됨: "success", 거절: "error", 무효: "error", 실패: "error", 완료: "neutral" };

export function StageBackendCard({ className }: { className?: string }) {
  const { userId, state, error, waking, loading, refresh, decide } = useBackendState();
  const update = useData((s) => s.update);
  const [busy, setBusy] = React.useState(false);
  const [full, setFull] = React.useState(false);
  const events = docPassEvents(state);
  const [picked, setPicked] = React.useState<string | null>(null);
  const event = events.find((e) => e.event_id === picked) ?? events[0];
  // 이 사건의 실행 중 가장 최근 것. 면접 패키지가 있는 실행이 있으면 그걸 우선(두 번째 실행은 '이미 만듦' SILENT라서)
  const runs = state?.runs.filter((r) => r.event_id === event?.event_id) ?? [];
  const run = runs.find((r) => r.result.draft) ?? runs[0];
  const decision = run?.result.decision;
  const draft = run?.result.draft?.kind === "interview_package" ? run.result.draft : undefined;
  const summary = draft ? summarizePackage(draft.body) : null;

  const send = async (fromKanban: boolean) => {
    if (!event || busy) return;
    if (run?.status === "승인 대기" || run?.status === "발송됨") {
      if (fromKanban) toast.message(`실제 백엔드에는 ${event.job_id} 면접 패키지가 이미 있어요.`, { description: "아래 카드에서 확인해 주세요." });
      return;
    }
    setBusy(true);
    try {
      await changeStatus(userId, event.job_id, event.to ?? DOC_PASSED); // 이미 서류 합격이면 서버가 그대로 둔다
      const done = await waitRun((await sendEvent(userId, event.event_id)).id);
      const d = done.result.decision;
      if (d?.action === "ACTION") toast.success("실제 백엔드: 면접 패키지를 준비했어요.", { description: "아래 카드에서 승인하면 보낸 기록에 남아요." });
      else if (d?.action === "HOLD") toast.warning("실제 백엔드: 면접 정보가 부족해요.", { description: d.reason });
      else if (d) toast(d.reason);
      else if (done.status === "실패") toast.error("면접 패키지를 만들지 못했어요.", { description: done.result.error });
      await refresh();
    } catch (e) {
      const msg = e instanceof BackendError && e.status === 429 ? `이 세션의 체험 횟수 ${state?.run_limit ?? 30}회를 다 썼어요. '이 세션 초기화'는 기록만 지우고 횟수는 그대로예요.`
        : e instanceof BackendError && (e.status === 502 || e.status === 504) ? "서버가 잠들어 있었어요. 잠시 뒤 아래 카드의 버튼을 눌러 주세요."
        : e instanceof Error ? e.message : String(e);
      toast.error("실제 백엔드로 보내지 못했어요.", { description: msg });
    } finally {
      setBusy(false);
    }
  };

  // 칸반에서 '서류 합격'으로 옮김 → 실제 백엔드 서류 합격 사건
  const sendRef = React.useRef(send);
  React.useEffect(() => { sendRef.current = send; });
  React.useEffect(() => {
    const fn = () => { void sendRef.current(true); };
    window.addEventListener(KANBAN_DOC_PASSED_EVENT, fn);
    return () => window.removeEventListener(KANBAN_DOC_PASSED_EVENT, fn);
  }, []);

  const decidePackage = async (approved: boolean) => {
    if (!run) return;
    setBusy(true);
    try {
      const done = await decide(run.id, approved);
      recordSent(update, done, done.result.draft ?? draft);
      if (done.status === "발송됨") toast.success("승인했어요. 보낸 기록에 남겼어요(실제 메일은 보내지 않아요).", { description: done.result.slack === "보냄" ? "슬랙 시연 채널에도 알렸어요." : undefined });
      else if (done.status === "거절") toast.message("거절했어요. 보내지 않아요.");
      else toast.warning(`처리되지 않았어요: ${done.status}`, { description: done.result.outcome_reason });
    } catch (e) {
      toast.error("처리하지 못했어요.", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  if (!waking && !loading && !error && state && events.length === 0) {
    return (
      <p className={`flex items-center gap-2 text-[12px] text-muted ${className ?? ""}`}>
        <Server className="size-3.5" />실제 백엔드 {userId}에는 예제 서류 합격 사건이 없어서 면접 패키지는 화면 안 시뮬레이션으로만 만들어요. 다라(U1)로 바꾸면 실제 백엔드 결과를 볼 수 있어요.
      </p>
    );
  }

  let body: React.ReactNode;
  if (waking || (loading && !state && !error)) {
    body = <p className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-4 animate-spin" />{waking ? "서버 깨우는 중… 1분쯤 걸려요." : "불러오는 중…"}</p>;
  } else if (error || !state) {
    body = (
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-fg-2">
        <span>서버에 연결하지 못했어요. 칸반과 화면 안 시뮬레이션은 그대로 돼요.</span>
        <Button size="xs" variant="secondary" onClick={() => refresh()}><RotateCcw />다시 연결</Button>
      </div>
    );
  } else if (busy && !decision) {
    body = <p className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-4 animate-spin" />면접 패키지를 준비하는 중이에요…</p>;
  } else if (!run) {
    body = (
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-fg-2">
        <span>칸반에서 카드를 <b className="font-medium text-fg">서류 합격</b>으로 옮기면, 고른 예제 지원 건으로 면접 패키지를 준비해요.</span>
        <Button size="xs" variant="secondary" onClick={() => send(false)} disabled={busy} loading={busy}><BriefcaseBusiness />지금 서류 합격 보내기</Button>
      </div>
    );
  } else if (decision?.action === "HOLD") {
    body = (
      <Callout tone="warning" title="면접 정보가 아직 부족해요">
        <p>{decision.reason}</p>
        {run.result.missing?.length ? <p className="mt-1">채워야 할 것: <b className="font-semibold">{run.result.missing.join(", ")}</b></p> : null}
        <Button size="xs" variant="secondary" className="mt-2" onClick={() => send(false)} disabled={busy} loading={busy}><RotateCcw />다시 확인하기</Button>
      </Callout>
    );
  } else if (draft && summary) {
    body = (
      <div className={`rounded-[12px] border p-4 ${run.status === "승인 대기" ? "border-primary/40 bg-primary-surface/40" : "border-border bg-surface-2/50"}`}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[run.status] ?? "neutral"} size="sm">{run.status === "발송됨" && <CheckCircle2 />}{run.status}</Badge>
          <span className="text-[14px] font-semibold">{summary.company ?? run.job_id}{summary.title ? ` · ${summary.title}` : ""}</span>
          <Badge tone={draft.made_by === "agent" ? "primary" : "outline"} size="sm">{draft.made_by === "agent" ? "Deep Agents" : "모델 없이 작성"}</Badge>
        </div>
        {summary.interview && <p className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-fg-2"><Clock3 className="size-3.5 text-muted" />{summary.interview}</p>}
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {summary.questions.length > 0 && (
            <div>
              <div className="text-[12px] text-muted">예상 질문 {summary.questions.length}개 중 일부</div>
              <ol className="mt-1 space-y-1 text-[13px]">{summary.questions.slice(0, 3).map((q, i) => <li key={q} className="flex gap-2"><span className="num font-semibold text-primary">{i + 1}</span><span className="min-w-0">{q}</span></li>)}</ol>
            </div>
          )}
          {summary.reverse.length > 0 && (
            <div>
              <div className="text-[12px] text-muted">역질문 {summary.reverse.length}개</div>
              <ol className="mt-1 space-y-1 text-[13px]">{summary.reverse.map((q, i) => <li key={q} className="flex gap-2"><span className="num font-semibold text-primary">{i + 1}</span><span className="min-w-0">{q}</span></li>)}</ol>
            </div>
          )}
        </div>
        {full && <DraftText className="mt-3 max-h-[360px] overflow-auto rounded-[10px] border border-border bg-surface p-3 font-sans text-[13px] leading-6 whitespace-pre-wrap scroll-thin" draft={draft} />}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="xs" variant="secondary" onClick={() => setFull((v) => !v)}>{full ? <ChevronUp /> : <ChevronDown />}{full ? "접기" : "패키지 전체 보기"}</Button>
          {run.status === "발송됨" && (
            <span className="text-[12px] text-muted">
              {draft.recipient}에게 보낸 것으로 기록했어요(모의){run.result.slack === "보냄" ? " · 슬랙 시연 채널 알림 1건" : ""} · 다음 단계: <Link href="/dashboard" className="text-primary">홈의 내일 면접 브리핑 →</Link>
            </span>
          )}
          {run.status === "거절" && <Button size="xs" variant="ghost" onClick={() => send(false)} disabled={busy} loading={busy}><RotateCcw />다시 만들기</Button>}
          {run.status === "승인 대기" && (
            <div className="ml-auto flex gap-2">
              <Button size="xs" onClick={() => decidePackage(true)} disabled={busy} loading={busy}><CheckCircle2 />승인하고 보내기</Button>
              <Button size="xs" variant="secondary" onClick={() => decidePackage(false)} disabled={busy}><XCircle />거절</Button>
            </div>
          )}
        </div>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-fg-2">
        <span>{decision ? decision.reason : run.status === "실패" ? `만들지 못했어요. ${run.result.error ?? ""}` : `상태: ${run.status}`}</span>
        <Button size="xs" variant="secondary" onClick={() => send(false)} disabled={busy} loading={busy}><RotateCcw />다시 보내기</Button>
      </div>
    );
  }

  return (
    <Card className={`overflow-hidden ${className ?? ""}`}>
      <CardHeader
        icon={<BriefcaseBusiness className="size-[18px] text-primary" />}
        title="실제 백엔드 서류 합격 → 면접 패키지 (사건 5)"
        desc="칸반의 공고는 화면용 예시라서, 실제 백엔드는 아래에서 고른 예제 지원 건으로 판단해요. 승인 전까지 아무것도 보내지 않아요."
        action={<Badge tone="outline" size="sm" title="목업이 아니라 파이썬 백엔드가 실제로 판단한 결과예요"><Server />실제 백엔드 · {userId}</Badge>}
      />
      <div className="px-5 pb-5">
        {events.length > 1 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[12px] text-muted">
            <span>예제 지원 건</span>
            <NativeSelect value={event?.event_id} onChange={(e) => setPicked(e.target.value)} className="h-8 w-auto min-w-[160px] text-[13px]" aria-label="예제 지원 건">
              {events.map((e) => <option key={e.event_id} value={e.event_id}>{e.job_id}{state?.runs.some((r) => r.event_id === e.event_id) ? " (보냄)" : ""}</option>)}
            </NativeSelect>
          </div>
        )}
        {body}
      </div>
    </Card>
  );
}
