"use client";
/**
 * 기업 공시 화면 · 사건 4 새 공시를 실제 백엔드로 돌리는 카드 (노션 12/18 ① 사건 4 '사건으로 보내기').
 * - 공시 화면의 '사건으로 보내기'(DISCLOSURE_SENT_EVENT)나 카드의 버튼을 누르면, 고른 예제 공시 사건(DIS-D-001~003)을 백엔드로 보낸다.
 *   화면 공시 목록은 목업 데이터라 실제 백엔드는 예제 공시(무신사 D-001~003)로 판단한다는 것을 카드에 적는다.
 * - 관련 공시는 면접 포인트(공시 핵심 요약 + 지원 직무와의 연결 + 포인트 3개, 공시 문단 출처) → 승인 대기.
 *   무관 공시는 조용히 끝(SILENT), 정정 공시(숫자 바뀜)는 보류(HOLD).
 * - 이미 승인 대기거나 보낸 포인트가 있으면 다시 보내지 않는다(세션 체험 횟수 절약). 백엔드도 두 번째는 SILENT다.
 * - 승인하면 모의 발송함과 화면 '보낸 기록'에 1건.
 */
import * as React from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Landmark, Loader2, RotateCcw, Send, Server, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge, Callout, Card, CardHeader, NativeSelect } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useData } from "@/stores/data";
import { BackendError, sendEvent, waitRun } from "@/features/backend/client";
import { recordSent, useBackendState } from "@/features/backend/use-backend";
import { DISCLOSURE_LABELS, DISCLOSURE_SENT_EVENT, disclosureEvents, summarizePoints } from "@/features/backend/disclosure";
import { DraftText } from "@/components/agents/draft-text";

const STATUS_TONE: Record<string, "primary" | "success" | "error" | "neutral"> = { "승인 대기": "primary", 발송됨: "success", 거절: "error", 무효: "error", 실패: "error", 완료: "neutral" };

export function DisclosureBackendCard({ className }: { className?: string }) {
  const { userId, state, error, waking, loading, refresh, decide } = useBackendState();
  const update = useData((s) => s.update);
  const [busy, setBusy] = React.useState(false);
  const [full, setFull] = React.useState(false);
  const events = disclosureEvents(state);
  const [picked, setPicked] = React.useState<string | null>(null);
  const event = events.find((e) => e.event_id === picked) ?? events[0];
  // 이 사건의 실행 중 가장 최근 것. 면접 포인트가 있는 실행이 있으면 그걸 우선(두 번째 실행은 '이미 만듦' SILENT라서)
  const runs = state?.runs.filter((r) => r.event_id === event?.event_id) ?? [];
  const run = runs.find((r) => r.result.draft) ?? runs[0];
  const decision = run?.result.decision;
  const draft = run?.result.draft?.kind === "disclosure_points" ? run.result.draft : undefined;
  const summary = draft ? summarizePoints(draft.body) : null;

  const send = async (fromScreen: boolean) => {
    if (!event || busy) return;
    if (run?.status === "승인 대기" || run?.status === "발송됨") {
      if (fromScreen) toast.message("실제 백엔드에는 이 공시의 면접 포인트가 이미 있어요.", { description: "아래 카드에서 확인해 주세요." });
      return;
    }
    setBusy(true);
    try {
      const done = await waitRun((await sendEvent(userId, event.event_id)).id);
      const d = done.result.decision;
      if (d?.action === "ACTION") toast.success("실제 백엔드: 공시 면접 포인트를 준비했어요.", { description: "아래 카드에서 승인하면 보낸 기록에 남아요." });
      else if (d?.action === "HOLD") toast.warning("실제 백엔드: 정정 공시라 판단을 보류했어요.", { description: d.reason });
      else if (d) toast(d.reason);
      else if (done.status === "실패") toast.error("면접 포인트를 만들지 못했어요.", { description: done.result.error });
      await refresh();
    } catch (e) {
      const msg = e instanceof BackendError && e.status === 429 ? `이 세션의 체험 횟수 ${state?.run_limit ?? 30}회를 다 썼어요. '이 세션 초기화'는 기록만 지우고 횟수는 그대로예요.`
        : e instanceof BackendError && (e.status === 502 || e.status === 504) ? "서버가 잠들어 있었어요. 잠시 뒤 아래 카드의 버튼을 눌러 주세요."
        : e instanceof BackendError && e.status === 404 ? `실제 백엔드 ${userId}는 무신사 JOB-001을 관심 공고로 등록하지 않았어요. 다라(U1)로 바꿔 주세요.`
        : e instanceof Error ? e.message : String(e);
      toast.error("실제 백엔드로 보내지 못했어요.", { description: msg });
    } finally {
      setBusy(false);
    }
  };

  // 공시 화면에서 '사건으로 보내기' → 실제 백엔드 새 공시 사건
  const sendRef = React.useRef(send);
  React.useEffect(() => { sendRef.current = send; });
  React.useEffect(() => {
    const fn = () => { void sendRef.current(true); };
    window.addEventListener(DISCLOSURE_SENT_EVENT, fn);
    return () => window.removeEventListener(DISCLOSURE_SENT_EVENT, fn);
  }, []);

  const decidePoints = async (approved: boolean) => {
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

  let body: React.ReactNode;
  if (waking || (loading && !state && !error)) {
    body = <p className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-4 animate-spin" />{waking ? "서버 깨우는 중… 1분쯤 걸려요." : "불러오는 중…"}</p>;
  } else if (error || !state) {
    body = (
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-fg-2">
        <span>서버에 연결하지 못했어요. 공시 화면과 시뮬레이션은 그대로 돼요.</span>
        <Button size="xs" variant="secondary" onClick={() => refresh()}><RotateCcw />다시 연결</Button>
      </div>
    );
  } else if (events.length === 0) {
    body = <p className="text-[13px] text-muted">실제 백엔드에 예제 공시 사건이 없어요. 서버를 최신 버전으로 배포했는지 확인해 주세요.</p>;
  } else if (busy && !decision) {
    body = <p className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-4 animate-spin" />공시를 확인하는 중이에요…</p>;
  } else if (!run) {
    body = (
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-fg-2">
        <span>위의 <b className="font-medium text-fg">사건으로 보내기</b>를 누르거나 여기서 보내면, 고른 예제 공시로 판단해요.</span>
        <Button size="xs" variant="secondary" onClick={() => send(false)} disabled={busy} loading={busy}><Send />이 공시 보내기</Button>
      </div>
    );
  } else if (decision?.action === "HOLD") {
    body = (
      <Callout tone="warning" title="정정 공시라 판단을 보류했어요">
        <p>{decision.reason}</p>
        {run.result.missing?.length ? <ul className="mt-1 list-disc pl-5">{run.result.missing.map((m) => <li key={m}>{m}</li>)}</ul> : null}
      </Callout>
    );
  } else if (draft && summary) {
    body = (
      <div className={`rounded-[12px] border p-4 ${run.status === "승인 대기" ? "border-primary/40 bg-primary-surface/40" : "border-border bg-surface-2/50"}`}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[run.status] ?? "neutral"} size="sm">{run.status === "발송됨" && <CheckCircle2 />}{run.status}</Badge>
          <span className="text-[14px] font-semibold">{summary.title ?? run.job_id}</span>
          <Badge tone={draft.made_by === "agent" ? "primary" : "outline"} size="sm">{draft.made_by === "agent" ? "Deep Agents" : "모델 없이 작성"}</Badge>
        </div>
        {decision && <p className="mt-2 text-[13px] text-fg-2">{decision.reason}</p>}
        {summary.points.length > 0 && (
          <div className="mt-3">
            <div className="text-[12px] text-muted">면접에서 쓸 포인트 {summary.points.length}개</div>
            <ol className="mt-1 space-y-2 text-[13px]">{summary.points.map((p, i) => (
              <li key={p.text} className="flex gap-2"><span className="num font-semibold text-primary">{i + 1}</span><span className="min-w-0">{p.text}{p.career && <span className="mt-0.5 block text-[12px] text-muted">{p.career}</span>}</span></li>
            ))}</ol>
          </div>
        )}
        {full && <DraftText className="mt-3 max-h-[360px] overflow-auto rounded-[10px] border border-border bg-surface p-3 font-sans text-[13px] leading-6 whitespace-pre-wrap scroll-thin" draft={draft} />}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="xs" variant="secondary" onClick={() => setFull((v) => !v)}>{full ? <ChevronUp /> : <ChevronDown />}{full ? "접기" : "포인트 전체 보기"}</Button>
          {run.status === "발송됨" && <span className="text-[12px] text-muted">{draft.recipient}에게 보낸 것으로 기록했어요(모의){run.result.slack === "보냄" ? " · 슬랙 시연 채널 알림 1건" : ""}</span>}
          {run.status === "거절" && <Button size="xs" variant="ghost" onClick={() => send(false)} disabled={busy} loading={busy}><RotateCcw />다시 만들기</Button>}
          {run.status === "승인 대기" && (
            <div className="ml-auto flex gap-2">
              <Button size="xs" onClick={() => decidePoints(true)} disabled={busy} loading={busy}><CheckCircle2 />승인하고 보내기</Button>
              <Button size="xs" variant="secondary" onClick={() => decidePoints(false)} disabled={busy}><XCircle />거절</Button>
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
        icon={<Landmark className="size-[18px] text-primary" />}
        title="실제 백엔드 새 공시 → 면접 포인트 (사건 4)"
        desc="화면의 공시 목록은 예시라서, 실제 백엔드는 아래에서 고른 예제 공시(무신사)를 지원 건 JOB-001과 비교해 판단해요. 승인 전까지 아무것도 보내지 않아요."
        action={<Badge tone="outline" size="sm" title="목업이 아니라 파이썬 백엔드가 실제로 판단한 결과예요"><Server />실제 백엔드 · {userId}</Badge>}
      />
      <div className="px-5 pb-5">
        {events.length > 1 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[12px] text-muted">
            <span>예제 공시</span>
            <NativeSelect value={event?.event_id} onChange={(e) => setPicked(e.target.value)} className="h-8 w-auto min-w-[220px] text-[13px]" aria-label="예제 공시">
              {events.map((e) => <option key={e.event_id} value={e.event_id}>{DISCLOSURE_LABELS[e.event_id] ?? e.event_id}{state?.runs.some((r) => r.event_id === e.event_id) ? " (보냄)" : ""}</option>)}
            </NativeSelect>
          </div>
        )}
        {body}
      </div>
    </Card>
  );
}
