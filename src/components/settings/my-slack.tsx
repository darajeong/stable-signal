"use client";
/** 환경설정 › 받을 곳: 내 슬랙 연결 (backend/app/my_slack.py). 웹훅 주소는 비밀번호처럼 다룬다: 서버에 잠가 두고 화면에 다시 보여 주지 않는다 */
import * as React from "react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Input, Label } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { connectSlack, slackAppLink } from "@/features/backend/reminders";

/** 저절로 오는 알림을 켜면 서버에 맡기는 것 (features/backend/alerts.ts의 alertWatch) */
export const KEPT_FOR_ALERTS = "희망 직무, 경력 연수, 지원 마감일, 면접 날짜, 지난 지원의 결과 사유";
const START = "https://hooks.slack.com/services/";

/** first: 처음 연결하는지. 이때는 저절로 오는 알림도 함께 켠다(connections.tsx) */
export function SlackDialog({ open, first, onOpenChange, onConnected }: { open: boolean; first: boolean; onOpenChange: (v: boolean) => void; onConnected: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="내 슬랙 연결하기" desc="처음 한 번만 하면 돼요. 3분쯤 걸려요.">
        <Steps first={first} onConnected={() => { onOpenChange(false); onConnected(); }} />
      </DialogContent>
    </Dialog>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-surface text-[12px] font-semibold text-primary">{n}</span>
      <div className="min-w-0 flex-1"><div className="text-[14px] font-medium">{title}</div><div className="mt-1 space-y-2 text-[13px] leading-relaxed text-fg-2">{children}</div></div>
    </li>
  );
}

function Steps({ first, onConnected }: { first: boolean; onConnected: () => void }) {
  const [url, setUrl] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const id = React.useId();
  const connect = async () => {
    if (busy) return;
    if (!url.trim().startsWith(START)) { setError(`${START}로 시작하는 주소를 통째로 붙여넣어 주세요.`); return; }
    setBusy(true); setError("");
    try {
      await connectSlack(url);
      toast.success("슬랙을 연결했어요.", { description: "방금 슬랙에 확인 메시지를 하나 보냈어요." });
      onConnected();
    } catch (e) {
      setError(e instanceof Error ? e.message : "연결하지 못했어요. 잠시 뒤 다시 해 주세요.");
      setBusy(false);
    }
  };
  return (
    <ol className="space-y-5">
      <Step n={1} title="알림을 보내 줄 슬랙 앱 만들기">
        <p>아래 단추를 누르면 이름과 권한이 채워진 화면이 열려요. 알림을 받을 워크스페이스를 고르고 Next, Create를 눌러 주세요.</p>
        <a href={slackAppLink(window.location.origin)} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm", variant: "secondary" })}><ExternalLink />슬랙 앱 만들기 열기</a>
      </Step>
      <Step n={2} title="받을 채널 고르기">
        <p>만든 앱의 왼쪽 메뉴에서 <b className="font-semibold text-fg">Incoming Webhooks</b>를 누르고, 꺼져 있으면 켜 주세요. 맨 아래 <b className="font-semibold text-fg">Add New Webhook</b>을 누른 뒤 채널을 골라 허용해요.</p>
        <p className="text-[12px] text-muted">나만 보려면 채널 목록에서 내 이름을 고르세요.</p>
      </Step>
      <Step n={3} title="주소 복사해서 붙여넣기">
        <p>생긴 <b className="font-semibold text-fg">Webhook URL</b>을 복사해 아래에 붙여넣어 주세요.</p>
        <form onSubmit={(e) => { e.preventDefault(); void connect(); }} className="space-y-2">
          <Label htmlFor={id} className="sr-only">슬랙 웹훅 주소</Label>
          {/* 화면을 같이 보는 사람에게 주소가 보이지 않게 가린다. 비밀번호 칸으로 만들면 브라우저가 저장하려고 해서 모양만 가린다 */}
          <Input id={id} value={url} onChange={(e) => { setUrl(e.target.value); setError(""); }} placeholder={`${START}…`} autoComplete="off" spellCheck={false} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} style={url ? { WebkitTextSecurity: "disc" } as React.CSSProperties : undefined} />
          {error && <p id={`${id}-error`} role="alert" className="text-[13px] text-error">{error}</p>}
          {first && <p className="rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-fg-2">연결하면 마감, 면접, 바뀐 공고, 새 공고 알림도 켜져요. 알림을 보내려고 {KEPT_FOR_ALERTS}를 서버에 맡기고, 새 공고를 고르거나 재도전 전략을 쓸 때 AI에 보내요. 알림 설정에서 &lsquo;슬랙으로 받기&rsquo;를 끄면 바로 지워요.</p>}
          <Button type="submit" className="w-full" loading={busy} disabled={!url.trim() || busy}>{busy ? "확인 메시지 보내는 중" : "연결하고 확인 메시지 보내기"}</Button>
        </form>
        <p className="text-[12px] text-muted">이 주소를 아는 사람은 누구나 그 채널에 글을 보낼 수 있어요. 잠가서 저장하고 다시 보여 드리지 않으니, 다른 사람에게 알려 주지 마세요.</p>
      </Step>
    </ol>
  );
}
