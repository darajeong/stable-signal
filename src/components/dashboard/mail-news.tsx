"use client";
/**
 * 홈: 채용 사이트 알림 메일에서 찾은 소식. 환경설정에서 메일 읽기를 켠 사람에게 보인다.
 * - 공고 고르기를 켰으면 메일마다 내 경력과 가장 잘 맞는 하나(backend/app/mail_pick.py)와, 조용히 넘긴 메일의 이유
 * - 지켜보던 공고가 바뀌었거나 마감이 가까운 소식(backend/app/alert_mails.py). 고르기를 끈 사람에게는 새 공고도 여기에 보인다
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Loader2, Mail, MessageSquare, Target, X } from "lucide-react";
import { toast } from "sonner";
import { ANALYZE_KEY } from "@/components/dashboard/analyze-input";
import { Badge, Card, CardHeader } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { askAgainIn, checkMails, factsOf, mailsKey, nameOf, newsNote, readMails, sendPick, slackState, sortNews, type MailNews, type MailPick, type MailPicks, type Mails } from "@/features/backend/mails";
import { checkedAt } from "@/features/backend/real-postings";
import { useAccountId } from "@/features/backend/use-backend";
import type { ImportedJob } from "@/features/job-import/parse";
import { seoulDay } from "@/lib/schedule";
import { cn } from "@/lib/utils";

const FEW = 5, FEW_PICKS = 3;
const HIDE_KEY = "ss-mail-invite-hidden";
const reason = (e: unknown) => ({ description: e instanceof Error && e.message ? e.message : undefined });

export function MailNewsCard() {
  const account = useAccountId();
  return account ? <News key={account} account={account} /> : null; // 게스트에게는 서버를 깨우지 않는다
}

function News({ account }: { account: string }) {
  const client = useQueryClient();
  const queryKey = mailsKey(account);
  const { data } = useQuery({ queryKey, queryFn: readMails, retry: 1, refetchInterval: (query) => askAgainIn(query.state.data) });
  const [busy, setBusy] = React.useState(false);
  const [all, setAll] = React.useState(false);
  const shown = !!data?.on;
  React.useEffect(() => { // 슬랙의 '이어서 준비하기'로 들어왔으면, 이 칸이 생긴 뒤에 자리로 옮긴다
    if (shown && window.location.hash === "#mail-news") document.getElementById("mail-news")?.scrollIntoView();
  }, [shown]);
  if (!data) return null;
  if (!data.on) return data.ready ? <Invite /> : null;
  const check = async () => {
    setBusy(true);
    try { client.setQueryData(queryKey, await checkMails()); }
    catch (e) { toast.error("메일을 확인하지 못했어요.", reason(e)); }
    finally { setBusy(false); }
  };
  const pick = data.pick?.on ? data.pick : null;
  // 고르기를 켰으면 새 공고는 위에서 하나로 추려 보여 준다. 같은 공고를 두 번 늘어놓지 않는다
  const news = sortNews(data.items).filter((item) => !pick || item.kind !== "새 공고");
  const nothing = news.length === 0 && !pick?.picks.length && !pick?.quiet.length && !pick?.working;
  const last = data.checked_at ? ` 마지막 확인 ${checkedAt(data)}` : "";
  return (
    <Card id="mail-news" className="scroll-mt-24">
      <CardHeader icon={<Mail className="size-[18px] text-primary" />} title="메일로 온 공고"
        desc={`${pick ? "채용 사이트 메일이 오면 내 경력과 비교해, 가장 잘 맞는 하나만 골라요." : "채용 사이트 알림 메일에서 바뀐 공고와 마감, 새 공고를 찾아요."}${last}`}
        action={<Button size="xs" variant="secondary" onClick={() => void check()} disabled={busy || pick?.working}>{busy ? "확인하는 중…" : "지금 확인"}</Button>} />
      {data.error && <p role="status" className="px-5 pb-3 text-[13px] text-warning">{data.error}</p>}
      {data.pick?.ready && !data.pick.on && (
        <div className="mx-5 mb-4 flex flex-wrap items-center gap-3 rounded-[12px] bg-primary-surface/60 px-4 py-3 text-[13px]">
          <Target className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 flex-1 basis-[220px]">공고가 많아도 내 경력과 가장 잘 맞는 하나만 골라 이유와 함께 알려 드릴 수 있어요.</span>
          <Link href="/settings#mail-pick" className={buttonVariants({ size: "xs" })}>켜기</Link>
        </div>
      )}
      {pick && <Picks pick={pick} queryKey={queryKey} />}
      {nothing && !data.error && <p className="px-5 pb-5 text-[13px] text-muted">{data.checked_at ? "최근 2주 동안 온 소식이 없어요." : "아직 메일을 확인하기 전이에요."}</p>}
      {news.length > 0 && (
        <section className={cn(pick && "border-t border-border pt-3")} aria-label="공고 소식">
          {pick && <h3 className="px-5 text-[13px] font-semibold">바뀐 공고와 마감 <span className="num text-primary">{news.length}</span></h3>}
          <ul className="divide-y divide-border px-5 pb-3">
            {(all ? news : news.slice(0, FEW)).map((item) => <Row key={`${item.mail} ${item.kind} ${item.title}`} item={item} />)}
          </ul>
        </section>
      )}
      {news.length > FEW && <button type="button" onClick={() => setAll(!all)} className="px-5 pb-4 text-[13px] text-primary hover:underline">{all ? "접기" : `나머지 ${news.length - FEW}건 더 보기`}</button>}
    </Card>
  );
}

/** 메일 읽기를 아직 켜지 않은 사람에게 한 줄로 알린다. 닫으면 이 브라우저에서 다시 보이지 않는다 */
function Invite() {
  const [hidden, setHidden] = React.useState(() => window.localStorage.getItem(HIDE_KEY) === "1");
  if (hidden) return null;
  return (
    <Card className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-[13px]">
      <Mail className="size-[18px] shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 basis-[240px]">채용 사이트가 보낸 메일을 대신 읽고, 내 경력과 가장 잘 맞는 공고 하나만 골라 드려요.</span>
      <span className="flex shrink-0 items-center gap-1">
        <Link href="/settings#mails" className={buttonVariants({ size: "xs" })}>켜러 가기</Link>
        <button type="button" onClick={() => { window.localStorage.setItem(HIDE_KEY, "1"); setHidden(true); }} aria-label="이 안내 닫기" className="rounded-[8px] p-1.5 text-muted hover:bg-surface-2 hover:text-fg"><X className="size-4" /></button>
      </span>
    </Card>
  );
}

function Picks({ pick, queryKey }: { pick: MailPicks; queryKey: ReturnType<typeof mailsKey> }) {
  const [all, setAll] = React.useState(false);
  const { picks, quiet } = pick;
  return (
    <>
      {pick.working && <p role="status" className="flex items-center gap-2 px-5 pb-3 text-[13px] text-primary"><Loader2 className="size-4 animate-spin" aria-hidden />메일 속 공고를 내 경력과 비교하고 있어요.</p>}
      {picks.length > 0 && !pick.slack && <p className="px-5 pb-3 text-[12px] text-muted">슬랙을 연결하면 고를 때마다 바로 알려 드려요. <Link href="/settings#slack" className="font-medium text-primary hover:underline">내 슬랙 연결하기</Link></p>}
      {picks.length > 0 && (
        <ul className="space-y-3 px-5 pb-4">
          {(all ? picks : picks.slice(0, FEW_PICKS)).map((p) => <PickRow key={p.id} p={p} canSend={pick.slack} queryKey={queryKey} />)}
        </ul>
      )}
      {picks.length > FEW_PICKS && <button type="button" onClick={() => setAll(!all)} className="px-5 pb-4 text-[13px] text-primary hover:underline">{all ? "접기" : `지난 추천 ${picks.length - FEW_PICKS}개 더 보기`}</button>}
      {(quiet.length > 0 || pick.empty > 0) && (
        <details className="border-t border-border px-5 py-3">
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
    </>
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
      if (slack === "보냄") toast.success("슬랙으로 보냈어요."); else if (slack === "보내는 중") toast("지금 보내고 있어요. 잠시만 기다려 주세요."); else toast.error("슬랙으로 보내지 못했어요.", { description: "환경설정 › 알림에서 슬랙 연결을 확인해 주세요." });
    } catch (e) { toast.error("슬랙으로 보내지 못했어요.", reason(e)); }
    finally { setBusy(false); }
  };
  return (
    <li className="rounded-[14px] border border-border p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
        <span>{p.source} · {checkedAt({ checked_at: p.received_at })} · {p.total > 1 ? `공고 ${p.total}개 중 1개` : "공고 1개"}</span>
        {over && <Badge size="sm" tone="neutral">마감 지남</Badge>}
        {sent && <Badge size="sm" tone={sent.tone} className="sm:ml-auto">{sent.label}</Badge>}
      </div>
      <Link href={href} className="mt-1.5 block text-[16px] leading-snug font-semibold hover:text-primary">{nameOf(best)}</Link>
      {facts && <p className="mt-0.5 text-[13px] text-fg-2">{facts}</p>}
      <ul className="mt-2.5 space-y-1 text-[13px]">
        {p.reasons.map((r) => <li key={r.text} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /><span>{r.text}{r.from && <span className="text-muted"> ({r.from})</span>}</span></li>)}
      </ul>
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <Link href={href} className={buttonVariants({ size: "sm" })}>지원 준비하기<ArrowRight /></Link>
        {canSend && !sent?.done && <Button size="sm" variant="secondary" onClick={() => void send()} disabled={busy}><MessageSquare />{busy ? "보내는 중…" : p.slack ? "슬랙으로 다시 보내기" : "슬랙으로 보내기"}</Button>}
        <a href={p.mail} target="_blank" rel="noreferrer" className="ml-1 text-[12px] text-muted underline-offset-2 hover:text-fg hover:underline">메일 보기</a>
      </div>
    </li>
  );
}

/** 회사 채용 목록에서 찾은 같은 공고를 불러와 분석한다. 그 화면에서 시그에게 맡길 수 있다 */
export function useOpenFound() {
  const router = useRouter();
  const [opening, setOpening] = React.useState(false);
  const open = async (url: string) => {
    setOpening(true);
    try {
      const response = await fetch(`/api/job-import?url=${encodeURIComponent(url)}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.detail);
      const job = body as ImportedJob;
      sessionStorage.setItem(ANALYZE_KEY, JSON.stringify({ text: job.text, source: { source: job.source, url: job.url, company: job.company } }));
      router.push(`/jobs/analyze?t=${Date.now()}`);
    } catch (e) {
      toast.error("공고를 불러오지 못했어요.", reason(e));
      setOpening(false);
    }
  };
  return { opening, open };
}

function Row({ item }: { item: MailNews }) {
  const { opening, open } = useOpenFound();
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
      <Badge tone={item.kind === "새 공고" ? "primary" : "warning"} size="sm" className="shrink-0">{item.kind}</Badge>
      <span className="min-w-0 flex-1 basis-[200px]">
        <a href={item.link ?? item.mail} target="_blank" rel="noreferrer" className="block truncate text-[14px] font-medium hover:text-primary">{nameOf(item)}</a>
        <span className="block truncate text-[12px] text-muted" title={newsNote(item)}>{newsNote(item)}</span>
        <span className="block text-[12px] text-muted">
          {item.source} · {checkedAt({ checked_at: item.received_at })} · <a href={item.mail} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-fg hover:underline">메일 보기</a>
          {item.found && " · 회사 채용 페이지에서 같은 공고를 찾았어요"}
        </span>
      </span>
      {item.found
        ? <Button size="xs" variant="secondary" disabled={opening} onClick={() => void open(item.found!.url)}>{opening ? "여는 중…" : "분석하고 맡기기"}</Button>
        : <Link href="/jobs/analyze" className={buttonVariants({ size: "xs", variant: "secondary" })}>공고 글 넣기</Link>}
    </li>
  );
}
