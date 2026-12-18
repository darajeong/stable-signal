"use client";
/**
 * 홈 · 사건 8 '내일 면접 브리핑' 카드 (노션 12/18 ② 형준 8. 면접 전날 — 홈 대시보드 브리핑 카드).
 * 목업 엔진이 아니라 실제 백엔드(GET /state)의 면접 전날(INTERVIEW_EVE) 실행을 보여 준다.
 * - 서류 합격한 지원 건이 있으면 '면접 전날로 시간 이동'(시연용)으로 사건을 보낸다. 매일 저녁 자동 실행(Cron)은 아직 없다.
 * - 승인하면 모의 발송함에 1건. 팀 시연 키가 있는 브라우저면 슬랙 시연 채널에도 알림 1건(브리핑 본문은 보내지 않음, app/notify.py).
 * - 백엔드가 꺼져 있으면 안내만 보이고 나머지 홈 화면은 그대로다.
 */
import * as React from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, ChevronDown, ChevronUp, Clock3, Loader2, MapPin, RotateCcw, Server, Sparkles, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge, Callout, Card, CardHeader } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { useData } from "@/stores/data";
import { BackendError, sendEvent, waitRun } from "@/features/backend/client";
import { recordSent, useBackendState } from "@/features/backend/use-backend";
import { eveRun, interviewEvents, summarizeBriefing } from "@/features/backend/briefing";
import { DraftText } from "@/components/agents/draft-text";

const STATUS_TONE: Record<string, "primary" | "success" | "error" | "neutral"> = { "승인 대기": "primary", 발송됨: "success", 거절: "error", 무효: "error", 실패: "error" };

export function EveCard() {
  const { userId, state, error, waking, loading, refresh, decide } = useBackendState();
  const update = useData((s) => s.update);
  const [busy, setBusy] = React.useState(false);
  const [full, setFull] = React.useState(false);

  const scheduled = interviewEvents(state);
  const run = eveRun(state);
  const draft = run?.result.draft?.kind === "interview_briefing" ? run.result.draft : undefined;
  const summary = draft ? summarizeBriefing(draft.body) : null;
  const decision = run?.result.decision;
  // 아직 보내지 않은 면접부터 보낸다(다 보냈으면 첫 면접).
  const next = scheduled.find((e) => !state?.runs.some((r) => r.event_id === e.event_id)) ?? scheduled[0];

  const send = async (eventId: string) => {
    setBusy(true);
    try {
      const started = await sendEvent(userId, eventId);
      const done = await waitRun(started.id);
      const d = done.result.decision;
      if (d) (d.action === "ACTION" ? toast.success : d.action === "HOLD" ? toast.warning : toast)(d.action === "ACTION" ? "내일 면접 브리핑을 준비했어요." : d.reason);
      else if (done.status === "실패") toast.error("브리핑을 만들지 못했어요.", { description: done.result.error });
      await refresh();
    } catch (e) {
      const msg = e instanceof BackendError && e.status === 429 ? `이 세션의 체험 횟수 ${state?.run_limit ?? 30}회를 다 썼어요. '이 세션 초기화'는 기록만 지우고 횟수는 그대로예요.`
        : e instanceof BackendError && (e.status === 502 || e.status === 504) ? "서버가 잠들어 있었어요. 잠시 뒤 한 번 더 눌러 주세요."
        : e instanceof Error ? e.message : String(e);
      toast.error("보내지 못했어요.", { description: msg });
    } finally {
      setBusy(false);
    }
  };

  const decideBriefing = async (approved: boolean) => {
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

  const header = (
    <CardHeader
      icon={<CalendarClock className="size-[18px] text-primary" />}
      title="내일 면접 브리핑"
      desc="면접 하루 전, 기업 요약과 예상 질문을 한 장으로 준비해요. 승인 전까지 아무것도 보내지 않아요."
      action={<Badge tone="outline" size="sm" title="목업이 아니라 파이썬 백엔드가 실제로 판단한 결과예요"><Server />실제 백엔드 · {userId}</Badge>}
    />
  );

  let body: React.ReactNode;
  if (waking || (loading && !state && !error)) {
    body = <p className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-4 animate-spin" />{waking ? "서버 깨우는 중… 1분쯤 걸려요." : "불러오는 중…"}</p>;
  } else if (error || !state) {
    body = (
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-fg-2">
        <span>서버에 연결하지 못했어요. 나머지 홈 화면은 그대로 쓸 수 있어요.</span>
        <Button size="xs" variant="secondary" onClick={() => refresh()}><RotateCcw />다시 연결</Button>
      </div>
    );
  } else if (run?.status === "처리 중") {
    body = <p className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-4 animate-spin" />브리핑을 만드는 중이에요…</p>;
  } else if (draft && summary) {
    body = (
      <div className={`rounded-[12px] border p-4 ${run?.status === "승인 대기" ? "border-primary/40 bg-primary-surface/40" : "border-border bg-surface-2/50"}`}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[run!.status] ?? "neutral"} size="sm">{run!.status === "발송됨" && <CheckCircle2 />}{run!.status}</Badge>
          <span className="text-[14px] font-semibold">{summary.company ?? run!.job_id}{summary.title ? ` · ${summary.title}` : ""}</span>
          <Badge tone={draft.made_by === "agent" ? "primary" : "outline"} size="sm">{draft.made_by === "agent" ? "Deep Agents" : "모델 없이 작성"}</Badge>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-fg-2">
          {summary.when && <span className="inline-flex items-center gap-1.5"><Clock3 className="size-3.5 text-muted" /><b className="font-medium text-fg">{summary.when}</b>{summary.format ? ` · ${summary.format}` : ""}</span>}
          {summary.place && <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5 text-muted" />{summary.place}</span>}
        </div>
        {summary.questions.length > 0 && (
          <div className="mt-3">
            <div className="text-[12px] text-muted">예상 질문 {summary.questions.length}개 중 일부</div>
            <ol className="mt-1 space-y-1 text-[13px]">
              {summary.questions.slice(0, 2).map((q, i) => <li key={q} className="flex gap-2"><span className="num font-semibold text-primary">{i + 1}</span><span className="min-w-0">{q}</span></li>)}
            </ol>
          </div>
        )}
        {summary.advice && <p className="mt-3 inline-flex items-center gap-1.5 rounded-[8px] bg-surface px-2.5 py-1.5 text-[12px] text-fg-2"><Sparkles className="size-3.5 text-primary" />오늘의 면접 운세: {summary.advice} <span className="text-muted">(재미로 보기)</span></p>}
        {full && <DraftText className="mt-3 max-h-[360px] overflow-auto rounded-[10px] border border-border bg-surface p-3 font-sans text-[13px] leading-6 whitespace-pre-wrap scroll-thin" draft={draft} />}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="xs" variant="secondary" onClick={() => setFull((v) => !v)}>{full ? <ChevronUp /> : <ChevronDown />}{full ? "접기" : "브리핑 전체 보기"}</Button>
          {run!.status === "발송됨" && <span className="text-[12px] text-muted">{draft.recipient}에게 보낸 것으로 기록했어요(모의 발송){run!.result.slack === "보냄" ? " · 슬랙 시연 채널 알림 1건" : ""}</span>}
          {run!.status === "거절" && <Button size="xs" variant="ghost" onClick={() => send(run!.event_id)} disabled={busy} loading={busy}><RotateCcw />다시 만들기</Button>}
          {run!.status === "승인 대기" && (
            <div className="ml-auto flex gap-2">
              <Button size="xs" onClick={() => decideBriefing(true)} disabled={busy} loading={busy}><CheckCircle2 />승인하고 보내기</Button>
              <Button size="xs" variant="secondary" onClick={() => decideBriefing(false)} disabled={busy}><XCircle />거절</Button>
            </div>
          )}
        </div>
      </div>
    );
  } else if (decision?.action === "HOLD") {
    body = (
      <Callout tone="warning" title="면접 정보가 아직 부족해요">
        <p>{decision.reason}</p>
        {run?.result.missing?.length ? <p className="mt-1">채워야 할 것: <b className="font-semibold">{run.result.missing.join(", ")}</b></p> : null}
        {run && <Button size="xs" variant="secondary" className="mt-2" onClick={() => send(run.event_id)} disabled={busy} loading={busy}><RotateCcw />다시 확인하기</Button>}
      </Callout>
    );
  } else {
    body = (
      <div className="flex items-start gap-4 rounded-[12px] bg-surface-2/60 p-4">
        <Sig size={44} mood={next ? "cheer" : "calm"} className="shrink-0" />
        <div className="min-w-0 flex-1 text-[13px] text-fg-2">
          {next ? (
            <>
              <p><b className="font-medium text-fg">서류 합격한 지원 건({next.job_id})</b>의 면접이 잡혀 있어요. 면접 전날 저녁에 1페이지 브리핑을 준비해 드릴게요.</p>
              <Button size="xs" className="mt-3" onClick={() => send(next.event_id)} disabled={busy} loading={busy}><CalendarClock />면접 전날로 시간 이동 (시연)</Button>
            </>
          ) : (
            <>
              <p>아직 잡힌 면접이 없어요. 서류 합격으로 바뀌고 면접 일정이 정해지면, 면접 전날 저녁에 브리핑을 준비해 드릴게요.</p>
              {userId === "U1" && <Link href="/demo" className="mt-1 inline-block text-[12px] text-primary">시연: /demo에서 &lsquo;사건 5 서류 합격&rsquo;을 먼저 보내 보세요 →</Link>}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <Card className="overflow-hidden">
      {header}
      <div className="px-5 pb-5">{body}</div>
    </Card>
  );
}
