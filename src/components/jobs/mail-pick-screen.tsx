"use client";
/**
 * 메일에서 고른 공고 하나로 지원 준비를 시작하는 화면 (backend/app/mail_pick.py).
 * 메일에는 회사와 제목 정도만 있어서, 공고 본문을 가져와야 내 경력과 자세히 비교하고 자기소개서·경력기술서·면접까지 이어 갈 수 있다.
 */
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, Check, CircleHelp, ExternalLink, LogIn, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Sig } from "@/components/brand/sig";
import { AnalyzeInput } from "@/components/dashboard/analyze-input";
import { useOpenFound } from "@/components/dashboard/mail-news";
import { PostingStages } from "@/components/journey/my-posting";
import { Badge, Callout, Card, CompanyMark, Empty, PageHeader, Skeleton } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { BackendError } from "@/features/backend/client";
import { factsOf, mailLabel, nameOf, readPick, type MailPick, type MailPosting } from "@/features/backend/mails";
import { checkedAt } from "@/features/backend/real-postings";
import { useAccountId } from "@/features/backend/use-backend";
import { myPostingFor, postingLabel, recordOf } from "@/features/my-posting";
import { entryLink } from "@/lib/entry-navigation";
import { seoulDay } from "@/lib/schedule";
import { cn, uid } from "@/lib/utils";
import { useData, useUserData } from "@/stores/data";

const HOME = <Link href="/dashboard" className={buttonVariants({ size: "sm", variant: "secondary" })}>홈으로</Link>;

export function MailPickScreen() {
  const id = useSearchParams().get("pick");
  const account = useAccountId();
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["mail-pick", account, id], queryFn: () => readPick(id!), enabled: !!account && !!id,
    retry: (count, e) => count < 1 && !(e instanceof BackendError && e.status === 404),
  });
  if (!id) return <Empty icon={<Sig mood="thinking" size={56} />} title="어떤 공고인지 알 수 없어요." desc="홈의 '메일로 온 공고'에서 다시 열어 주세요." action={HOME} />;
  if (!account) return (
    <Empty icon={<Sig mood="wink" size={56} />} title="로그인하면 고른 공고를 볼 수 있어요." desc="알림을 받은 계정으로 로그인해 주세요. 로그인하면 이 공고로 바로 돌아와요."
      action={<Link href={entryLink("/login", `/jobs/mail?pick=${encodeURIComponent(id)}`)} className={buttonVariants({ size: "sm" })}><LogIn />로그인</Link>} />
  );
  if (error) return (
    <Empty icon={<Sig mood="concerned" size={56} />} title="공고를 불러오지 못했어요." desc={error.message}
      action={<div className="flex gap-2">{!(error instanceof BackendError && error.status === 404) && <Button size="sm" onClick={() => void refetch()}>다시 시도</Button>}{HOME}</div>} />
  );
  if (isPending) return <div role="status" aria-label="공고를 불러오는 중" className="space-y-5"><Skeleton className="h-20" /><Skeleton className="h-56" /><Skeleton className="h-40" /></div>;
  return <Picked key={data.id} p={data} />;
}

function Picked({ p }: { p: MailPick }) {
  const { d, mine } = useUserData();
  const [chosen, setChosen] = React.useState<MailPosting | null>(p.best);
  const start = React.useRef<HTMLDivElement>(null);
  const others = React.useRef<HTMLElement>(null);
  React.useEffect(() => { if (window.location.hash === "#others") others.current?.scrollIntoView({ block: "start" }); }, []);
  const choose = (posting: MailPosting) => {
    setChosen(posting);
    requestAnimationFrame(() => start.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const rest = [...(p.best && chosen !== p.best ? [p.best] : []), ...p.others.filter((x) => x !== chosen)];
  const isBest = !!p.best && chosen === p.best;
  return (
    <div className="mx-auto max-w-[920px] space-y-6">
      <PageHeader
        eyebrow={<><Badge tone="primary">{p.best ? "메일에서 고른 공고" : "조용히 넘긴 메일"}</Badge><span className="text-[12px] text-muted">{p.source} · {checkedAt({ checked_at: p.received_at })}</span></>}
        title={p.best ? nameOf(p.best) : `맞는 공고가 없어서 알리지 않았어요`}
        desc={p.best ? p.total > 1 ? `메일 속 공고 ${p.total}개 가운데 내 경력과 가장 잘 맞아요.` : "메일로 온 공고가 내 경력과 맞아요." : p.why}
        actions={<a href={p.mail} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm", variant: "secondary" })}><ExternalLink />{mailLabel(p.mail)}</a>}
      />
      {p.best && (
        <Card className="p-5 sm:p-6">
          {factsOf(p.best) && <Facts posting={p.best} />}
          <h2 className="text-[15px] font-semibold">{p.total > 1 ? "왜 이 공고예요?" : "맞는 점"}</h2>
          <ul className="mt-2.5 space-y-2 text-[14px] leading-relaxed">
            {p.reasons.map((r) => <li key={r.text} className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-success" aria-hidden /><span>{r.text}{r.from && <span className="block text-[12px] text-muted">내 경험 · {r.from}</span>}</span></li>)}
          </ul>
          {p.checks.length > 0 && <>
            <h2 className="mt-5 text-[15px] font-semibold">지원 전에 확인하세요</h2>
            <ul className="mt-2.5 space-y-2 text-[14px] leading-relaxed">
              {p.checks.map((text) => <li key={text} className="flex gap-2.5"><CircleHelp className="mt-1 size-4 shrink-0 text-warning" aria-hidden /><span>{text}</span></li>)}
            </ul>
          </>}
        </Card>
      )}

      <div ref={start} className="scroll-mt-24">
        {chosen && <Prepare key={`${chosen.company} ${chosen.title}`} posting={chosen} source={p.source} other={!isBest} />}
      </div>
      {mine && !d.projects.length && <Callout tone="info" title="이 브라우저에는 내 경험이 없어요">경험 자료는 적은 브라우저에만 저장돼요. 경험을 넣어 둔 컴퓨터에서 이 공고를 열면 자세히 비교할 수 있어요. 이 공고는 홈의 &lsquo;메일로 온 공고&rsquo;에도 있어요.</Callout>}

      {rest.length > 0 && (
        <section id="others" ref={others} className="scroll-mt-24" aria-labelledby="others-heading">
          <h2 id="others-heading" className="mb-3 text-[16px] font-semibold">{p.best ? "메일 속 다른 공고" : "메일 속 공고"} <span className="num text-primary">{rest.length}</span></h2>
          <Card><ul className="divide-y divide-border px-5">
            {rest.map((x, i) => (
              <li key={`${x.company} ${x.title} ${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
                <div className="min-w-0 flex-1 basis-[240px]">
                  <div className="text-[14px] font-medium">{nameOf(x)}</div>
                  {factsOf(x) && <div className="text-[12px] text-muted">{factsOf(x)}</div>}
                  {(x === p.best || x.why) && <div className="mt-0.5 text-[13px] text-fg-2">{x === p.best ? "시그가 고른 공고예요." : x.why}</div>}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {x.link && <a href={x.link} target="_blank" rel="noreferrer" className={buttonVariants({ size: "xs", variant: "ghost" })}><ExternalLink />공고 열기</a>}
                  <Button size="xs" variant="secondary" onClick={() => choose(x)}>이 공고로 준비하기</Button>
                </div>
              </li>
            ))}
          </ul></Card>
        </section>
      )}
    </div>
  );
}

function Facts({ posting }: { posting: MailPosting }) {
  const update = useData((s) => s.update);
  const { d } = useUserData();
  const title = `${posting.company || posting.title} 서류 마감`.slice(0, 80);
  const day = posting.day && posting.day >= seoulDay() ? posting.day : null;
  const added = !!day && d.calendar.some((c) => c.kind === "마감" && c.title === title && c.date.slice(0, 10) === day);
  const add = () => {
    update((dd) => ({ calendar: [...dd.calendar, { id: uid("cal"), userId: dd.userId, title, date: day!, kind: "마감" as const, memo: posting.title }] }));
    toast.success("마감일을 캘린더에 넣었어요.", { description: "홈의 지원 일정 캘린더에서 볼 수 있어요." });
  };
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border pb-4 text-[14px] text-fg-2">
      <span>{factsOf(posting)}</span>
      {day && <Button size="xs" variant="secondary" onClick={add} disabled={added}><CalendarPlus />{added ? "캘린더에 있어요" : "마감일 캘린더에 넣기"}</Button>}
    </div>
  );
}

/** 공고 본문 가져오기 → 분석. 이미 분석했으면 이어서 할 단계를 바로 보여 준다 */
function Prepare({ posting, source, other }: { posting: MailPosting; source: string; other: boolean }) {
  const { d } = useUserData();
  const { opening, open } = useOpenFound();
  const record = recordOf(d.jobHistory, posting);
  const my = myPostingFor(d, record?.id);
  const name = <span className="flex min-w-0 items-center gap-2.5"><CompanyMark name={posting.company || posting.title} color="#71717a" size={32} /><span className="min-w-0 text-[14px] font-semibold">{nameOf(posting)}</span></span>;
  if (my) return (
    <Card className="border-primary/30 bg-primary-surface/40 p-5 sm:p-6">
      <h2 className="text-[16px] font-semibold">이어서 준비하기</h2>
      <p className="mt-1 mb-3 text-[13px] text-fg-2">이 공고는 이미 분석했어요. 하던 단계부터 이어 가세요.</p>
      <PostingStages my={my} />
    </Card>
  );
  return (
    <Card className="border-primary/30 p-5 sm:p-6">
      <h2 className="text-[16px] font-semibold">지원 준비 시작하기</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-fg-2">메일에는 공고의 일부만 있어요. 공고 본문을 가져오면 요건 하나하나를 내 경력과 비교하고, 자기소개서와 경력기술서, 면접 준비까지 이 공고에 맞춰 이어 가요.</p>
      {other && <div className="mt-4 rounded-[12px] bg-surface-2 px-4 py-3">{name}</div>}
      {posting.found ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => void open(posting.found!.url)} loading={opening}><Sparkles />{opening ? "공고를 불러오는 중" : "공고 불러와서 분석하기"}</Button>
          <span className="text-[12px] text-muted">회사 채용 페이지에서 같은 공고를 찾았어요.</span>
        </div>
      ) : (
        <ol className="mt-4 space-y-4 text-[14px]">
          <li className="flex gap-3"><Num n={1} /><div className="min-w-0 flex-1">
            <p>{posting.link ? "공고를 열고 본문을 모두 복사하세요." : "메일에서 이 공고를 열고 본문을 모두 복사하세요."}</p>
            {posting.link && <a href={posting.link} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "sm", variant: "secondary" }), "mt-2")}><ExternalLink />{source}에서 공고 열기</a>}
          </div></li>
          <li className="flex gap-3"><Num n={2} /><div className="min-w-0 flex-1">
            <p className="mb-2">여기에 붙여넣고 화살표를 누르세요. 화면을 캡처한 그림이나 PDF도 돼요.</p>
            <AnalyzeInput about={{ label: postingLabel(posting), source: posting.link ? { source, url: posting.link, company: posting.company } : undefined }} />
          </div></li>
        </ol>
      )}
    </Card>
  );
}

const Num = ({ n }: { n: number }) => <span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-surface text-[12px] font-semibold text-primary">{n}</span>;
