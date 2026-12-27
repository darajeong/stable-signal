"use client";
/**
 * 홈 맨 위: 개인정보 보관 기간이 바뀐 것을 알린다 (12/28 다라).
 * 전에는 2027년 1월 23일까지 모두 지우겠다고 안내했다. 그 안내를 보고 가입한 계정에만, '확인했어요'를 누를 때까지 보여 준다.
 */
import * as React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { joinedBefore } from "@/features/backend/account";
import { useAccountId } from "@/features/backend/use-backend";

const CHANGED = "2026-12-28T15:00:00Z"; // 한국 12월 29일 0시. 이 뒤에 가입한 사람은 바뀐 방침을 보고 가입했다
const SEEN_KEY = "ss-policy-20261228";

export function PolicyNotice() {
  const account = useAccountId();
  return account ? <Notice key={account} account={account} /> : null;
}

function Notice({ account }: { account: string }) {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (window.localStorage.getItem(SEEN_KEY) === account) return;
    let here = true;
    void joinedBefore(CHANGED).then((before) => { if (here && before) setOpen(true); });
    return () => { here = false; };
  }, [account]);
  if (!open) return null;
  return (
    <section aria-label="개인정보 보관 기간 안내" className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[12px] border border-primary/20 bg-primary-surface px-4 py-3 text-[13px] leading-relaxed">
      <ShieldCheck className="size-[18px] shrink-0 text-primary" aria-hidden />
      <p className="min-w-0 flex-1 basis-[280px]"><b className="font-semibold">개인정보 보관 기간이 바뀌었어요.</b> 2027년 1월 23일에 모두 지우려고 했는데, 서비스를 계속 운영하게 되어 계정을 지울 때까지 보관해요. 원하지 않으면 언제든 계정을 지울 수 있어요.</p>
      <span className="flex shrink-0 gap-1.5">
        <Link href="/privacy#keep" className={buttonVariants({ size: "xs", variant: "secondary" })}>자세히 보기</Link>
        <Button size="xs" onClick={() => { window.localStorage.setItem(SEEN_KEY, account); setOpen(false); }}>확인했어요</Button>
      </span>
    </section>
  );
}
