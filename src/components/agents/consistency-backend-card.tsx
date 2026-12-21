"use client";
/**
 * 경력기술서 스튜디오 · 사건 6 일관성 검사를 실제 백엔드로 돌리는 카드 (노션 사건 6 'studio 저장 버튼 → 백엔드 연결').
 * - 스튜디오 '버전 저장'을 누르면(STUDIO_SAVED_EVENT) 고른 예제 지원서의 저장 사건(RESUME_SAVED)을 백엔드로 보낸다.
 *   같은 사건의 수정안이 이미 승인 대기면 다시 보내지 않는다(세션 체험 횟수 절약).
 * - 백엔드는 예제 지원서 파일(data/submissions)끼리 비교한다. 편집 중인 문서 본문은 보내지 않는다.
 * - 승인해도 지원서 파일은 고치지 않고, 모의 발송함과 화면 '보낸 기록'에 1건 남긴다(12/17 팀 결정).
 * - 저장 사건이 없는 사용자(U2, U4)와 서버가 꺼진 경우에는 짧은 안내만 보이고 목업 화면은 그대로다.
 * - 12/21 화면: 큰 카드 대신, 숫자가 다른 곳이 있거나(ACTION) 확인이 필요할 때(HOLD)만 알림 한 줄을 보이고
 *   [확인하기]로 수정 전·후와 승인/거절을 펼친다. 비교 중이면 짧은 한 줄, 같으면(SILENT)·서버 꺼짐·사건 없음은 안 보인다(결과는 토스트로 알림).
 *   보내기·승인·거절 동작은 그대로다.
 */
import * as React from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Loader2, RotateCcw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge, Callout, NativeSelect } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useData } from "@/stores/data";
import { BackendError, sendEvent, waitRun } from "@/features/backend/client";
import { recordSent, useBackendState } from "@/features/backend/use-backend";
import { consistencyItems, savedEvents, savedRun, STUDIO_SAVED_EVENT } from "@/features/backend/consistency";
import { DraftText } from "@/components/agents/draft-text";

const STATUS_TONE: Record<string, "primary" | "success" | "error" | "neutral"> = { "승인 대기": "primary", 발송됨: "success", 거절: "error", 무효: "error", 실패: "error", 완료: "neutral" };

export function ConsistencyBackendCard({ className }: { className?: string }) {
  const { userId, state, refresh, decide } = useBackendState();
  const update = useData((s) => s.update);
  const [busy, setBusy] = React.useState(false);
  const [full, setFull] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const events = savedEvents(state);
  const [picked, setPicked] = React.useState<string | null>(null);
  const eventId = picked && events.some((e) => e.event_id === picked) ? picked : events[0]?.event_id;
  const run = eventId ? savedRun(state, eventId) : undefined;
  const items = consistencyItems(run);

  const check = async (fromSave: boolean) => {
    if (!eventId || busy) return;
    if (run?.status === "승인 대기") {
      if (fromSave) toast.message("실제 백엔드에 승인 대기 중인 일관성 수정안이 이미 있어요.", { description: "위 알림의 [확인하기]에서 승인하거나 거절해 주세요." });
      return;
    }
    setBusy(true);
    try {
      const done = await waitRun((await sendEvent(userId, eventId)).id);
      const d = done.result.decision;
      if (d?.action === "ACTION") toast.warning("실제 백엔드: 지원서끼리 수치가 다른 곳이 있어요.", { description: d.reason });
      else if (d?.action === "HOLD") toast.warning("실제 백엔드: 어느 수치가 맞는지 확인이 필요해요.", { description: d.reason });
      else if (d) toast.success("실제 백엔드: 다른 지원서와 수치가 모두 같아요.");
      else if (done.status === "실패") toast.error("일관성 검사를 하지 못했어요.", { description: done.result.error });
      await refresh();
    } catch (e) {
      const msg = e instanceof BackendError && e.status === 429 ? `이 세션의 체험 횟수 ${state?.run_limit ?? 30}회를 다 썼어요. '이 세션 초기화'는 기록만 지우고 횟수는 그대로예요.`
        : e instanceof BackendError && (e.status === 502 || e.status === 504) ? "서버가 잠들어 있었어요. 잠시 뒤 한 번 더 저장해 주세요."
        : e instanceof Error ? e.message : String(e);
      toast.error("실제 백엔드로 보내지 못했어요.", { description: msg });
    } finally {
      setBusy(false);
    }
  };

  // 스튜디오 '버전 저장' → 실제 백엔드 저장 사건
  const checkRef = React.useRef(check);
  React.useEffect(() => { checkRef.current = check; });
  React.useEffect(() => {
    const fn = () => { void checkRef.current(true); };
    window.addEventListener(STUDIO_SAVED_EVENT, fn);
    return () => window.removeEventListener(STUDIO_SAVED_EVENT, fn);
  }, []);

  const decideFix = async (approved: boolean) => {
    if (!run) return;
    setBusy(true);
    try {
      const done = await decide(run.id, approved);
      recordSent(update, done, done.result.draft ?? run.result.draft);
      if (done.status === "발송됨") toast.success("승인했어요. 수정 완료로 기록했어요.", { description: "지원서 파일은 바꾸지 않고 보낸 기록에만 남겨요(모의)." });
      else if (done.status === "거절") toast.message("거절했어요. 아무것도 기록하지 않아요.");
      else toast.warning(`처리되지 않았어요: ${done.status}`, { description: done.result.outcome_reason });
    } catch (e) {
      toast.error("처리하지 못했어요.", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  // 비교 중: 짧은 한 줄
  if (busy && !run?.result.decision) {
    return <p className={`flex items-center gap-2 text-[12px] text-muted ${className ?? ""}`}><Loader2 className="size-3.5 animate-spin" />다른 지원서와 숫자를 비교하는 중이에요…</p>;
  }
  // 알릴 것이 있을 때만: 숫자가 다름(ACTION, 아직 처리 전) 또는 어느 숫자가 맞는지 확인 필요(HOLD)
  const decision = run?.result.decision;
  const conflict = decision?.action === "ACTION" && !!run?.result.draft && run.status === "승인 대기";
  const hold = decision?.action === "HOLD";
  if (!run || (!conflict && !hold)) return null;

  const summary = conflict
    ? <>다른 지원서와 숫자가 다른 곳이 <b className="font-semibold">{items.length}곳</b> 있어요 — {items.map((i) => {
        const wrong = i.fix_doc ? i.values[i.fix_doc]?.join(", ") : undefined;
        return `${i.project}${wrong && i.right ? ` (${wrong} → 원본 ${i.right.join(", ")})` : ""}`;
      }).join(", ")}</>
    : <>어느 숫자가 맞는지 원본 기록에서 찾지 못했어요. 확인이 필요해요.</>;

  return (
    <div className={`rounded-[12px] border border-warning/40 bg-warning-surface/60 ${className ?? ""}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[13px]">
        <AlertTriangle className="size-4 shrink-0 text-warning" />
        <span className="min-w-0 flex-1">{summary}</span>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
          {open ? <>접기<ChevronUp className="size-3.5" /></> : <>확인하기<ArrowRight className="size-3.5" /></>}
        </button>
      </div>
      {open && (
        <div className="border-t border-warning/30 bg-surface px-4 py-4">
          {events.length > 1 && (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-[12px] text-muted">
              <span>비교한 지원서</span>
              <NativeSelect value={eventId} onChange={(e) => setPicked(e.target.value)} className="h-8 w-auto min-w-[160px] text-[13px]" aria-label="비교한 지원서">
                {events.map((e) => <option key={e.event_id} value={e.event_id}>{e.job_id} 지원서</option>)}
              </NativeSelect>
            </div>
          )}
          {hold ? (
            <Callout tone="warning" title="어느 숫자가 맞는지 원본 기록에서 찾지 못했어요">
              <p>{decision?.reason}</p>
              {run.result.missing?.length ? <p className="mt-1">확인할 것: <b className="font-semibold">{run.result.missing.join(", ")}</b></p> : null}
            </Callout>
          ) : (
            <>
              <p className="text-[13px] text-fg-2">{decision?.reason} 승인하면 원본 기록에 맞춘 수정안을 보낸 기록에 남겨요.</p>
              <ul className="mt-3 space-y-3">
                {items.map((item) => (
                  <li key={item.project + item.docs.join()} className="rounded-[10px] border border-border bg-surface p-3 text-[13px]">
                    <div className="font-semibold">{item.project}</div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-fg-2">
                      {item.docs.map((doc) => (
                        <span key={doc}>{doc} 지원서: <b className={doc === item.fix_doc ? "font-semibold text-error" : "font-semibold text-fg"}>{item.values[doc]?.join(", ")}</b></span>
                      ))}
                      {item.right && <span>원본 기록: <b className="font-semibold text-success">{item.right.join(", ")}</b> <span className="text-muted">[{item.source[0]?.ref}]</span></span>}
                    </div>
                    {item.before && item.after && (
                      <div className="mt-2 grid gap-1.5 text-[12px] leading-5">
                        <p className="rounded-[8px] bg-error-surface px-2.5 py-1.5"><span className="text-muted">고치기 전 · </span>{item.before}</p>
                        <p className="rounded-[8px] bg-success-surface px-2.5 py-1.5"><span className="text-muted">고친 뒤 · </span>{item.after}</p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              {full && run.result.draft && <DraftText className="mt-3 max-h-[320px] overflow-auto rounded-[10px] border border-border bg-surface p-3 font-sans text-[12px] leading-5 whitespace-pre-wrap scroll-thin" draft={run.result.draft} />}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="xs" variant="secondary" onClick={() => setFull((v) => !v)}>{full ? <ChevronUp /> : <ChevronDown />}{full ? "접기" : "수정안 전체 보기"}</Button>
                <Badge tone={STATUS_TONE[run.status] ?? "neutral"} size="sm">{run.status}</Badge>
                <div className="ml-auto flex gap-2">
                  <Button size="xs" onClick={() => decideFix(true)} disabled={busy} loading={busy}><CheckCircle2 />승인</Button>
                  <Button size="xs" variant="secondary" onClick={() => decideFix(false)} disabled={busy}><XCircle />거절</Button>
                </div>
              </div>
            </>
          )}
          {hold && <div className="mt-3"><Button size="xs" variant="ghost" onClick={() => check(false)} disabled={busy} loading={busy}><RotateCcw />다시 검사</Button></div>}
        </div>
      )}
    </div>
  );
}
