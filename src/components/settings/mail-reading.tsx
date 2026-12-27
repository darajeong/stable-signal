"use client";
/** 환경설정 › 알림: 채용 사이트 알림 메일을 읽을 메일함(Gmail, 네이버) 잇고 끊기. 서버에 켜 두지 않았거나 로그인하지 않았으면 보이지 않는다 */
import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Mail, Target } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, Switch } from "@/components/ui/overlay";
import { canPick, forgetProfile, keptProfile, pickProfile, refreshPicking, startPicking, stopPicking } from "@/features/backend/mail-pick";
import { boxesOf, disconnectNaver, mailsKey, stopMails, type Mails } from "@/features/backend/mails";
import { checkedAt } from "@/features/backend/real-postings";
import { startGoogle } from "@/features/backend/reminders";
import { useAccountId } from "@/features/backend/use-backend";
import { useMails } from "@/features/backend/use-mails";
import { cn } from "@/lib/utils";
import { useUserData } from "@/stores/data";
import { Line } from "./connections";
import { NaverDialog } from "./naver-mail";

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
    if (ready && (spot === "mails" || spot === "mail-pick")) document.getElementById(spot)?.scrollIntoView({ block: "start" });
  }, [ready]);
  if (!data?.ready) return null;
  const { gmail, naver } = boxesOf(data);
  /** 끊으면 함께 지워지는 것. 다른 메일함이 남아 있으면 맡긴 경력 요약은 그대로 둔다 */
  const erased = (from: string, last: boolean) => `${from}에서 찾아 둔 공고 소식${data.pick?.on ? `과 고른 공고${last ? ", 맡긴 경력 요약" : ""}` : ""}도 지워요.`;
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
        <p className="mt-1 text-[13px] text-fg-2">채용 사이트가 보낸 메일만 찾아, 메일 속 공고를 모두 홈에 보여 줘요. 바뀐 공고와 마감도 알려 줘요.</p>
        <div className="mt-2 space-y-1 text-[12px] text-muted">
          <p>읽는 곳: {(data.sites ?? ["사람인", "잡코리아"]).join(", ")}. 공고 알림을 메일로 받고 있어야 하고, 다른 곳에서 온 메일은 열지 않아요.</p>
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
    </Card>
  );
}

/** 내 경력과 비교해 하나만 고르기. 경력은 이 브라우저에만 있어서, 무엇을 맡기는지 보여 주고 동의를 받은 뒤에 켠다 */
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
  const counts = ([["경험", profile.experiences.length], ["보유 기술", profile.skills.length], ["희망 직무", profile.roles.length], ["희망 지역·근무 형태", profile.places.length + profile.styles.length]] as const).filter(([, n]) => n > 0);
  const missing = [!profile.roles.length && "희망 직무", profile.years === null && "총 경력"].filter(Boolean).join("와 ");
  return (
    <div id="mail-pick" className="scroll-mt-32">
      <Line icon={<Target />} title="내 경력과 비교해 하나만 고르기"
        desc="메일 한 통에 공고가 여러 개면 ‘내 경험’에 저장한 프로젝트와 비교해, 가장 잘 맞는 하나만 이유와 함께 알려 줘요. 맞는 공고가 없으면 알리지 않고 홈에만 적어 둬요."
        extra={<div className="mt-2 space-y-1 text-[12px] text-muted">
          {!mails.on && <p>위에서 {both ? "Gmail이나 네이버 메일을" : "메일을"} 먼저 연결해 주세요.</p>}
          {pick.on && <p role="status" className="text-fg-2">
            {pick.working ? "메일 속 공고를 비교하고 있어요." : `고른 공고 ${pick.picks.length}개 · 조용히 넘긴 메일 ${pick.quiet.length}통`} <Link href="/dashboard" className="font-medium text-primary hover:underline">홈에서 보기</Link>
          </p>}
          {pick.on && !pick.slack && <p>아직 홈에서만 볼 수 있어요. <a href="#slack" className="font-medium text-primary hover:underline">내 슬랙 연결하기</a></p>}
          {stale && <p>맡긴 경력 요약이 지금 이 브라우저의 내용과 달라요. <button type="button" disabled={busy} onClick={() => void run(() => refreshPicking(account, profile), "경력 요약을 새로 고쳤어요.")} className="font-medium text-primary hover:underline disabled:opacity-50">지금 내용으로 새로 고치기</button></p>}
        </div>}>
        <Switch checked={pick.on} disabled={busy || (!pick.on && !mails.on)} onCheckedChange={change} label="내 경력과 비교해 하나만 고르기" />
      </Line>
      <Dialog open={asking && !enough} onOpenChange={setAsking}>
        <DialogContent size="sm" title="먼저 내 경험을 넣어 주세요" desc="메일 속 공고를 ‘내 경험’에 저장한 프로젝트와 비교해요."
          footer={<><Button variant="ghost" onClick={() => setAsking(false)}>나중에</Button><Link href="/career/experience" className={buttonVariants()}>내 경험으로 가기</Link></>}>
          <div className="space-y-2 text-[13px] leading-relaxed text-fg-2">
            <p>{d.projects.length ? "저장한 프로젝트를 모두 제외해 두었어요. 내 경험에서 비교에 쓸 프로젝트를 다시 넣어 주세요." : "이 계정에는 아직 저장한 경험이 없어요. 이력서나 포트폴리오를 PDF나 Word로 올리면 AI가 프로젝트로 정리해요."}</p>
            <p>채용 사이트에 설정해 둔 조건은 다시 적지 않아도 돼요. 희망 직무는 적어 두면 더 잘 골라요.</p>
            {!d.projects.length && <p className="text-muted">경험은 넣은 브라우저에만 저장돼요. 다른 컴퓨터나 데모 화면에서 본 경험은 여기에 없어요.</p>}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={asking && enough} onOpenChange={setAsking}>
        <DialogContent title="경력 요약을 맡기고 켤까요?" desc="메일은 이 사이트를 닫아 둔 사이에도 와요. 그때 비교하려면 경력 요약이 서버에 있어야 해요."
          footer={<><Button variant="ghost" onClick={() => setAsking(false)}>취소</Button><Button disabled={busy} loading={busy} onClick={() => void run(() => startPicking(account, profile), "공고 고르기를 켰어요.", "이미 온 메일부터 비교하고 있어요. 1~2분쯤 걸려요.")}>동의하고 켜기</Button></>}>
          <dl className="space-y-4 text-[13px] leading-relaxed">
            <div><dt className="font-semibold">맡기는 것</dt>
              <dd className="mt-1.5 flex flex-wrap gap-1.5">{counts.map(([name, n]) => <span key={name} className="rounded-full bg-surface-2 px-2.5 py-1">{name} <b className="num font-semibold">{n}</b></span>)}{profile.years !== null && <span className="rounded-full bg-surface-2 px-2.5 py-1">총 경력 <b className="num font-semibold">{profile.years}년</b></span>}</dd>
              <dd className="mt-1.5 text-fg-2">경험은 이름과 한 일, 성과만 800자까지 보내요.</dd>
              {missing && <dd className="mt-1 text-fg-2">{missing}도 적어 두면 안 맞는 공고를 더 잘 걸러요. 안 적어도 켤 수 있어요. <Link href="/career/profile" className="font-medium text-primary hover:underline">적으러 가기</Link></dd>}</div>
            <div><dt className="font-semibold">맡기지 않는 것</dt><dd className="mt-1 text-fg-2">이름, 연락처, 연봉, 다닌 회사 이름 칸, 올린 파일은 보내지 않아요. 경험 글 안에 직접 적은 회사 이름은 함께 가요.</dd></div>
            <div><dt className="font-semibold">어떻게 쓰나요</dt><dd className="mt-1 text-fg-2">잠가서 저장하고, 메일이 오면 메일 속 공고와 함께 AI(OpenAI)가 비교하는 데만 써요. 내용을 고치면 이 브라우저가 다시 맡겨요.</dd></div>
            <div><dt className="font-semibold">언제 지우나요</dt><dd className="mt-1 text-fg-2">이 스위치를 끄거나, 메일 읽기를 모두 끄거나, 계정을 지우면 바로 지워요.</dd></div>
          </dl>
          {!profile.experiences.length && <p role="status" className="mt-4 text-[13px] text-warning">저장한 경험이 없어서 희망 조건만으로 비교해요. <Link href="/career/experience" className="font-medium underline">내 경험 넣기</Link></p>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
