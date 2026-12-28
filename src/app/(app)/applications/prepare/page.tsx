"use client";
/**
 * 지원 관리 › 공고별 지원 준비: 지원서를 쓰고 있는 공고와, 시그가 메일에서 고른 공고.
 * 공고 하나를 누르면 그 공고의 지원 준비 화면(/jobs/mail?pick=)이나 쓰던 문서가 열린다. 게스트에게는 예시 지원 건과 예시로 고른 공고를 보여 준다.
 */
import * as React from "react";
import Link from "next/link";
import { ChevronRight, PenLine, Search } from "lucide-react";
import { Sig } from "@/components/brand/sig";
import { PickedPostings } from "@/components/jobs/picked-postings";
import { PostingStages } from "@/components/journey/my-posting";
import { Badge, Card, CompanyMark, Empty, PageHeader, Skeleton } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";
import { useAccountId } from "@/features/backend/use-backend";
import { useMails } from "@/features/backend/use-mails";
import { exampleMails, useExampleUser } from "@/features/example-home";
import type { JobRecord } from "@/features/job-history";
import { myPostingFor, startedPostings, withRecord } from "@/features/my-posting";
import { recordFor } from "@/features/my-application";
import { appInfo } from "@/lib/lookup";
import { fromNow } from "@/lib/utils";
import { COMPANIES } from "@/mocks/companies";
import { useUserData } from "@/stores/data";

export default function PreparePage() {
  const { d } = useUserData();
  const account = useAccountId(), guest = useExampleUser();
  const started = startedPostings(d);
  // 준비하고 있는 공고에 이미 있으면 아래 목록에 또 보이지 않는다
  const applied = d.applications.filter((a) => !started.includes(recordFor(d.jobHistory, a)!));
  const nothing = !started.length && !applied.length;
  return (
    <div className="mx-auto max-w-[920px] space-y-8">
      <PageHeader title="공고별 지원 준비" desc="지원서를 쓰고 있는 공고와, 시그가 메일에서 고른 공고를 모았어요." />
      {started.length > 0 && (
        <section aria-labelledby="started-heading">
          <h2 id="started-heading" className="mb-3 text-[17px] font-semibold">준비하고 있는 공고 <span className="num text-primary">{started.length}</span></h2>
          <ul className="space-y-3">{started.map((r) => <Started key={r.id} r={r} />)}</ul>
        </section>
      )}
      {applied.length > 0 && (
        <section aria-labelledby="applied-heading">
          <h2 id="applied-heading" className="mb-3 text-[17px] font-semibold">지원 현황에 있는 공고 <span className="num text-primary">{applied.length}</span></h2>
          <Card><ul className="divide-y divide-border">{applied.map((a) => { const c = appInfo(a); return (
            <li key={a.id}><Link href={`/applications/${a.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface-2/50">
              <CompanyMark name={c.name} color={c.color} size={32} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{c.label}</span><span className="block text-[12px] text-muted">{fromNow(a.updatedAt)}</span></span>
              <Badge size="sm" tone="outline">{a.stage}</Badge><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </Link></li>); })}</ul></Card>
        </section>
      )}
      {account ? <Picked key={account} account={account} nothing={nothing} /> : guest ? <PickedPostings pick={exampleMails(guest).pick!} account={null} example /> : nothing && <Nothing />}
    </div>
  );
}

function Started({ r }: { r: JobRecord }) {
  const { d } = useUserData();
  const my = r.brief ? undefined : myPostingFor(d, r.id);
  return (
    <li><Card className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      <CompanyMark name={r.companyName || r.title} color={COMPANIES.find((c) => c.name === r.companyName)?.color ?? "#71717a"} size={36} />
      <div className="min-w-0 flex-1 basis-[240px]"><div className="text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]">{[r.companyName, r.title].filter(Boolean).join(" · ")}</div><div className="mt-0.5 text-[12px] text-muted">{[r.source?.source, fromNow(r.at), r.brief && "공고 글은 아직 없어요"].filter(Boolean).join(" · ")}</div></div>
      {my ? <div className="min-w-0 max-sm:w-full"><PostingStages my={my} /></div> : <Link href={withRecord("/studio/resume/write", r.id)} className={buttonVariants({ size: "sm" })}><PenLine />경력기술서 이어 쓰기</Link>}
    </Card></li>
  );
}

function Picked({ account, nothing }: { account: string; nothing: boolean }) {
  const { data, isError } = useMails(account);
  if (!data) return isError ? nothing ? <Nothing /> : null : <div role="status" aria-label="시그가 고른 공고를 불러오는 중" className="space-y-3"><Skeleton className="h-6 w-40" /><Skeleton className="h-36" /></div>;
  const pick = data.pick;
  if (pick?.on && (pick.picks.length || pick.quiet.length || pick.working)) return <PickedPostings pick={pick} account={account} />;
  if (nothing) return <Nothing off={!pick?.on} />;
  return pick?.ready && !pick.on ? <p className="text-[13px] text-fg-2">채용 메일에서 내 경력과 맞는 공고를 골라 드릴 수 있어요. <Link href="/settings#mails" className="font-medium text-primary hover:underline">켜러 가기</Link></p> : null;
}

function Nothing({ off }: { off?: boolean }) {
  return <Card><Empty icon={<Sig mood="thinking" size={60} />} title="아직 준비하고 있는 공고가 없어요."
    desc={off ? "공고를 골라 경력기술서를 쓰기 시작하면 여기에 모여요. 메일 읽기와 공고 고르기를 켜면 시그가 고른 공고도 보여요." : "공고를 골라 경력기술서를 쓰기 시작하면 여기에 모여요."}
    action={<div className="flex flex-wrap justify-center gap-2"><Link href="/jobs" className={buttonVariants({ size: "sm" })}><Search />공고 검색</Link>{off && <Link href="/settings#mails" className={buttonVariants({ size: "sm", variant: "secondary" })}>메일 읽기 켜기</Link>}</div>} /></Card>;
}
