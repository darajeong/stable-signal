"use client";
/** 시그가 메일에서 고른 공고(backend/app/mail_pick.py). '지원 관리 › 공고별 지원 준비'에 보이고, 누르면 그 공고의 지원 준비 화면(mail-pick-screen.tsx)이 열린다 */
import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, ExternalLink, Loader2, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { MailAnchor } from "@/components/jobs/mail-anchor";
import { Badge, MockBadge } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { factsOf, mailLabel, mailsKey, nameOf, sendPick, slackState, type MailPick, type MailPicks, type Mails } from "@/features/backend/mails";
import { checkedAt } from "@/features/backend/real-postings";
import { seoulDay } from "@/lib/schedule";
import { cn } from "@/lib/utils";

const FEW_PICKS = 5;
const reason = (e: unknown) => ({ description: e instanceof Error && e.message ? e.message : undefined });

/** '메일 보기'. 메일을 보여 주는 곳마다 오른쪽 끝에 같은 모양으로 둔다 */
export function MailLink({ href, className }: { href: string; className?: string }) {
  return <MailAnchor href={href} className={cn("inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-primary hover:underline", className)}>{mailLabel(href)}<ExternalLink className="size-3.5" aria-hidden /></MailAnchor>;
}

/** 고르는 기준. 이 목록과 홈의 시그가 고른 공고 아래에 똑같이 적는다 */
export const PICK_RULE = "채용 메일 한 통마다, 그 안의 공고를 내 프로젝트와 희망 조건에 비교해 가장 잘 맞는 하나를 골라요. 맞는 것이 없으면 고르지 않아요.";

/** 시그가 고른 공고 목록과, 조용히 넘긴 메일의 이유 */
export function PickedPostings({ pick, account, example }: { pick: MailPicks; account: string | null; example?: boolean }) {
  const [all, setAll] = React.useState(false);
  const { picks, quiet } = pick, queryKey = mailsKey(account);
  return (
    <section aria-labelledby="picked-heading">
      <h2 id="picked-heading" className="flex scroll-mt-24 items-center gap-2 text-[17px] font-semibold"><span>시그가 고른 공고 <span className="num text-primary">{picks.length}</span></span>{example && <MockBadge label="예시" />}</h2>
      <p className="mt-1 mb-3 text-[13px] text-fg-2">{PICK_RULE}</p>
      {pick.working && <p role="status" className="flex items-center gap-2 pb-3 text-[13px] text-primary"><Loader2 className="size-4 animate-spin" aria-hidden />메일 속 공고를 내 경력과 비교하고 있어요.</p>}
      {picks.length > 0 && !pick.slack && <p className="pb-3 text-[13px] text-fg-2">슬랙을 연결하면 고를 때마다 바로 알려 드려요. <Link href="/settings#slack" className="font-medium text-primary hover:underline">내 슬랙 연결하기</Link></p>}
      {picks.length > 0 && (
        <ul className="space-y-3">
          {(all ? picks : picks.slice(0, FEW_PICKS)).map((p) => <PickRow key={p.id} p={p} canSend={pick.slack} queryKey={queryKey} />)}
        </ul>
      )}
      {picks.length > FEW_PICKS && <button type="button" onClick={() => setAll(!all)} className="pt-3 text-[13px] font-medium text-primary hover:underline">{all ? "접기" : `지난 추천 ${picks.length - FEW_PICKS}개 더 보기`}</button>}
      {(quiet.length > 0 || pick.empty > 0) && (
        <details className="mt-4 rounded-[14px] border border-border bg-surface px-5 py-3">
          <summary className="cursor-pointer text-[13px] text-fg-2">조용히 넘긴 메일 <b className="num font-semibold">{quiet.length + pick.empty}</b>통 <span className="text-muted">· 맞는 공고가 없어서 알리지 않았어요</span></summary>
          <ul className="mt-2 divide-y divide-border">
            {quiet.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 py-2.5 text-[13px]">
                <span className="min-w-0"><span className="block">{p.why}</span><span className="block text-[12px] text-muted">{p.source} · {checkedAt({ checked_at: p.received_at })} · 공고 {p.total}개</span></span>
                <Link href={`/jobs/mail?pick=${p.id}`} className="shrink-0 text-[12px] font-medium text-primary hover:underline">살펴보기</Link>
              </li>
            ))}
            {pick.empty > 0 && <li className="py-2.5 text-[13px] text-muted">공고가 들어 있지 않은 이벤트·안내 메일 {pick.empty}통</li>}
          </ul>
        </details>
      )}
    </section>
  );
}

function PickRow({ p, canSend, queryKey }: { p: MailPick; canSend: boolean; queryKey: ReturnType<typeof mailsKey> }) {
  const client = useQueryClient();
  const [busy, setBusy] = React.useState(false);
  const best = p.best!;
  const facts = factsOf(best);
  const over = !!best.day && best.day < seoulDay();
  const sent = slackState(p.slack);
  const href = `/jobs/mail?pick=${p.id}`;
  const send = async () => {
    setBusy(true);
    try {
      const { slack } = await sendPick(p.id);
      client.setQueryData<Mails>(queryKey, (old) => old?.pick ? { ...old, pick: { ...old.pick, picks: old.pick.picks.map((x) => (x.id === p.id ? { ...x, slack } : x)) } } : old);
      if (slack === "보냄") toast.success("슬랙으로 보냈어요."); else if (slack === "보내는 중") toast("지금 보내고 있어요. 잠시만 기다려 주세요."); else toast.error("슬랙으로 보내지 못했어요.", { description: "환경설정 › 연동에서 슬랙 연결을 확인해 주세요." });
    } catch (e) { toast.error("슬랙으로 보내지 못했어요.", reason(e)); }
    finally { setBusy(false); }
  };
  return (
    <li className="rounded-[14px] border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
          <span>{p.source} · {checkedAt({ checked_at: p.received_at })} · {p.total > 1 ? `공고 ${p.total}개 중 1개` : "공고 1개"}</span>
          {over && <Badge size="sm" tone="neutral">마감 지남</Badge>}
          {sent && <Badge size="sm" tone={sent.tone}>{sent.label}</Badge>}
        </div>
        <MailLink href={p.mail} />
      </div>
      <Link href={href} className="mt-1.5 block text-[16px] leading-snug font-semibold hover:text-primary">{nameOf(best)}</Link>
      {facts && <p className="mt-0.5 text-[13px] text-fg-2">{facts}</p>}
      <ul className="mt-2.5 space-y-1 text-[13px]">
        {p.reasons.map((r) => <li key={r.text} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /><span>{r.text}{r.from && <span className="text-muted"> ({r.from})</span>}</span></li>)}
      </ul>
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <Link href={href} className={buttonVariants({ size: "sm" })}>지원 준비하기<ArrowRight /></Link>
        {canSend && !sent?.done && <Button size="sm" variant="secondary" onClick={() => void send()} disabled={busy}><MessageSquare />{busy ? "보내는 중…" : p.slack ? "슬랙으로 다시 보내기" : "슬랙으로 보내기"}</Button>}
      </div>
    </li>
  );
}
