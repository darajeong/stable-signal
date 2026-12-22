"use client";
import * as React from "react";
import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import { CHANNELS, readConnections, type Connections } from "@/features/backend/reminders";
import { TONES } from "@/features/sig-actions";
import { useData, useMe } from "@/stores/data";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";

/** 대화창 위 '말투' 글자를 누르면 열리는 작은 메뉴: 말투와 알림 받을 곳. 대화창 모양은 그대로 둔다 */
export function SigOptions({ label, onLeave }: { label: string; onLeave: () => void }) {
  const { data } = useMe();
  const update = useData((s) => s.update);
  const [open, setOpen] = React.useState(false);
  const [links, setLinks] = React.useState<Connections | null | "실패">(null);
  const tone = data?.settings.aiTone ?? TONES[0].id;
  const change = (next: boolean) => {
    setOpen(next);
    if (next) readConnections().then(setLinks).catch(() => setLinks("실패"));
  };
  const state = (id: (typeof CHANNELS)[number]["id"]) => {
    if (!links) return "확인 중…";
    if (links === "실패") return "확인 못함";
    return (id === "slack" ? links.slack : links.google[id]) ? "연결됨" : "연결 안 됨";
  };
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <button type="button" className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-[6px] px-1 py-0.5 text-[11px] text-muted hover:bg-surface-2 hover:text-fg" aria-label="말투와 연결 바꾸기">말투 · {tone === TONES[0].id ? label : tone}<ChevronDown className="size-3" /></button>
      </PopoverTrigger>
      <PopoverContent className="w-[232px] p-3">
        <div className="text-[11px] font-medium text-muted">말투</div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {TONES.map((t) => (
            <button key={t.id} type="button" aria-pressed={tone === t.id} onClick={() => update((d) => ({ settings: { ...d.settings, aiTone: t.id } }))} className={cn("inline-flex h-8 items-center justify-center gap-1 rounded-[8px] border text-[12px]", tone === t.id ? "border-primary bg-primary-surface font-medium text-primary" : "border-border text-fg-2 hover:border-primary/50")}>
              {tone === t.id && <Check className="size-3" />}{t.short}
            </button>
          ))}
        </div>
        <div className="mt-3 border-t border-border pt-2.5 text-[11px] font-medium text-muted">알림 받을 곳</div>
        <ul className="mt-1 space-y-1 text-[12px]">
          {CHANNELS.map((c) => <li key={c.id} className="flex items-center justify-between"><span>{c.label}</span><span className={state(c.id) === "연결됨" ? "font-medium text-success" : "text-muted"}>{state(c.id)}</span></li>)}
        </ul>
        <Link href="/settings#integrations" onClick={() => { setOpen(false); onLeave(); }} className="mt-2.5 block text-[12px] font-medium text-primary hover:underline">연결·모델 설정 열기</Link>
      </PopoverContent>
    </Popover>
  );
}
