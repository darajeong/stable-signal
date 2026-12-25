"use client";
/** 홈: 시그에게 맡긴 실제 공고와 아침에 다시 읽은 결과. 로그인했고 맡긴 공고가 있을 때만 보인다 (backend/app/recheck.py) */
import Link from "next/link";
import { Eye } from "lucide-react";
import { Badge, Card, CardHeader } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";
import { checkedAt, realRunOf, watchedOf } from "@/features/backend/real-postings";
import { useAccountId, useBackendState } from "@/features/backend/use-backend";

const ORDER = ["바뀜", "확인 필요", "승인 대기", "보는 중", "맡기기 전", "그대로", "마감"];
const FEW = 5;

export function WatchedPostings() {
  return useAccountId() ? <List /> : null; // 게스트에게는 서버를 깨우지 않는다
}

function List() {
  const { state } = useBackendState();
  const rows = (state?.real_postings ?? [])
    .map((posting) => ({ posting, now: watchedOf(posting, realRunOf(state, posting)) }))
    .sort((a, b) => ORDER.indexOf(a.now.label) - ORDER.indexOf(b.now.label));
  if (!rows.length) return null;
  const last = rows.map(({ posting }) => posting).filter((p) => p.checked_at).sort((a, b) => Date.parse(b.checked_at!) - Date.parse(a.checked_at!))[0];
  return (
    <Card>
      <CardHeader icon={<Eye className="size-[18px] text-primary" />} title={<>시그가 지켜보는 공고 <span className="num text-primary">{rows.length}</span></>}
        desc={`매일 아침 8시가 지나면 다시 읽고, 바뀌면 달라진 점을 챙겨 둬요.${last ? ` 마지막 확인 ${checkedAt(last)}` : ""}`}
        action={<Link href="/inbox?tab=activity" className="whitespace-nowrap text-[13px] text-primary hover:underline">전체 기록</Link>} />
      <ul className="divide-y divide-border px-5 pb-3">
        {rows.slice(0, FEW).map(({ posting, now }) => (
          <li key={posting.job_id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
            <Badge tone={now.tone} size="sm" className="shrink-0">{now.label}</Badge>
            <span className="min-w-0 flex-1 basis-[200px]">
              <a href={posting.url} target="_blank" rel="noreferrer" className="block truncate text-[14px] font-medium hover:text-primary">{posting.company} · {posting.title}</a>
              <span className="block truncate text-[12px] text-muted" title={now.note}>{now.note}</span>
            </span>
            {now.waiting && <Link href="/inbox?tab=approvals" className={buttonVariants({ size: "xs", variant: "secondary" })}>수정안 보기</Link>}
          </li>
        ))}
      </ul>
      {rows.length > FEW && <p className="px-5 pb-4 text-[12px] text-muted">나머지 {rows.length - FEW}건은 전체 기록에서 볼 수 있어요.</p>}
    </Card>
  );
}
