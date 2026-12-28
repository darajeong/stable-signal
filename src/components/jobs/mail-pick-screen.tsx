"use client";
/**
 * 메일에서 고른 공고 하나로 지원 준비를 시작하는 화면 (backend/app/mail_pick.py).
 * 메일에는 회사와 제목 정도만 있어서, 공고 본문을 가져와야 내 경력과 자세히 비교하고 자기소개서·경력기술서·면접까지 이어 갈 수 있다.
 */
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, Check, ChevronLeft, CircleHelp, ExternalLink, LogIn, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Sig } from "@/components/brand/sig";
import { useOpenFound } from "@/components/dashboard/mail-news";
import { PostingSteps, StartSheet, type MailJob } from "@/components/jobs/start-posting";
import { PostingStages } from "@/components/journey/my-posting";
import { Badge, Callout, Card, CompanyMark, Empty, MockBadge, PageHeader, Skeleton } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { BackendError } from "@/features/backend/client";
import { factsOf, inSite, mailLabel, nameOf, readPick, SAMPLE_PICK, type MailPick, type MailPosting } from "@/features/backend/mails";
import { checkedAt } from "@/features/backend/real-postings";
import { useAccountId } from "@/features/backend/use-backend";
import { exampleMails, useExampleUser } from "@/features/example-home";
import { myPostingFor, recordOf } from "@/features/my-posting";
import { entryLink } from "@/lib/entry-navigation";
import { seoulDay } from "@/lib/schedule";
import { uid } from "@/lib/utils";
import { useData, useUserData } from "@/stores/data";

const LIST = "/applications/prepare";
const HOME = <Link href={LIST} className={buttonVariants({ size: "sm", variant: "secondary" })}>고른 공고 모두 보기</Link>;

export function MailPickScreen() {
  const id = useSearchParams().get("pick");
  const account = useAccountId(), guest = useExampleUser();
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["mail-pick", account, id], queryFn: () => readPick(id!), enabled: !!account && !!id && id !== SAMPLE_PICK.id,
    retry: (count, e) => count < 1 && !(e instanceof BackendError && e.status === 404),
  });
  if (!id) return <Empty icon={<Sig mood="thinking" size={56} />} title="어떤 공고인지 알 수 없어요." desc="'공고별 지원 준비'에서 다시 열어 주세요." action={HOME} />;
  if (id === SAMPLE_PICK.id) return <Picked p={SAMPLE_PICK} sample />;
  const { picks = [], quiet = [] } = (guest && exampleMails(guest).pick) || {}, example = [...picks, ...quiet].find((p) => p.id === id);
  if (example) return <Picked key={example.id} p={example} />;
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

/** sample: 시험 알림의 단추를 눌렀을 때. 진짜 화면과 똑같이 보여 주되, 지어낸 공고라서 누를 수는 없게 한다 */
function Picked({ p, sample }: { p: MailPick; sample?: boolean }) {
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
  const away = mine && !sample && !d.projects.length; // 휴대폰의 슬랙 안에서 연 창처럼, 자료를 올린 적 없는 브라우저
  return (
    <div className="mx-auto max-w-[920px] space-y-6">
      <Link href={LIST} className="mb-4 inline-flex items-center gap-1 text-[13px] font-medium text-fg-2 hover:text-primary"><ChevronLeft className="size-4" aria-hidden />공고별 지원 준비</Link>
      <PageHeader
        eyebrow={<><Badge tone="primary">{p.best ? "메일에서 고른 공고" : "조용히 넘긴 메일"}</Badge><span className="text-[12px] text-muted">{p.source} · {sample ? "예시" : checkedAt({ checked_at: p.received_at })}</span>{!sample && !p.mail && <MockBadge label="예시" />}</>}
        title={p.best ? nameOf(p.best) : `맞는 공고가 없어서 알리지 않았어요`}
        desc={p.best ? p.total > 1 ? `메일 속 공고 ${p.total}개 가운데 내 경력과 가장 잘 맞아요.` : "메일로 온 공고가 내 경력과 맞아요." : p.why}
        actions={!sample && p.mail && <a href={p.mail} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm", variant: "secondary" })}><ExternalLink />{mailLabel(p.mail)}</a>}
      />
      {sample && <Callout tone="info" title="시험 알림을 눌러서 연 예시 화면이에요">진짜 알림에서는 이 자리에 메일로 온 공고가 나오고, 아래 단추도 눌러져요. 지금은 지어낸 공고라 눌러지지 않아요. <Link href="/dashboard#mail-news" className="font-medium text-primary hover:underline">메일로 온 진짜 공고 보기</Link></Callout>}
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

      {away && <Callout tone="info" title="내 경험이 아직 이 기기에 없어요">내 경험을 넣어 둔 컴퓨터에서 이 사이트를 한 번 열면 계정에 저장돼서, 여기에서도 경력기술서까지 이어 쓸 수 있어요. 저장하지 않으려면 그 컴퓨터에서 지원 관리 › 공고별 지원 준비를 열어 주세요. 이 공고가 거기에도 있어요.</Callout>}

      <div ref={start} className="scroll-mt-24" inert={sample}>
        {chosen && <Prepare key={`${chosen.company} ${chosen.title}`} job={{ posting: chosen, source: p.source, mail: p.mail }} reasons={isBest ? p.reasons : undefined} other={!isBest} away={away} />}
      </div>
      {rest.length > 0 && (
        <section id="others" ref={others} className="scroll-mt-24" aria-labelledby="others-heading" inert={sample}>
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

/** 맞았던 경험으로 경력기술서 쓰기 → 공고 글을 넣어 자세히 비교하기. 이미 분석했으면 이어서 할 단계를 바로 보여 준다 */
function Prepare({ job, reasons, other, away }: { job: MailJob; reasons?: MailPick["reasons"]; other: boolean; away: boolean }) {
  const { d } = useUserData();
  const { opening, open } = useOpenFound();
  const { posting } = job, record = recordOf(d.jobHistory, posting);
  const my = record?.brief ? undefined : myPostingFor(d, record?.id);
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
      {other && <div className="mt-3 flex min-w-0 items-center gap-2.5 rounded-[12px] bg-surface-2 px-4 py-3"><CompanyMark name={posting.company || posting.title} color="#71717a" size={32} /><span className="min-w-0 text-[14px] font-semibold">{nameOf(posting)}</span></div>}
      {!away && <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="min-w-0 flex-1 basis-[260px] text-[14px] leading-relaxed text-fg-2">{reasons?.some((r) => r.from) ? "위에서 맞았던 내 경험을 맨 앞에 넣어 두고, 이 공고에 낼 경력기술서부터 시작해요." : "메일에 적힌 직무를 보고 맞는 내 프로젝트를 골라, 이 공고에 낼 경력기술서부터 시작해요."}</p>
        <StartSheet job={job} reasons={reasons} />
      </div>}
      <div className={away ? "mt-4" : "mt-5 border-t border-border pt-5"}>
        <h3 className="text-[15px] font-semibold">{away ? "공고 글을 넣어 먼저 살펴볼 수 있어요" : "공고 글까지 넣으면 더 정확해요"}</h3>
        <p className="mt-1 mb-4 text-[13px] leading-relaxed text-fg-2">메일에는 공고의 일부만 있어요. {away ? "공고 글을 넣으면 회사가 찾는 사람과 필요한 기술을 정리해 드려요." : "공고 글을 넣으면 요건 하나하나를 내 경력과 비교하고, 자기소개서와 면접 준비까지 이 공고에 맞춰 이어 가요."}</p>
        {inSite(posting.link) ? <Link href={posting.link} className={buttonVariants({ variant: "secondary" })}><Sparkles />공고 분석 보기</Link> : posting.found ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={() => void open(posting.found!.url)} loading={opening}>{!opening && <Sparkles />}{opening ? "공고를 불러오는 중" : "공고 불러와서 분석하기"}</Button>
            <span className="text-[12px] text-muted">회사 채용 페이지에서 같은 공고를 찾았어요.</span>
          </div>
        ) : <PostingSteps job={job} />}
      </div>
    </Card>
  );
}
