"use client";
import * as React from "react";
import { AppWindow, Mail, NotebookPen } from "lucide-react";
import { useUserData } from "@/stores/data";
import { Badge, Callout, Card, Empty } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";
import { cn, fmtDateTime } from "@/lib/utils";

export function OutboxPanel() {
  const { d } = useUserData();
  const [sel, setSel] = React.useState(d.outbox[0]?.id);
  const cur = d.outbox.find((o) => o.id === sel);
  return (
    <div>
      <p className="mb-3 text-[13px] text-muted">승인된 결과물만 이곳에 기록돼요. 실제 이메일 발송이나 외부 서비스 생성은 일어나지 않아요.</p>
      <Callout tone="info" className="mb-4" title="한 번만 기록돼요">같은 승인 요청은 한 번만 기록돼요. 승인 버튼을 여러 번 눌러도 발송 기록은 1건이에요.</Callout>
      {d.outbox.length === 0 ? <Card><Empty icon={<Sig mood="sleepy" size={60} />} title="모의 발송 기록이 없어요." desc="승인 요청을 승인하면 여기에 기록돼요." /></Card> : (
        <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
          <Card className="h-fit overflow-hidden"><ul className="divide-y divide-border">{d.outbox.map((o) => (
            <li key={o.id}><button onClick={() => setSel(o.id)} className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-surface-2/50", sel === o.id && "bg-primary-surface/40")}>
              {o.channel.startsWith("Notion") ? <NotebookPen className="mt-0.5 size-4 text-muted" /> : o.channel.startsWith("앱") ? <AppWindow className="mt-0.5 size-4 text-muted" /> : <Mail className="mt-0.5 size-4 text-muted" />}
              <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-medium">{o.subject}</div><div className="mt-0.5 truncate text-[12px] text-muted">{o.to}</div></div>
              <span className="text-[11px] text-muted">{fmtDateTime(o.createdAt).slice(5)}</span>
            </button></li>
          ))}</ul></Card>
          {cur && <Card className="p-6"><div className="flex items-center gap-2"><Badge>{cur.channel}</Badge><span className="text-[12px] text-muted">{fmtDateTime(cur.createdAt)}</span></div><h2 className="mt-2 text-[18px] font-semibold">{cur.subject}</h2><div className="mt-1 text-[13px] text-muted">받는 곳: {cur.to}</div><pre className="mt-5 rounded-[12px] border border-border bg-surface-2 p-4 font-sans text-[14px] leading-relaxed whitespace-pre-wrap">{cur.body}</pre><div className="mt-4 text-[11px] text-muted">기록 번호 <span className="font-mono">{cur.idempotencyKey.slice(-8)}</span> · 같은 승인은 한 번만 기록돼요</div></Card>}
        </div>
      )}
    </div>
  );
}
