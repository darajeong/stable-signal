"use client";
/**
 * 인사팀에 보내는 메일 (로그인한 사람). 연결한 내 Gmail로 바로 보내거나, 메일 앱으로 열거나, 복사한다.
 * 보내기는 이 화면에서 단추를 누르고 확인까지 한 때만 한다. 시그가 저절로 보내는 일은 없다.
 */
import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Copy, Mail, MailOpen, Send } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, Input, Label, Textarea } from "@/components/ui/primitives";
import { useAccountId } from "@/features/backend/use-backend";
import { BackendError } from "@/features/backend/client";
import { readConnections, sendMail } from "@/features/backend/reminders";
import { cn, uid } from "@/lib/utils";
import { useData } from "@/stores/data";
import type { Application } from "@/types";

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
export interface MailTemplate { label: string; subject: string; body: string }

/** 받은 메일에 적힌 주소. 없으면 빈 칸 */
const replyTo = (app: Application) => app.hrMails.filter((m) => m.direction === "수신").map((m) => `${m.from}\n${m.body}`.match(EMAIL)?.[0]).find(Boolean) ?? "";

export function MailComposer({ app, templates, className }: { app: Application; templates: MailTemplate[]; className?: string }) {
  const update = useData((s) => s.update), account = useAccountId(), id = React.useId();
  const [at, setAt] = React.useState(0);
  const [to, setTo] = React.useState(() => replyTo(app));
  const [subject, setSubject] = React.useState(templates[0].subject);
  const [body, setBody] = React.useState(templates[0].body);
  const [busy, setBusy] = React.useState(false);
  const links = useQuery({ queryKey: ["connections", account], queryFn: readConnections, enabled: !!account, staleTime: 60_000, retry: 1 });
  const google = links.data?.google;
  const ready = EMAIL.test(to.trim()) && !!subject.trim() && !!body.trim();
  const choose = (n: number) => { setAt(n); setSubject(templates[n].subject); setBody(templates[n].body); };

  const send = async () => {
    const mail = { to: to.trim(), subject: subject.trim(), body: body.trim() };
    if (!window.confirm(`${mail.to}에게 이 메일을 보낼까요?\n${google?.email}에서 바로 보내고, 보낸 뒤에는 되돌릴 수 없어요.`)) return;
    setBusy(true);
    try {
      await sendMail(mail);
      update((dd) => ({ applications: dd.applications.map((a) => (a.id === app.id ? { ...a, updatedAt: new Date().toISOString(), hrMails: [{ id: uid("mail"), at: new Date().toISOString(), from: mail.to, subject: mail.subject, body: mail.body, direction: "발신" as const }, ...a.hrMails] } : a)) }));
      toast.success("메일을 보냈어요.", { description: "Gmail의 보낸편지함에서도 볼 수 있어요." });
    } catch (error) {
      if (error instanceof BackendError && error.status < 500) { toast.error("메일을 보내지 않았어요.", { description: error.status === 422 ? "받는 사람 주소와 내용을 확인해 주세요." : error.message }); return; }
      toast.error("메일을 보냈는지 확인하지 못했어요.", { description: `${error instanceof Error ? error.message : ""} 다시 보내기 전에 Gmail의 보낸편지함을 확인해 주세요.`.trim() });
    } finally { setBusy(false); }
  };
  const copy = () => navigator.clipboard.writeText(`${subject}\n\n${body}`).then(() => toast("제목과 본문을 복사했어요."), () => toast.error("복사하지 못했어요."));

  return (
    <Card className={cn("p-5", className)}>
      <div className="flex items-center gap-2 text-[15px] font-semibold"><Mail className="size-4" />메일 쓰기</div>
      <div className="mt-3 flex flex-wrap gap-1.5">{templates.map((t, n) => <button key={t.label} type="button" aria-pressed={n === at} onClick={() => choose(n)} className={cn("rounded-full border px-2.5 py-1 text-[12px]", n === at ? "border-primary bg-primary-surface text-primary" : "border-border hover:border-primary hover:text-primary")}>{t.label}</button>)}</div>
      <div className="mt-4 space-y-3">
        <div><Label htmlFor={`${id}-to`}>받는 사람</Label><Input id={`${id}-to`} type="email" placeholder="채용 담당자의 메일 주소" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div><Label htmlFor={`${id}-s`}>제목</Label><Input id={`${id}-s`} maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
        <div><Label htmlFor={`${id}-b`}>본문</Label><Textarea id={`${id}-b`} rows={9} maxLength={10000} value={body} onChange={(e) => setBody(e.target.value)} /></div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {google?.gmail && <Button size="sm" onClick={() => void send()} disabled={!ready} loading={busy}><Send />내 Gmail로 보내기</Button>}
        <a href={`mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`} className={buttonVariants({ size: "sm", variant: google?.gmail ? "secondary" : "primary" })}><MailOpen />메일 앱에서 열기</a>
        <Button size="sm" variant="secondary" onClick={() => void copy()}><Copy />복사</Button>
      </div>
      <p className="mt-2 text-[12px] text-muted">{google?.gmail ? `${google.email}에서 보내요. 단추를 누르고 확인하기 전에는 보내지 않아요.` : <>여기서 바로 보내려면 <Link href="/settings#channels" className="font-medium text-primary hover:underline">환경설정에서 Gmail을 연결</Link>해 주세요.</>}</p>
    </Card>
  );
}
