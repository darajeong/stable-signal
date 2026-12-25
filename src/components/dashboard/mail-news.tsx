"use client";
/** 홈: 사람인·잡코리아 알림 메일에서 찾은 공고 소식. 환경설정에서 메일 읽기를 켠 사람에게만 보인다 (backend/app/alert_mails.py) */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { ANALYZE_KEY } from "@/components/dashboard/analyze-input";
import { Badge, Card, CardHeader } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { checkMails, mailsKey, newsNote, readMails, sortNews, type MailNews } from "@/features/backend/mails";
import { checkedAt } from "@/features/backend/real-postings";
import { useAccountId } from "@/features/backend/use-backend";
import type { ImportedJob } from "@/features/job-import/parse";

const FEW = 5;

export function MailNewsCard() {
  const account = useAccountId();
  return account ? <News key={account} account={account} /> : null; // 게스트에게는 서버를 깨우지 않는다
}

function News({ account }: { account: string }) {
  const client = useQueryClient();
  const queryKey = mailsKey(account);
  const { data } = useQuery({ queryKey, queryFn: readMails, retry: 1 });
  const [busy, setBusy] = React.useState(false);
  const [all, setAll] = React.useState(false);
  if (!data?.on) return null;
  const check = async () => {
    setBusy(true);
    try { client.setQueryData(queryKey, await checkMails()); }
    catch (e) { toast.error("메일을 확인하지 못했어요.", { description: e instanceof Error ? e.message : undefined }); }
    finally { setBusy(false); }
  };
  const news = sortNews(data.items);
  const last = data.checked_at ? ` 마지막 확인 ${checkedAt(data)}` : "";
  return (
    <Card>
      <CardHeader icon={<Mail className="size-[18px] text-primary" />} title={<>메일로 온 공고 소식 {news.length > 0 && <span className="num text-primary">{news.length}</span>}</>}
        desc={`사람인·잡코리아 알림 메일을 매일 아침 8시가 지나면 확인해요.${last}`}
        action={<Button size="xs" variant="secondary" onClick={() => void check()} disabled={busy}>{busy ? "확인하는 중…" : "지금 확인"}</Button>} />
      {data.error && <p role="status" className="px-5 pb-3 text-[13px] text-warning">{data.error}</p>}
      {news.length === 0 && !data.error && <p className="px-5 pb-5 text-[13px] text-muted">{data.checked_at ? "최근 2주 동안 온 소식이 없어요." : "아직 메일을 확인하기 전이에요."}</p>}
      {news.length > 0 && (
        <ul className="divide-y divide-border px-5 pb-3">
          {(all ? news : news.slice(0, FEW)).map((item) => <Row key={`${item.mail} ${item.kind} ${item.title}`} item={item} />)}
        </ul>
      )}
      {news.length > FEW && <button type="button" onClick={() => setAll(!all)} className="px-5 pb-4 text-[13px] text-primary hover:underline">{all ? "접기" : `나머지 ${news.length - FEW}건 더 보기`}</button>}
    </Card>
  );
}

function Row({ item }: { item: MailNews }) {
  const router = useRouter();
  const [opening, setOpening] = React.useState(false);
  /** 회사 채용 목록의 같은 공고를 열어 분석한다. 그 화면에서 시그에게 맡길 수 있다 */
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
      toast.error("공고를 불러오지 못했어요.", { description: e instanceof Error && e.message ? e.message : undefined });
      setOpening(false);
    }
  };
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
      <Badge tone={item.kind === "새 공고" ? "primary" : "warning"} size="sm" className="shrink-0">{item.kind}</Badge>
      <span className="min-w-0 flex-1 basis-[200px]">
        <a href={item.link ?? item.mail} target="_blank" rel="noreferrer" className="block truncate text-[14px] font-medium hover:text-primary">{[item.company, item.title].filter(Boolean).join(" · ")}</a>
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
