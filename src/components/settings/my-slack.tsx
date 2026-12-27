"use client";
/** 환경설정 › 받을 곳: 내 슬랙 연결 (backend/app/my_slack.py). 웹훅 주소는 비밀번호처럼 다룬다: 서버에 잠가 두고 화면에 다시 보여 주지 않는다 */
import * as React from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Input, Label } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { connectSlack, slackAppLink } from "@/features/backend/reminders";
import { cn } from "@/lib/utils";

/** 저절로 오는 알림을 켜면 서버에 맡기는 것 (features/backend/alerts.ts의 alertWatch) */
export const KEPT_FOR_ALERTS = "희망 직무, 경력 연수, 지원 마감일, 면접 날짜, 지난 지원의 결과 사유";
const START = "https://hooks.slack.com/services/";
const APPS = "https://api.slack.com/apps";

/** first: 처음 연결하는지. 이때는 저절로 오는 알림도 함께 켠다(connections.tsx) */
export function SlackDialog({ open, first, onOpenChange, onConnected }: { open: boolean; first: boolean; onOpenChange: (v: boolean) => void; onConnected: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="내 슬랙 연결하기" desc="슬랙에서 단추 몇 개를 누르고, 주소 하나를 복사해 오면 끝나요.">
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

/** 슬랙 화면에서 누를 것을 순서대로. go는 슬랙의 초록 단추, 나머지는 메뉴나 목록이다. 이름은 12/27에 실제 화면에서 옮겼다 */
function Press({ items }: { items: { name: string; go?: boolean; note?: string }[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2" aria-label="차례로 누를 것">
      {items.map(({ name, go, note }, i) => (
        <li key={name} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted" aria-hidden />}
          {note && <span className="text-[12px] text-muted">{note}</span>}
          <span className={cn("rounded-[6px] border px-2 py-0.5 text-[12px] font-semibold", go ? "border-transparent bg-[#007a5a] text-white" : "border-border bg-surface-2 text-fg")}>{name}</span>
        </li>
      ))}
    </ol>
  );
}

/** 실제로 막혔던 곳과 푸는 방법 */
function Stuck({ first }: { first: boolean }) {
  const apps = <a href={APPS} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">슬랙 앱 목록</a>;
  const rows: [string, React.ReactNode][] = [
    ["빨간 글씨로 Installation was not completed가 나와요", <>채널을 고르기 전에 창이 닫힌 거예요. <b>Create and Install</b>을 다시 눌러 주세요.</>],
    ["슬랙 창을 닫아 버렸어요", <>{apps}에서 <b>Stable Signal 알림</b>을 누르면 3번부터 이어서 할 수 있어요.</>],
    [first ? "맨 아래에 주소가 없어요" : "받는 곳만 바꾸고 싶어요", <>{!first && <>{apps}에서 <b>Stable Signal 알림</b>을 누르고 </>}<b>Incoming Webhooks</b> 맨 아래의 <b>Add New Webhook</b>을 누른 뒤, 받을 곳을 고르고 <b>허용</b>을 누르면 새 주소가 생겨요.</>],
    ["슬랙이 영어로 나와요", <><b>(나)</b>는 <b>(you)</b>, <b>허용</b>은 <b>Allow</b>예요.</>],
  ];
  return (
    <details className="mt-5 border-t border-border pt-4 text-[13px]">
      <summary className="cursor-pointer font-medium text-fg-2">하다가 막혔나요?</summary>
      <dl className="mt-3 space-y-3 leading-relaxed [&_b]:font-semibold [&_b]:text-fg">
        {rows.map(([when, how]) => <div key={when}><dt className="font-medium">{when}</dt><dd className="text-fg-2">{how}</dd></div>)}
      </dl>
    </details>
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
    <>
      <ol className="space-y-5">
        <Step n={1} title="슬랙 앱 만들기">
          <p>이름과 설정은 미리 채워 뒀어요. 열리는 화면에서 내 워크스페이스를 고르고, 아래 순서로 누르기만 하세요.</p>
          <a href={slackAppLink(window.location.origin)} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}><ExternalLink />슬랙 열기</a>
          <Press items={[{ name: "Next", go: true }, { name: "Create and Install", go: true }]} />
        </Step>
        <Step n={2} title="나에게만 오게 하기">
          <p>작은 창이 뜨면 &lsquo;채널 검색&rsquo; 칸을 눌러 <b className="font-semibold text-fg">(나)</b>가 붙은 내 이름을 고르세요.</p>
          <Press items={[{ name: "내 이름 (나)" }, { name: "허용", go: true }]} />
          <p className="text-[12px] text-muted"># 이 붙은 채널을 고르면 그 채널 사람들도 내 알림을 봐요.</p>
        </Step>
        <Step n={3} title="주소 복사하기">
          <p>&lsquo;Stable Signal 알림 is ready!&rsquo;가 나오면 맨 아래 초록 단추부터 누르세요. 검은 상자들은 개발자용이라 넘어가도 돼요.</p>
          <Press items={[{ name: "Go to App Settings", go: true }, { name: "Incoming Webhooks", note: "왼쪽 메뉴" }, { name: "Copy", note: "맨 아래" }]} />
        </Step>
        <Step n={4} title="여기에 붙여넣기">
          <form onSubmit={(e) => { e.preventDefault(); void connect(); }} className="space-y-2">
            <Label htmlFor={id} className="sr-only">슬랙 웹훅 주소</Label>
            {/* 화면을 같이 보는 사람에게 주소가 보이지 않게 가린다. 비밀번호 칸으로 만들면 브라우저가 저장하려고 해서 모양만 가린다 */}
            <Input id={id} value={url} onChange={(e) => { setUrl(e.target.value); setError(""); }} placeholder={`${START}…`} autoComplete="off" spellCheck={false} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} style={url ? { WebkitTextSecurity: "disc" } as React.CSSProperties : undefined} />
            {error && <p id={`${id}-error`} role="alert" className="text-[13px] text-error">{error}</p>}
            {first && <p className="rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-fg-2">연결하면 마감, 면접, 바뀐 공고, 새 공고 알림도 켜져요. 알림을 보내려고 {KEPT_FOR_ALERTS}를 서버에 맡기고, 새 공고를 고르거나 재도전 전략을 쓸 때 AI에 보내요. 알림 설정에서 &lsquo;슬랙으로 받기&rsquo;를 끄면 바로 지워요.</p>}
            <Button type="submit" className="w-full" loading={busy} disabled={!url.trim() || busy}>{busy ? "확인 메시지 보내는 중" : "연결하기"}</Button>
          </form>
          <p className="text-[12px] text-muted">슬랙에 &lsquo;연결됐어요!&rsquo;라고 오면 끝이에요. 이 주소는 비밀번호와 같으니 다른 사람에게 보내지 마세요. 잠가서 저장하고 다시 보여 드리지 않아요.</p>
        </Step>
      </ol>
      <Stuck first={first} />
    </>
  );
}
