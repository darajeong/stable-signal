"use client";
/**
 * 홈 · 사건 7 '마감 D-3' 카드 (노션 12/18 ② 다라 7. 마감 D-3 — 홈 대시보드 마감 알림 카드).
 * 목업 엔진이 아니라 실제 백엔드(GET /state)의 마감 확인(DEADLINE_CHECK) 실행을 보여 준다.
 * - '마감 3일 전으로 시간 이동'(시연용)으로 마감 3일 전 날짜의 사건을 보낸다. 매일 아침 자동 실행(Cron)은 아직 없다.
 * - 마감 3일 안 + 작성 중이면 남은 할 일 체크리스트(제출 서류, 승인 안 한 수정안, 제출 방법). 승인하면 모의 발송함 1건,
 *   팀 시연 키가 있는 브라우저면 슬랙 시연 채널에도 리마인더 1건(본문은 보내지 않음, app/notify.py).
 * - 이미 냈으면 SILENT, 마감일이 없거나 상시 채용이면 HOLD. 백엔드가 꺼져 있으면 안내만 보이고 홈은 그대로다.
 * - 내 프로필의 이직 희망 시기가 '즉시'·'3개월 이내'면, 백엔드 D-3보다 일찍, 마감 7일 안의 작성 중인 지원 건을 앱에서 미리 보여 준다(EarlyDeadlines).
 */
import * as React from "react";
import { AlarmClock, CheckCircle2, ChevronDown, ChevronUp, Circle, Loader2, RotateCcw, Server, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge, Callout, Card, CardHeader, NativeSelect } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import Link from "next/link";
import { useData, useUserData } from "@/stores/data";
import { co, job } from "@/lib/lookup";
import { daysLeft } from "@/lib/utils";
import { BackendError, sendEvent, waitRun } from "@/features/backend/client";
import { recordSent, useBackendState } from "@/features/backend/use-backend";
import { deadlineEvents, deadlineRun, summarizeChecklist } from "@/features/backend/deadline";
import { DraftText } from "@/components/agents/draft-text";

const STATUS_TONE: Record<string, "primary" | "success" | "error" | "neutral"> = { "승인 대기": "primary", 발송됨: "success", 거절: "error", 무효: "error", 실패: "error" };

/** 이직이 급하면(즉시·3개월 이내) 마감 7일 안의 작성 중인 지원 건을 앱에서 미리 보여 준다 (평소 알림은 아래 백엔드 D-3) */
export const URGENT_TIMING = ["즉시", "3개월 이내"];
function EarlyDeadlines() {
  const { d } = useUserData();
  if (!URGENT_TIMING.includes(d.profile.moveTiming)) return null;
  const soon = d.applications
    .filter((a) => (a.stage === "관심 기업" || a.stage === "지원 준비") && daysLeft(a.deadline) >= 0 && daysLeft(a.deadline) <= 7)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  if (!soon.length) return null;
  return (
    <div className="mb-3 rounded-[12px] border border-border bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
        <span className="font-semibold">마감 일주일 안 · 미리 챙기기</span>
        <span className="text-muted">이직 희망 시기가 &lsquo;{d.profile.moveTiming}&rsquo;라 평소(D-3)보다 일찍, 일주일 전부터 보여 드려요 · <Link href="/career/profile#prefs" className="underline-offset-2 hover:underline">내 프로필에서 바꾸기</Link></span>
      </div>
      <ul className="mt-2 space-y-1">
        {soon.slice(0, 4).map((a) => (
          <li key={a.id}>
            <Link href={`/applications/${a.id}`} className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-[13px] hover:bg-surface-2">
              <Badge size="sm" tone={daysLeft(a.deadline) <= 3 ? "error" : "warning"} className="num">{daysLeft(a.deadline) === 0 ? "D-Day" : `D-${daysLeft(a.deadline)}`}</Badge>
              <span className="min-w-0 flex-1 truncate"><b className="font-semibold">{co(a.companyId).name}</b> · {job(a.jobId).title}</span>
              <span className="shrink-0 text-[11.5px] text-muted">{a.stage}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DeadlineCard() {
  const { userId, state, error, waking, loading, refresh, decide } = useBackendState();
  const update = useData((s) => s.update);
  const [busy, setBusy] = React.useState(false);
  const [full, setFull] = React.useState(false);
  const events = deadlineEvents(state);
  const [picked, setPicked] = React.useState<string | null>(null);
  // 고른 지원 건 → 마지막으로 실행한 지원 건 → 아직 안 보낸 지원 건 순서로 보여 준다
  const next = events.find((e) => e.event_id === picked) ?? events.find((e) => e.event_id === deadlineRun(state)?.event_id)
    ?? events.find((e) => !state?.runs.some((r) => r.event_id === e.event_id)) ?? events[0];

  const run = deadlineRun(state, next?.event_id);
  const draft = run?.result.draft?.kind === "deadline_checklist" ? run.result.draft : undefined;
  const summary = draft ? summarizeChecklist(draft.body) : null;
  const decision = run?.result.decision;

  const send = async (eventId: string) => {
    setPicked(eventId);
    setBusy(true);
    try {
      const done = await waitRun((await sendEvent(userId, eventId)).id);
      const d = done.result.decision;
      if (d) (d.action === "ACTION" ? toast.success : d.action === "HOLD" ? toast.warning : toast)(d.action === "ACTION" ? "마감 D-3 체크리스트를 준비했어요." : d.reason);
      else if (done.status === "실패") toast.error("체크리스트를 만들지 못했어요.", { description: done.result.error });
      await refresh();
    } catch (e) {
      const msg = e instanceof BackendError && e.status === 429 ? `이 세션의 체험 횟수 ${state?.run_limit ?? 30}회를 다 썼어요. '이 세션 초기화'는 기록만 지우고 횟수는 그대로예요.`
        : e instanceof BackendError && (e.status === 502 || e.status === 504) ? "서버가 잠들어 있었어요. 잠시 뒤 한 번 더 눌러 주세요."
        : e instanceof BackendError && e.status === 404 ? `실제 백엔드 ${userId}는 이 공고를 관심 공고로 등록하지 않았어요.`
        : e instanceof Error ? e.message : String(e);
      toast.error("보내지 못했어요.", { description: msg });
    } finally {
      setBusy(false);
    }
  };

  const decideChecklist = async (approved: boolean) => {
    if (!run) return;
    setBusy(true);
    try {
      const done = await decide(run.id, approved);
      recordSent(update, done, done.result.draft ?? draft);
      if (done.status === "발송됨") toast.success("승인했어요. 보낸 기록에 남겼어요(실제 메일은 보내지 않아요).", { description: done.result.slack === "보냄" ? "슬랙 시연 채널에도 리마인더를 보냈어요." : undefined });
      else if (done.status === "거절") toast.message("거절했어요. 보내지 않아요.");
      else toast.warning(`처리되지 않았어요: ${done.status}`, { description: done.result.outcome_reason });
    } catch (e) {
      toast.error("처리하지 못했어요.", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const picker = events.length > 1 && (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-[12px] text-muted">
      <span>예제 지원 건</span>
      <NativeSelect value={next?.event_id} onChange={(e) => setPicked(e.target.value)} className="h-8 w-auto min-w-[160px] text-[13px]" aria-label="예제 지원 건">
        {events.map((e) => <option key={e.event_id} value={e.event_id}>{e.job_id}{state?.runs.some((r) => r.event_id === e.event_id) ? " (보냄)" : ""}</option>)}
      </NativeSelect>
    </div>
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
  } else if (events.length === 0) {
    body = <p className="text-[13px] text-muted">실제 백엔드 {userId}에는 예제 마감 사건이 없어요. 서버를 최신 버전으로 배포했는지 확인해 주세요.</p>;
  } else if (run?.status === "처리 중" || (busy && !run)) {
    body = <p className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-4 animate-spin" />마감을 확인하는 중이에요…</p>;
  } else if (draft && summary) {
    const left = summary.items.filter((i) => !i.done).length;
    body = (
      <div className={`rounded-[12px] border p-4 ${run?.status === "승인 대기" ? "border-primary/40 bg-primary-surface/40" : "border-border bg-surface-2/50"}`}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[run!.status] ?? "neutral"} size="sm">{run!.status === "발송됨" && <CheckCircle2 />}{run!.status}</Badge>
          {summary.daysLeft !== null && <Badge tone="error" size="sm">D-{summary.daysLeft}</Badge>}
          <span className="text-[14px] font-semibold">{summary.title ?? run!.job_id}</span>
          <Badge tone="outline" size="sm">모델 없이 작성</Badge>
        </div>
        {summary.deadline && <p className="mt-2 text-[13px] text-fg-2">접수 마감 <b className="font-medium text-fg">{summary.deadline}</b> · 남은 할 일 {left}개</p>}
        <ul className="mt-3 space-y-1.5 text-[13px]">
          {summary.items.map((item) => (
            <li key={`${item.group}-${item.text}`} className="flex gap-2">
              {item.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted" />}
              <span className={`min-w-0 ${item.done ? "text-muted line-through" : ""}`}><span className="text-[12px] text-muted">{item.group} · </span>{item.text}</span>
            </li>
          ))}
        </ul>
        {full && <DraftText className="mt-3 max-h-[360px] overflow-auto rounded-[10px] border border-border bg-surface p-3 font-sans text-[13px] leading-6 whitespace-pre-wrap scroll-thin" draft={draft} />}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="xs" variant="secondary" onClick={() => setFull((v) => !v)}>{full ? <ChevronUp /> : <ChevronDown />}{full ? "접기" : "체크리스트 전체 보기"}</Button>
          {run!.status === "발송됨" && <span className="text-[12px] text-muted">{draft.recipient}에게 보낸 것으로 기록했어요(모의 발송){run!.result.slack === "보냄" ? " · 슬랙 시연 채널 리마인더 1건" : ""}</span>}
          {run!.status === "거절" && <Button size="xs" variant="ghost" onClick={() => send(run!.event_id)} disabled={busy} loading={busy}><RotateCcw />다시 만들기</Button>}
          {run!.status === "승인 대기" && (
            <div className="ml-auto flex gap-2">
              <Button size="xs" onClick={() => decideChecklist(true)} disabled={busy} loading={busy}><CheckCircle2 />승인하고 리마인더 받기</Button>
              <Button size="xs" variant="secondary" onClick={() => decideChecklist(false)} disabled={busy}><XCircle />거절</Button>
            </div>
          )}
        </div>
      </div>
    );
  } else if (decision?.action === "HOLD" && run?.event_id === next?.event_id) {
    body = (
      <Callout tone="warning" title="마감일을 알 수 없어요">
        <p>{decision.reason}</p>
        {run.result.missing?.length ? <p className="mt-1">확인할 것: <b className="font-semibold">{run.result.missing.join(", ")}</b></p> : null}
      </Callout>
    );
  } else {
    body = (
      <div className="flex items-start gap-4 rounded-[12px] bg-surface-2/60 p-4">
        <Sig size={44} mood="cheer" className="shrink-0" />
        <div className="min-w-0 flex-1 text-[13px] text-fg-2">
          {decision && run?.event_id === next?.event_id && <p className="mb-2">{decision.reason}</p>}
          <p>작성 중인 지원 건의 <b className="font-medium text-fg">접수 마감 3일 전</b> 아침에 남은 할 일을 챙겨 드릴게요. 이미 냈거나 아직 멀면 조용히 넘어가요.</p>
          {next && <Button size="xs" className="mt-3" onClick={() => send(next.event_id)} disabled={busy} loading={busy}><AlarmClock />마감 3일 전으로 시간 이동 (시연 · {next.job_id})</Button>}
        </div>
      </div>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        icon={<AlarmClock className="size-[18px] text-primary" />}
        title="마감 D-3 알림"
        desc="마감이 3일 안으로 다가온 지원 건의 남은 할 일을 정리해요. 승인 전까지 아무것도 보내지 않아요."
        action={<Badge tone="outline" size="sm" title="목업이 아니라 파이썬 백엔드가 실제로 판단한 결과예요"><Server />실제 백엔드 · {userId}</Badge>}
      />
      <div className="px-5 pb-5"><EarlyDeadlines />{picker}{body}</div>
    </Card>
  );
}
