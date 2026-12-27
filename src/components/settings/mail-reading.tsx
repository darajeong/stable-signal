"use client";
/** 환경설정 › 알림: 채용 사이트 알림 메일을 읽을 메일함(Gmail, 네이버) 잇고 끊기. 서버에 켜 두지 않았거나 로그인하지 않았으면 보이지 않는다 */
import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Inbox, Mail, Target } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/overlay";
import { canPick, forgetProfile, keptProfile, pickProfile, refreshPicking, stopPicking } from "@/features/backend/mail-pick";
import { boxesOf, disconnectNaver, mailsKey, stopApply, stopMails, type Mails } from "@/features/backend/mails";
import { checkedAt } from "@/features/backend/real-postings";
import { startGoogle } from "@/features/backend/reminders";
import { useAccountId } from "@/features/backend/use-backend";
import { useMails } from "@/features/backend/use-mails";
import { cn } from "@/lib/utils";
import { useUserData } from "@/stores/data";
import { ApplyConsent } from "./apply-consent";
import { Line } from "./connections";
import { NaverDialog } from "./naver-mail";
import { PickConsent } from "./pick-consent";

export function MailReading() {
  const account = useAccountId();
  return account ? <Reading key={account} account={account} /> : null;
}

function Reading({ account }: { account: string }) {
  const client = useQueryClient();
  const queryKey = mailsKey(account);
  const { data } = useMails(account);
  const [busy, setBusy] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const ready = !!data?.ready;
  React.useEffect(() => { // 이 칸은 서버 답이 온 뒤에 생겨서, #mails로 들어왔으면 여기서 자리로 옮긴다
    const spot = window.location.hash.slice(1);
    if (ready && ["mails", "mail-pick", "mail-apply"].includes(spot)) document.getElementById(spot)?.scrollIntoView({ block: "start" });
  }, [ready]);
  if (!data?.ready) return null;
  const { gmail, naver } = boxesOf(data);
  /** 끊으면 함께 지워지는 것. 다른 메일함이 남아 있으면 맡긴 경력 요약은 그대로 둔다 */
  const erased = (from: string, last: boolean) => `${from}에서 찾아 둔 공고 소식${data.pick?.on ? `과 고른 공고${last ? ", 맡긴 경력 요약" : ""}` : ""}${data.apply?.on ? ", 지원 결과·면접 메일에서 찾은 것" : ""}도 지워요.`;
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); } catch (e) { toast.error("바꾸지 못했어요.", { description: e instanceof Error ? e.message : undefined }); } finally { setBusy(false); }
  };
  const changeGmail = (on: boolean) => {
    if (on) { void run(() => startGoogle("/settings#mails", true)); return; } // 구글 동의 화면으로 넘어간다
    if (!window.confirm(`Gmail 읽기를 끌까요? ${erased("Gmail", !naver.on)} 예약 알림과 캘린더는 그대로예요.`)) return;
    void run(async () => {
      const left = await stopMails();
      if (!left.on) forgetProfile();
      await client.invalidateQueries({ queryKey });
      toast("Gmail 읽기를 껐어요.", { description: "구글에 남은 읽기 권한까지 없애려면 '구글 연결 끊기'를 눌러 주세요." });
    });
  };
  const leaveNaver = () => {
    if (!window.confirm(`네이버 메일 연결을 끊을까요? 저장한 앱 비밀번호를 지우고, ${erased("네이버", !gmail.on)}`)) return;
    void run(async () => {
      const left = await disconnectNaver();
      if (!left.on) forgetProfile();
      await client.invalidateQueries({ queryKey });
      toast("네이버 메일 연결을 끊었어요.", { description: "네이버에서도 그 앱 비밀번호를 지우면 더 안전해요." });
    });
  };
  const now = !data.checked_at ? "처음 확인하고 있어요. 잠시 뒤 홈에서 볼 수 있어요." : data.checking ? "새 메일을 읽고 있어요." : `마지막 확인 ${checkedAt(data)} · 최근 2주 동안 온 채용 사이트 메일 ${data.read ?? 0}통`;
  return (
    <Card id="mails" className="scroll-mt-32 px-6 py-2">
      <div className="border-b border-border py-4">
        <div className="text-[16px] font-semibold">채용 사이트 소식</div>
        <p className="mt-1 text-[13px] text-fg-2">채용 사이트가 보낸 메일을 찾아, 메일 속 공고를 모두 홈에 보여 줘요. 마감이 가깝거나 바뀐 공고도 알려 줘요.</p>
        <div className="mt-2 space-y-1 text-[12px] text-muted">
          <p>읽는 곳: {(data.sites ?? ["사람인", "잡코리아"]).join(", ")}. 공고 알림을 메일로 받고 있어야 해요. {data.apply?.on ? "다른 메일은 제목에 면접, 전형, 입사 같은 말이 있을 때만 열어요." : "다른 곳에서 온 메일은 열지 않아요."}</p>
          <p>메일 본문은 저장하지 않고, 이메일·휴대전화 번호·&lsquo;○○○님&rsquo;을 가린 뒤 AI가 읽어요.</p>
        </div>
        {data.on && <p role="status" className={cn("mt-2 text-[12px]", data.error ? "text-warning" : "text-fg-2")}>{data.error ?? now} <Link href="/dashboard" className="whitespace-nowrap font-medium text-primary hover:underline">홈에서 보기</Link></p>}
      </div>
      {gmail.ready && (
        <Line icon={<Mail />} title="Gmail" desc={gmail.on ? `${gmail.email ?? "내 Gmail"}을 읽고 있어요.` : "켜면 구글 동의 화면이 열려요. 거기서 메일 읽기에 체크해 주세요."}>
          <Switch checked={gmail.on} disabled={busy} onCheckedChange={changeGmail} label="Gmail 읽기" />
        </Line>
      )}
      {naver.ready && (
        <Line icon={<Mail />} title="네이버 메일" desc={naver.error ? `지금은 ${naver.email}을 읽지 못해요.` : naver.on ? `${naver.email}을 읽고 있어요.` : "네이버에서 만든 앱 비밀번호로 연결해요. 순서대로 따라 하면 돼요."}
          extra={naver.on && (
            <div className="mt-2 flex items-center gap-1.5">
              <Button size="xs" variant="secondary" onClick={() => setAsking(true)} disabled={busy}>다시 연결</Button>
              <Button size="xs" variant="ghost" onClick={leaveNaver} disabled={busy}>끊기</Button>
            </div>
          )}>
          {naver.on ? <Badge tone={naver.error ? "warning" : "success"}>{naver.error ? "다시 연결 필요" : "연결됨"}</Badge>
            : <Button size="xs" onClick={() => setAsking(true)} disabled={busy}>연결</Button>}
        </Line>
      )}
      <NaverDialog open={asking} onOpenChange={setAsking} onConnected={(mails) => client.setQueryData(queryKey, mails)} />
      {data.pick?.ready && <Picking account={account} mails={data} />}
      {data.apply?.ready && <Applying account={account} mails={data} />}
    </Card>
  );
}

/** 지원한 회사가 보낸 메일도 읽기. 다른 메일의 제목까지 봐야 해서 따로 동의를 받는다 */
function Applying({ account, mails }: { account: string; mails: Mails }) {
  const client = useQueryClient();
  const [asking, setAsking] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const apply = mails.apply!;
  const stop = async () => {
    if (!window.confirm("지원 결과·면접 메일 읽기를 끌까요? 찾아 둔 메일 내용도 바로 지워요. 채용 사이트 소식은 그대로예요.")) return;
    setBusy(true);
    try {
      await stopApply();
      await client.invalidateQueries({ queryKey: mailsKey(account) });
      toast("지원 결과·면접 메일 읽기를 껐어요.");
    } catch (e) {
      toast.error("바꾸지 못했어요.", { description: e instanceof Error ? e.message : undefined });
    } finally { setBusy(false); }
  };
  return (
    <div id="mail-apply" className="scroll-mt-32">
      <Line icon={<Inbox />} title="지원 결과·면접 메일도 알려 주기"
        desc="지원한 회사가 보낸 결과, 면접 안내, 답장이나 서류를 기다리는 메일, 입사 안내, 제안을 찾아 날짜와 준비물을 알려 줘요. 결과는 나왔다고만 알려요."
        extra={<div className="mt-2 space-y-1 text-[12px] text-muted">
          {!mails.on && <p>위에서 메일을 먼저 연결해 주세요.</p>}
          {apply.on && <p role="status" className="text-fg-2">{apply.items.length ? <>최근 2주에 온 메일 {apply.items.length}통 <Link href="/dashboard#apply-mails" className="font-medium text-primary hover:underline">홈에서 보기</Link></> : mails.checking ? "메일을 찾고 있어요." : "아직 찾은 메일이 없어요."}</p>}
          {apply.on && !apply.slack && <p>아직 홈에서만 볼 수 있어요. <a href="#slack" className="font-medium text-primary hover:underline">내 슬랙 연결하기</a></p>}
        </div>}>
        <Switch checked={apply.on} disabled={busy || (!apply.on && !mails.on)} onCheckedChange={(on) => (on ? setAsking(true) : void stop())} label="지원 결과·면접 메일도 알려 주기" />
      </Line>
      <ApplyConsent account={account} slack={apply.slack} open={asking} onOpenChange={setAsking} />
    </div>
  );
}

/** 내 경력과 비교해 하나만 고르기. 무엇을 맡기는지 보여 주고 동의를 받은 뒤에 켠다(pick-consent.tsx) */
function Picking({ account, mails }: { account: string; mails: Mails }) {
  const client = useQueryClient();
  const { d } = useUserData();
  const [asking, setAsking] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const pick = mails.pick!;
  const boxes = boxesOf(mails), both = boxes.gmail.ready && boxes.naver.ready;
  const profile = pickProfile(d);
  const enough = canPick(profile);
  const stale = pick.on && enough && keptProfile(account) !== JSON.stringify(profile);
  const run = async (work: () => Promise<Mails | void>, done: string, more?: string) => {
    setBusy(true);
    try {
      const got = await work();
      if (got) client.setQueryData(mailsKey(account), got); else await client.invalidateQueries({ queryKey: mailsKey(account) });
      setAsking(false);
      toast(done, more ? { description: more } : undefined);
    } catch (e) {
      toast.error("바꾸지 못했어요.", { description: e instanceof Error ? e.message : undefined });
    } finally { setBusy(false); }
  };
  const change = (on: boolean) => {
    if (on) { setAsking(true); return; }
    if (window.confirm("공고 고르기를 끌까요? 서버에 맡긴 경력 요약과 지금까지 고른 기록을 바로 지워요.")) void run(stopPicking, "공고 고르기를 껐어요.", "맡긴 경력 요약과 고른 기록을 지웠어요.");
  };
  return (
    <div id="mail-pick" className={cn("scroll-mt-32", mails.apply?.ready && "border-b border-border")}>
      <Line icon={<Target />} title="내 경력과 비교해 하나만 고르기"
        desc="메일 한 통에 공고가 여러 개면 ‘내 경험’에 저장한 프로젝트와 비교해, 가장 잘 맞는 하나만 이유와 함께 알려 줘요. 맞는 공고가 없으면 알리지 않아요. 결과는 ‘지원 관리 › 공고별 지원 준비’에 모아 둬요."
        extra={<div className="mt-2 space-y-1 text-[12px] text-muted">
          {!mails.on && <p>위에서 {both ? "Gmail이나 네이버 메일을" : "메일을"} 먼저 연결해 주세요.</p>}
          {pick.on && <p role="status" className="text-fg-2">
            {pick.working ? "메일 속 공고를 비교하고 있어요." : `고른 공고 ${pick.picks.length}개 · 조용히 넘긴 메일 ${pick.quiet.length}통`} <Link href="/applications/prepare" className="font-medium text-primary hover:underline">보러 가기</Link>
          </p>}
          {pick.on && !pick.slack && <p>아직 사이트에서만 볼 수 있어요. <a href="#slack" className="font-medium text-primary hover:underline">내 슬랙 연결하기</a></p>}
          {stale && <p>맡긴 경력 요약이 지금 이 브라우저의 내용과 달라요. <button type="button" disabled={busy} onClick={() => void run(() => refreshPicking(account, profile), "경력 요약을 새로 고쳤어요.")} className="font-medium text-primary hover:underline disabled:opacity-50">지금 내용으로 새로 고치기</button></p>}
        </div>}>
        <Switch checked={pick.on} disabled={busy || (!pick.on && !mails.on)} onCheckedChange={change} label="내 경력과 비교해 하나만 고르기" />
      </Line>
      <PickConsent account={account} slack={pick.slack} open={asking} onOpenChange={setAsking} />
    </div>
  );
}
