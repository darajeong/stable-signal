"use client";
/** 실제 공고를 시그에게 맡기는 카드. 판단과 글쓰기는 서버가 하고(1~3분), 승인은 알림·발송에서 한다. */
import * as React from "react";
import Link from "next/link";
import { Loader2, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { DraftText } from "@/components/agents/draft-text";
import { sendEvent, waitRun, type BackendRun } from "@/features/backend/client";
import { DECISION_SHORT } from "@/features/backend/demo-events";
import { checkedAt, readRealPosting, realPostingOf, realRunOf } from "@/features/backend/real-postings";
import { useAccountId, useBackendState } from "@/features/backend/use-backend";
import { useMe } from "@/stores/data";

const TONE = { ACTION: "success", SILENT: "neutral", HOLD: "warning" } as const;
const say = (e: unknown) => toast.error("시그에게 맡기지 못했어요.", { description: e instanceof Error ? e.message : String(e) });

export function SigCard({ url }: { url: string }) {
  const { userId, state, error, waking, loading, refresh } = useBackendState();
  const accountId = useAccountId();
  const { user } = useMe();
  const [reading, setReading] = React.useState(false);
  const [sent, setSent] = React.useState<BackendRun | null>(null);
  const posting = realPostingOf(state, url);
  const run = sent ?? realRunOf(state, posting);
  const working = run?.status === "처리 중" ? run.id : null;

  // 화면을 나갔다 와도 처리 중인 실행을 이어서 기다린다
  React.useEffect(() => {
    if (!working) return;
    let alive = true;
    waitRun(working).then(async (done) => { if (alive) { setSent(done); await refresh(); } }).catch((e) => { if (alive) { setSent(null); say(e); } });
    return () => { alive = false; };
  }, [working, refresh]);

  const start = async () => {
    setReading(true);
    try {
      const read = await readRealPosting(userId, url);
      if (read.found === "그대로" && run && run.status !== "실패") toast.message("공고가 그대로예요.", { description: "바뀐 곳이 없어 다시 쓰지 않았어요." });
      else setSent(await sendEvent(userId, read.event_id));
      await refresh();
    } catch (e) {
      say(e);
    } finally {
      setReading(false);
    }
  };

  const decision = run?.result.decision;
  const draft = run?.result.draft;
  const busy = reading || !!working;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
        <Sparkles className="size-4 text-primary" />시그에게 맡기기
        <Badge tone="outline" size="sm">{accountId ? "내 경력으로" : `가상 사용자 ${user.name}의 경력으로`}</Badge>
        {run && !working && <Badge tone="neutral" size="sm">{run.status}</Badge>}
        {decision && <Badge tone={TONE[decision.action]} size="sm">{DECISION_SHORT[decision.action]}</Badge>}
      </div>
      <p className="mt-1.5 text-[13px] text-fg-2" role="status">
        {reading ? "공고를 읽고 요건을 나누고 있어요…"
          : working ? "경력에서 근거를 찾고 글을 준비하고 있어요. 1~3분 걸려요. 이 화면을 나가도 계속돼요."
          : run?.status === "실패" ? run.result.error ?? "처리하지 못했어요. 다시 맡겨 주세요."
          : decision ? decision.reason
          : error ? `서버에 연결하지 못했어요. (${error})`
          : "공고의 요건마다 경력에서 근거를 찾고, 지원할 만하면 경력기술서 수정안을 준비해요. 공고가 바뀌면 달라진 점만 다시 챙겨요."}
      </p>
      {!busy && run && (
        <p className="mt-1 text-[12px] text-muted">
          {accountId ? "매일 아침 8시가 지나면 제가 다시 읽어요. 바뀌면 달라진 점을 챙겨 둘게요." : "로그인하고 맡기면 매일 아침 제가 다시 읽고, 바뀐 점을 챙겨 둬요."}
          {checkedAt(posting) && ` 마지막 확인 ${checkedAt(posting)}`}
        </p>
      )}
      {!busy && draft && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[13px] font-medium text-primary">{draft.subject} 보기</summary>
          <DraftText draft={draft} className="mt-2 max-h-[420px] overflow-auto rounded-[10px] border border-border bg-surface-2 p-4 font-sans text-[13px] leading-relaxed whitespace-pre-wrap scroll-thin" />
        </details>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {run?.status === "승인 대기" && !busy && <Link href="/inbox?tab=approvals" className={buttonVariants({ size: "sm" })}>확인하고 승인하기</Link>}
        <Button size="sm" variant={run ? "secondary" : "primary"} onClick={start} disabled={busy || loading || waking || !state}>
          {busy || waking ? <Loader2 className="animate-spin" /> : run ? <RotateCcw /> : <Sparkles />}
          {waking ? "서버 깨우는 중" : busy ? "진행 중" : !run ? "이 공고 맡기기" : run.status === "실패" ? "다시 맡기기" : "공고가 바뀌었는지 확인"}
        </Button>
      </div>
    </Card>
  );
}
