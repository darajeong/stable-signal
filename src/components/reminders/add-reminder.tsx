"use client";
import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { fromInput, isPast, whenText, type Connections } from "@/features/backend/reminders";
import { bookReminder } from "@/features/sig-actions";
import type { ReminderChannel } from "@/stores/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/primitives";
import { seoulDay } from "@/lib/schedule";
import { ChannelPicker, usableChannels } from "./channel-picker";
import { WhenPicker } from "./when-picker";

const tomorrow = () => `${seoulDay(new Date(Date.now() + 86_400_000))}T09:00`;

/** 시그에게 말하지 않고 직접 알림을 예약하는 칸 (환경설정 › 알림) */
export function AddReminder({ links, failed, onAdded }: { links: Connections | null; failed: boolean; onAdded: () => void }) {
  const [title, setTitle] = React.useState("");
  const [at, setAt] = React.useState(tomorrow);
  const [today] = React.useState(() => seoulDay());
  const [picked, setPicked] = React.useState<ReminderChannel[] | null>(null);
  const [busy, setBusy] = React.useState(false);
  const usable = usableChannels(links);
  const channels = usable.filter((id) => (picked ?? usable).includes(id));

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const time = fromInput(at);
    const name = title.trim();
    if (!name) { toast.error("무엇을 알려 드릴지 적어 주세요."); return; }
    if (!time || isPast(time)) { toast.error("앞으로 올 시각을 골라 주세요."); return; }
    setBusy(true);
    try {
      if (!await bookReminder(name, time, channels)) return;
      setTitle("");
      toast.success("알림을 추가했어요.", { description: `${whenText(time)} · ${name}` });
      onAdded();
    } catch (error) {
      toast.error("추가하지 못했어요.", { description: error instanceof Error ? error.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={add} className="rounded-[12px] bg-surface-2 p-4 text-[13px]">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-[12px] text-muted">할 일<Input value={title} maxLength={100} disabled={busy} placeholder="예: 자소서 제출" onChange={(e) => setTitle(e.target.value)} className="mt-1 h-9 text-[13px]" /></label>
        <div className="text-[12px] text-muted">알릴 시각<WhenPicker value={at} today={today} onChange={setAt} disabled={busy} /></div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ChannelPicker links={links} failed={failed} value={channels} onChange={setPicked} disabled={busy} href="#channels" />
        <Button type="submit" size="sm" loading={busy} disabled={busy || (!links && !failed)}><Plus />알림 추가</Button>
      </div>
    </form>
  );
}
