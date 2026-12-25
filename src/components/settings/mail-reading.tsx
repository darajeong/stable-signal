"use client";
/** 환경설정 › 알림: 채용 사이트 알림 메일 읽기 켜고 끄기. 서버에 켜 두지 않았거나 로그인하지 않았으면 보이지 않는다 */
import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MailSearch } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/primitives";
import { Switch } from "@/components/ui/overlay";
import { mailsKey, readMails, stopMails } from "@/features/backend/mails";
import { checkedAt } from "@/features/backend/real-postings";
import { startGoogle } from "@/features/backend/reminders";
import { useAccountId } from "@/features/backend/use-backend";
import { Line } from "./connections";

export function MailReading() {
  const account = useAccountId();
  return account ? <Reading key={account} account={account} /> : null;
}

function Reading({ account }: { account: string }) {
  const client = useQueryClient();
  const queryKey = mailsKey(account);
  const { data } = useQuery({ queryKey, queryFn: readMails, retry: 1 });
  const [busy, setBusy] = React.useState(false);
  const ready = !!data?.ready;
  React.useEffect(() => { // 이 칸은 서버 답이 온 뒤에 생겨서, #mails로 들어왔으면 여기서 자리로 옮긴다
    if (ready && window.location.hash === "#mails") document.getElementById("mails")?.scrollIntoView({ block: "start" });
  }, [ready]);
  if (!data?.ready) return null;
  const change = async (on: boolean) => {
    if (!on && !window.confirm("메일 읽기를 끌까요? 메일에서 찾아 둔 공고 소식도 지워요. 예약 알림과 캘린더는 그대로예요.")) return;
    setBusy(true);
    try {
      if (on) { await startGoogle("/settings#mails", true); return; } // 구글 동의 화면으로 넘어간다
      await stopMails();
      await client.invalidateQueries({ queryKey });
      toast("메일 읽기를 껐어요.", { description: "구글에 남은 읽기 권한까지 없애려면 '구글 연결 끊기'를 눌러 주세요." });
      setBusy(false);
    } catch (e) {
      toast.error("바꾸지 못했어요.", { description: e instanceof Error ? e.message : undefined });
      setBusy(false);
    }
  };
  const now = !data.checked_at ? "처음 확인하고 있어요. 잠시 뒤 홈에서 볼 수 있어요." : `마지막 확인 ${checkedAt(data)} · 최근 2주 소식 ${data.items.length}건`;
  return (
    <Card id="mails" className="scroll-mt-32 px-6 py-2">
      <div className="py-4 text-[16px] font-semibold">채용 사이트 소식</div>
      <Line icon={<MailSearch />} title="관심공고 알림 메일 읽기"
        desc="매일 아침 내 Gmail에서 채용 사이트가 보낸 메일만 찾아, 바뀐 공고와 마감, 새 공고를 홈에 보여 줘요."
        extra={<div className="mt-2 space-y-1 text-[12px] text-muted">
          <p>읽는 곳: {(data.sites ?? ["사람인", "잡코리아"]).join(", ")}. 다른 곳에서 온 메일은 본문을 열지 않아요.</p>
          <p>메일 본문은 저장하지 않고, 이메일·휴대전화 번호·&lsquo;○○○님&rsquo;을 가린 뒤 AI가 읽어요. 켜려면 구글 동의 화면에서 메일 읽기에 체크해 주세요.</p>
          <p>위 사이트에서 관심공고 알림을 메일로 받고 있어야 해요.</p>
          {data.on && <p role="status" className={data.error ? "text-warning" : "text-fg-2"}>{data.error ?? now} <Link href="/dashboard" className="font-medium text-primary hover:underline">홈에서 보기</Link></p>}
        </div>}>
        <Switch checked={data.on} disabled={busy} onCheckedChange={(v) => void change(v)} label="알림 메일 읽기" />
      </Line>
    </Card>
  );
}
