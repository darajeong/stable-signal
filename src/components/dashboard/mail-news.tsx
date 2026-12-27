"use client";
/**
 * 홈: 채용 사이트 알림 메일에서 찾은 소식. 환경설정에서 메일 읽기를 켠 사람에게 보인다.
 * - 공고 고르기를 켰으면 메일마다 내 경력과 가장 잘 맞는 하나(backend/app/mail_pick.py)와, 조용히 넘긴 메일의 이유
 * - 메일 속 공고는 고르기를 켰든 아니든 모두 볼 수 있고, 회사·직무·지역으로 찾는다. '공고 글 넣기'는 그 공고의 창을 연다(start-posting.tsx)
 * - 마감 임박: 관심 공고 가운데 오늘부터 3일 안에 마감되는 것. 지난 마감은 보이지 않는다. 바뀐 공고는 있을 때만 (backend/app/alert_mails.py)
 * - 지원한 회사가 보낸 메일을 켰으면 그 메일에서 챙길 것을 맨 위에(apply-mails.tsx)
 * 서버의 답을 기다리는 동안에는 지난번에 본 목록을 보여 준다. 다른 칸보다 늦게 끼어들어 화면을 밀지 않게 자리도 먼저 잡는다
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Inbox, Loader2, Mail, MessageSquare, Search, Target, X } from "lucide-react";
import { toast } from "sonner";
import { ANALYZE_KEY } from "@/components/dashboard/analyze-input";
import { AddPostingDialog, type MailJob } from "@/components/jobs/start-posting";
import { Badge, Card, CardHeader, Chip, Input, Skeleton } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { BackendError } from "@/features/backend/client";
import { ApplyMailsCard } from "@/components/dashboard/apply-mails";
import { ApplyConsent } from "@/components/settings/apply-consent";
import { PickConsent } from "@/components/settings/pick-consent";
import { allPostings, boxesOf, changedOf, checkMails, DUE_DAYS, dueSoon, factsOf, findPostings, mailLabel, mailsKey, nameOf, newsBadge, newsNote, sendPick, slackState, whyEmpty, type MailGroup, type MailNews, type MailPick, type MailPicks, type Mails } from "@/features/backend/mails";
import { checkedAt } from "@/features/backend/real-postings";
import { useAccountId } from "@/features/backend/use-backend";
import { useMails } from "@/features/backend/use-mails";
import type { ImportedJob } from "@/features/job-import/parse";
import { seoulDay } from "@/lib/schedule";
import { cn } from "@/lib/utils";

const FEW = 5, FEW_PICKS = 3;
const FEW_MAILS = 3, MORE_MAILS = 9, FEW_POSTINGS = 3; // 넓은 화면에서 한 줄에 메일 세 통
const FEW_FOUND = 10, MORE_FOUND = 20;
type Add = (job: MailJob) => void;
const HIDE_KEY = "ss-mail-invite-hidden", HIDE_APPLY_KEY = "ss-mail-apply-hidden";
const reason = (e: unknown) => ({ description: e instanceof Error && e.message ? e.message : undefined });

export function MailNewsCard() {
  const account = useAccountId();
  return account ? <News key={account} account={account} /> : null; // 게스트에게는 서버를 깨우지 않는다
}

function News({ account }: { account: string }) {
  const client = useQueryClient();
  const queryKey = mailsKey(account);
  const { data, isError, waiting, refetch } = useMails(account);
  const [busy, setBusy] = React.useState(false);
  const [asking, setAsking] = React.useState<"pick" | "apply" | null>(null);
  const [adding, setAdding] = React.useState<MailJob | null>(null);
  const [noApply, setNoApply] = React.useState(() => window.localStorage.getItem(HIDE_APPLY_KEY) === "1");
  const shown = !!data?.on;
  React.useEffect(() => { // 슬랙의 '이어서 준비하기'로 들어왔으면, 이 칸이 생긴 뒤에 자리로 옮긴다
    if (shown && window.location.hash === "#mail-news") document.getElementById("mail-news")?.scrollIntoView();
  }, [shown]);
  if (!data) return <Waiting failed={isError} retry={() => void refetch()} />;
  if (!data.on) return data.ready ? <Invite /> : null;
  const check = async () => {
    setBusy(true);
    try { client.setQueryData(queryKey, await checkMails()); }
    catch (e) {
      if (e instanceof BackendError && e.status === 429 && e.message.startsWith("방금")) toast("방금 확인했어요.", { description: "1분 뒤에 다시 확인할 수 있어요." });
      else toast.error("메일을 확인하지 못했어요.", reason(e));
    }
    finally { setBusy(false); }
  };
  const pick = data.pick?.on ? data.pick : null;
  const groups = data.mails ?? [];
  // 새 공고는 고른 결과나 메일별 목록에 있다. 같은 공고를 두 번 늘어놓지 않는다
  const due = dueSoon(data.items), changed = changedOf(data.items);
  const looking = busy || waiting || !!data.checking;
  const nothing = !due.length && !changed.length && !groups.length && !pick?.picks.length && !pick?.quiet.length && !pick?.working;
  const last = data.checked_at ? ` 마지막 확인 ${checkedAt(data)}` : "";
  return (
    <>
      {data.apply?.on && <ApplyMailsCard apply={data.apply} />}
      <Card id="mail-news" className="scroll-mt-24">
        <CardHeader icon={<Mail className="size-[18px] text-primary" />} title="메일로 온 공고"
          desc={`${pick ? "채용 사이트 메일이 오면 내 경력과 비교해, 가장 잘 맞는 하나만 골라요." : "채용 사이트에서 온 메일 속 공고를 모두 모아 보여 드려요."}${last}`}
          action={<Button size="xs" variant="secondary" onClick={() => void check()} disabled={looking || pick?.working}>{looking ? "확인하는 중…" : "지금 확인"}</Button>} />
        {isError && <p role="status" className="px-5 pb-3 text-[13px] text-warning">지금은 새로 확인하지 못했어요. 지난번에 본 목록이에요.</p>}
        {data.error && <p role="status" className="px-5 pb-3 text-[13px] text-warning">{data.error}{boxesOf(data).naver.error && <> <Link href="/settings#mails" className="whitespace-nowrap font-medium underline">다시 연결하기</Link></>}</p>}
        {data.pick?.ready && !data.pick.on && (
          <div className="mx-5 mb-4 flex flex-wrap items-center gap-3 rounded-[12px] bg-primary-surface/60 px-4 py-3 text-[13px]">
            <Target className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1 basis-[170px]">공고가 많아도 내 경력과 가장 잘 맞는 하나만 골라 이유와 함께 알려 드릴 수 있어요.</span>
            <Button size="xs" onClick={() => setAsking("pick")}>켜기</Button>
          </div>
        )}
        {pick && data.apply?.ready && !data.apply.on && !noApply && (
          <div className="mx-5 mb-4 flex flex-wrap items-center gap-3 rounded-[12px] bg-surface-2 px-4 py-3 text-[13px]">
            <Inbox className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1 basis-[170px]">지원한 회사가 보낸 면접 안내, 결과, 답장할 메일도 놓치지 않게 알려 드릴 수 있어요.</span>
            <span className="flex shrink-0 items-center gap-1">
              <Button size="xs" onClick={() => setAsking("apply")}>켜기</Button>
              <button type="button" onClick={() => { window.localStorage.setItem(HIDE_APPLY_KEY, "1"); setNoApply(true); }} aria-label="이 안내 닫기" className="rounded-[8px] p-1.5 text-muted hover:bg-surface-3 hover:text-fg"><X className="size-4" /></button>
            </span>
          </div>
        )}
        {pick && <Picks pick={pick} queryKey={queryKey} />}
        {nothing && !data.error && <p className="px-5 pb-5 text-[13px] text-muted">{whyEmpty(data)} <Link href="/settings#mails" className="whitespace-nowrap font-medium text-primary hover:underline">읽는 곳 보기</Link></p>}
        <Section title="마감 임박" note={`${DUE_DAYS}일 안에 마감되는 관심 공고예요.`} items={due} onAdd={setAdding} />
        <Section title="바뀐 공고" note="저장한 공고의 내용이 바뀌었어요." items={changed} onAdd={setAdding} />
        {groups.length > 0 && <Groups groups={groups} onAdd={setAdding} />}
        <AddPostingDialog job={adding} onClose={() => setAdding(null)} />
        <PickConsent account={account} slack={!!data.pick?.slack} open={asking === "pick"} onOpenChange={(open) => setAsking(open ? "pick" : null)} />
        <ApplyConsent account={account} slack={!!data.apply?.slack} open={asking === "apply"} onOpenChange={(open) => setAsking(open ? "apply" : null)} />
      </Card>
    </>
  );
}

/** 같은 종류의 소식 묶음. 없으면 제목도 보이지 않는다 */
function Section({ title, note, items, onAdd }: { title: string; note: string; items: MailNews[]; onAdd: Add }) {
  const [all, setAll] = React.useState(false);
  if (!items.length) return null;
  return (
    <section aria-label={title} className="border-t border-border px-5 pt-3.5 pb-3">
      <h3 className="text-[14px] font-semibold">{title} <span className="num text-primary">{items.length}</span> <span className="ml-1 text-[12px] font-normal text-muted">{note}</span></h3>
      <ul className="divide-y divide-border">
        {(all ? items : items.slice(0, FEW)).map((item) => <Row key={`${item.mail} ${item.received_at} ${item.title}`} item={item} onAdd={onAdd} />)}
      </ul>
      {items.length > FEW && <button type="button" onClick={() => setAll(!all)} className="pb-1 text-[13px] text-primary hover:underline">{all ? "접기" : `나머지 ${items.length - FEW}건 더 보기`}</button>}
    </section>
  );
}

/** 서버의 첫 답을 기다리는 동안(이 브라우저에 지난번 목록이 없을 때) */
function Waiting({ failed, retry }: { failed: boolean; retry: () => void }) {
  return (
    <Card>
      <CardHeader icon={<Mail className="size-[18px] text-primary" />} title="메일로 온 공고" desc={<span role="status">{failed ? "메일을 불러오지 못했어요." : "메일을 불러오고 있어요."}</span>}
        action={failed && <Button size="xs" variant="secondary" onClick={retry}>다시 불러오기</Button>} />
      {!failed && <div className="grid gap-3 px-5 pb-5 md:grid-cols-3" aria-hidden>{[0, 1, 2].map((n) => <Skeleton key={n} className={cn("h-[168px] rounded-[14px]", n > 0 && "hidden md:block")} />)}</div>}
    </Card>
  );
}

/** 메일에 든 공고 모두. 찾는 말을 적거나 사이트를 고르면 메일을 가리지 않고 맞는 공고만 늘어놓고, 아니면 메일 한 통에 한 칸씩 보여 준다 */
function Groups({ groups, onAdd }: { groups: MailGroup[]; onAdd: Add }) {
  const [count, setCount] = React.useState(FEW_MAILS);
  const [q, setQ] = React.useState(""), [site, setSite] = React.useState(""), [many, setMany] = React.useState(FEW_FOUND);
  const all = React.useMemo(() => allPostings(groups), [groups]);
  const sites = React.useMemo(() => [...all.reduce((m, x) => m.set(x.source, (m.get(x.source) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]), [all]);
  const searching = !!q.trim() || !!site, found = searching ? findPostings(all, q, site) : [];
  const search = (text: string) => { setQ(text); setMany(FEW_FOUND); };
  return (
    <section aria-label="메일 속 공고" className="border-t border-border pt-3.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-5 pb-3">
        <h3 className="text-[14px] font-semibold">메일 속 공고 <span className="num text-primary">{all.length}</span></h3>
        <div className="relative min-w-0 flex-1 basis-[240px]">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input type="search" value={q} onChange={(e) => search(e.target.value)} placeholder="회사, 직무, 지역으로 찾기 (예: 서비스 기획 서울)" className="h-9 pl-9 text-[13px]" aria-label="메일 속 공고 찾기" autoComplete="off" />
        </div>
      </div>
      {sites.length > 1 && <div className="flex flex-wrap gap-1.5 px-5 pb-3">
        <Chip active={!site} onClick={() => setSite("")}>전체</Chip>
        {sites.map(([name, n]) => <Chip key={name} active={site === name} onClick={() => { setSite(site === name ? "" : name); setMany(FEW_FOUND); }}>{name} <span className="num">{n}</span></Chip>)}
      </div>}
      {searching ? (
        <div className="px-5 pb-4">
          <p role="status" className="text-[12px] text-muted">{found.length ? `${found.length}개를 찾았어요.` : "맞는 공고가 없어요. 다른 말로 찾아보세요."}</p>
          <ul className="divide-y divide-border">{found.slice(0, many).map((x) => <li key={`${x.source} ${x.posting.link} ${nameOf(x.posting)}`} className="py-2.5"><PostingLine job={x} from={`${x.source} · ${checkedAt({ checked_at: x.received_at })}`} onAdd={onAdd} /></li>)}</ul>
          {found.length > many && <button type="button" onClick={() => setMany(many + MORE_FOUND)} className="pt-1 text-[13px] text-primary hover:underline">{`나머지 ${found.length - many}개 더 보기`}</button>}
        </div>
      ) : (
        <>
          <ul className="grid items-start gap-3 px-5 pb-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr))]">
            {groups.slice(0, count).map((group) => <Group key={`${group.mail} ${group.received_at} ${group.source}`} group={group} onAdd={onAdd} />)}
          </ul>
          {groups.length > count && <button type="button" onClick={() => setCount(count + MORE_MAILS)} className="px-5 pb-4 text-[13px] text-primary hover:underline">{`지난 메일 ${groups.length - count}통 더 보기`}</button>}
        </>
      )}
    </section>
  );
}

function Group({ group, onAdd }: { group: MailGroup; onAdd: Add }) {
  const [all, setAll] = React.useState(false);
  const { postings, ...from } = group;
  return (
    <li className="min-w-0 rounded-[14px] border border-border p-4">
      <div className="flex items-start justify-between gap-3 text-[12px] text-muted">
        <span><b className="font-semibold text-fg">{group.source}</b> · {checkedAt({ checked_at: group.received_at })} · 공고 {postings.length}개</span>
        <a href={group.mail} target="_blank" rel="noreferrer" className="shrink-0 underline-offset-2 hover:text-fg hover:underline">{mailLabel(group.mail)}</a>
      </div>
      <ul className="mt-2.5 space-y-2.5">
        {(all ? postings : postings.slice(0, FEW_POSTINGS)).map((posting) => <li key={`${posting.link} ${nameOf(posting)}`}><PostingLine job={{ ...from, posting }} onAdd={onAdd} /></li>)}
      </ul>
      {postings.length > FEW_POSTINGS && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-2.5 text-[12px] text-primary hover:underline">{all ? "접기" : `공고 ${postings.length - FEW_POSTINGS}개 더 보기`}</button>}
    </li>
  );
}

/** 공고 한 줄. 제목은 채용 사이트의 공고를 열고, 오른쪽 단추는 이 공고로 준비를 시작한다. from: 어느 메일의 공고인지(찾은 결과에서만) */
function PostingLine({ job, from, onAdd }: { job: MailJob; from?: string; onAdd: Add }) {
  const { opening, open } = useOpenFound();
  const { posting, mail } = job, over = !!posting.day && posting.day < seoulDay();
  const facts = [posting.company, factsOf(over ? { ...posting, deadline: "마감 지남" } : posting), from].filter(Boolean).join(" · ");
  return (
    <>
      <a href={posting.link ?? mail} target="_blank" rel="noreferrer" title={posting.title} className={cn("block truncate text-[14px] font-medium hover:text-primary", over && "text-muted")}>{posting.title}</a>
      <span className="flex items-baseline justify-between gap-3 text-[12px]">
        <span className="min-w-0 truncate text-muted" title={facts}>{facts}</span>
        {!over && <button type="button" disabled={opening} onClick={() => (posting.found ? void open(posting.found.url) : onAdd(job))} className="shrink-0 font-medium text-primary hover:underline disabled:opacity-50">{!posting.found ? "공고 글 넣기" : opening ? "여는 중…" : "분석하고 맡기기"}</button>}
      </span>
    </>
  );
}

/** 메일 읽기를 아직 켜지 않은 사람에게 한 줄로 알린다. 닫으면 이 브라우저에서 다시 보이지 않는다 */
function Invite() {
  const [hidden, setHidden] = React.useState(() => window.localStorage.getItem(HIDE_KEY) === "1");
  if (hidden) return null;
  return (
    <Card className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-[13px]">
      <Mail className="size-[18px] shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 basis-[240px]">Gmail이나 네이버로 온 채용 사이트 메일을 대신 읽고, 내 경력과 가장 잘 맞는 공고 하나만 골라 드려요.</span>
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
        <a href={p.mail} target="_blank" rel="noreferrer" className="ml-1 text-[12px] text-muted underline-offset-2 hover:text-fg hover:underline">{mailLabel(p.mail)}</a>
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

function Row({ item, onAdd }: { item: MailNews; onAdd: Add }) {
  const { opening, open } = useOpenFound();
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
      <Badge tone="warning" size="sm" className="num w-[62px] shrink-0 justify-center">{newsBadge(item)}</Badge>
      <span className="min-w-0 flex-1 basis-[150px]">
        <a href={item.link ?? item.mail} target="_blank" rel="noreferrer" className="block truncate text-[14px] font-medium hover:text-primary">{nameOf(item)}</a>
        <span className="block truncate text-[12px] text-muted" title={newsNote(item)}>{newsNote(item)}</span>
        <span className="block text-[12px] text-muted">
          {item.source} · {checkedAt({ checked_at: item.received_at })} · <a href={item.mail} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-fg hover:underline">{mailLabel(item.mail)}</a>
          {item.found && " · 회사 채용 페이지에서 같은 공고를 찾았어요"}
        </span>
      </span>
      {item.found
        ? <Button size="xs" variant="secondary" disabled={opening} onClick={() => void open(item.found!.url)}>{opening ? "여는 중…" : "분석하고 맡기기"}</Button>
        : <Button size="xs" variant="secondary" onClick={() => onAdd({ source: item.source, mail: item.mail, posting: { company: item.company, title: item.title, place: "", career: "", deadline: "", day: item.day ?? null, link: item.link, found: null } })}>공고 글 넣기</Button>}
    </li>
  );
}
