"use client";
/** 홈: 지원한 회사가 보낸 메일에서 챙길 것 (backend/app/apply_mails.py). 환경설정에서 따로 켠 사람에게만 보인다. 결과는 나왔다고만 말한다 */
import * as React from "react";
import { Inbox } from "lucide-react";
import { MailAnchor } from "@/components/jobs/mail-anchor";
import { Badge, Card, CardHeader, MockBadge } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";
import { APPLY_HEADS, applyFacts, mailLabel, slackState, type ApplyMail, type ApplyMails } from "@/features/backend/mails";
import { checkedAt } from "@/features/backend/real-postings";
import { cn } from "@/lib/utils";

const FEW = 3;

export function ApplyMailsCard({ apply, example }: { apply: ApplyMails; example?: boolean }) {
  const [all, setAll] = React.useState(false);
  const { items } = apply, some = items.length > 0;
  React.useEffect(() => { // 슬랙의 '홈에서 보기'로 들어왔으면, 이 칸이 생긴 뒤에 자리로 옮긴다
    if (some && window.location.hash === "#apply-mails") document.getElementById("apply-mails")?.scrollIntoView();
  }, [some]);
  if (!some) return null;
  return (
    <Card id="apply-mails" className="scroll-mt-24">
      <CardHeader icon={<Inbox className="size-[18px] text-primary" />} title={<>지원한 회사에서 온 메일 <span className="num text-primary">{items.length}</span>{example && <MockBadge label="예시" />}</>} desc="최근 2주에 온 메일이에요. 날짜가 가까운 것부터 보여 드려요." />
      <ul className="divide-y divide-border px-5 pb-3">{(all ? items : items.slice(0, FEW)).map((item) => <Row key={item.id} item={item} />)}</ul>
      {items.length > FEW && <button type="button" onClick={() => setAll(!all)} className="px-5 pb-4 text-[13px] text-primary hover:underline">{all ? "접기" : `나머지 ${items.length - FEW}통 더 보기`}</button>}
    </Card>
  );
}

function Row({ item }: { item: ApplyMail }) {
  const facts = applyFacts(item), sent = slackState(item.slack);
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2.5 py-3.5">
      <div className="min-w-0 flex-1 basis-[240px]">
        <div className="text-[15px] font-semibold">{[item.company, APPLY_HEADS[item.kind]].filter(Boolean).join(" ")}</div>
        {item.role && <div className="mt-0.5 text-[13px] text-fg-2">{item.role}</div>}
        {facts.length > 0 && (
          <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[13px]">
            {facts.map((fact) => <React.Fragment key={fact.name}><dt className="text-muted">{fact.name}</dt><dd>{fact.value}{fact.left && <Badge size="sm" tone={fact.soon ? "warning" : "neutral"} className="ml-1.5">{fact.left}</Badge>}</dd></React.Fragment>)}
          </dl>
        )}
        {item.note && <p className="mt-1.5 text-[12px] text-fg-2">{item.note}</p>}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[12px] text-muted">{checkedAt({ checked_at: item.received_at })}에 온 메일{sent && <Badge size="sm" tone={sent.tone}>{sent.label}</Badge>}</p>
      </div>
      <MailAnchor href={item.mail} className={cn(buttonVariants({ size: "sm", variant: "secondary" }), "shrink-0")}>{mailLabel(item.mail)}</MailAnchor>
    </li>
  );
}
