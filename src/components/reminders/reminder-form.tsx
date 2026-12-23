"use client";
import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { fromInput, isPast, toInput, whenText, type BookedRow, type Connections } from "@/features/backend/reminders";
import { bookReminder, dropReplaced } from "@/features/sig-actions";
import { useData, type ReminderChannel } from "@/stores/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/primitives";
import { seoulDay } from "@/lib/schedule";
import { ChannelPicker, usableChannels } from "./channel-picker";
import { WhenPicker } from "./when-picker";

const tomorrow = () => `${seoulDay(new Date(Date.now() + 86_400_000))}T09:00`;
interface Shared { links: Connections | null; failed: boolean }

/** 할 일, 알릴 시각, 알릴 곳을 고르는 칸. onSave가 false를 돌려주면 적은 내용을 그대로 둔다 */
function ReminderForm({ links, failed, first, fail, onSave, buttons }: Shared & {
  first?: BookedRow; fail: string; onSave: (title: string, at: string, channels: ReminderChannel[]) => Promise<boolean>; buttons: (busy: boolean) => React.ReactNode;
}) {
  const [title, setTitle] = React.useState(first?.title ?? "");
  const [at, setAt] = React.useState(() => (first ? toInput(first.at) : tomorrow()));
  const [today] = React.useState(() => seoulDay());
  const [picked, setPicked] = React.useState<ReminderChannel[] | null>(first?.channels ?? null);
  const [busy, setBusy] = React.useState(false);
  const usable = usableChannels(links);
  const channels = usable.filter((id) => (picked ?? usable).includes(id));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const time = fromInput(at);
    const name = title.trim();
    if (!name) { toast.error("무엇을 알려 드릴지 적어 주세요."); return; }
    if (!time || isPast(time)) { toast.error("앞으로 올 시각을 골라 주세요."); return; }
    setBusy(true);
    try {
      if (await onSave(name, time, channels) && !first) setTitle("");
    } catch (error) {
      toast.error(fail, { description: error instanceof Error ? error.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} aria-label={first ? `${first.title} 알림 수정` : "알림 추가"} className="rounded-[12px] bg-surface-2 p-4 text-[13px]">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-[12px] text-muted">할 일<Input value={title} maxLength={100} disabled={busy} placeholder="예: 자소서 제출" onChange={(e) => setTitle(e.target.value)} className="mt-1 h-9 text-[13px]" /></label>
        <div className="text-[12px] text-muted">알릴 시각<WhenPicker value={at} today={today} onChange={setAt} disabled={busy} /></div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ChannelPicker links={links} failed={failed} value={channels} onChange={setPicked} disabled={busy} href="#channels" />
        <div className="flex gap-2">{buttons(busy)}</div>
      </div>
    </form>
  );
}

/** 시그에게 말하지 않고 직접 알림을 예약하는 칸 (환경설정 › 알림) */
export function AddReminder({ links, failed, onAdded }: Shared & { onAdded: () => void }) {
  const add = async (title: string, at: string, channels: ReminderChannel[]) => {
    if (!await bookReminder(title, at, channels)) return false;
    toast.success("알림을 추가했어요.", { description: `${whenText(at)} · ${title}` });
    onAdded();
    return true;
  };
  return <ReminderForm links={links} failed={failed} fail="추가하지 못했어요." onSave={add} buttons={(busy) => <Button type="submit" size="sm" loading={busy} disabled={busy || (!links && !failed)}><Plus />알림 추가</Button>} />;
}

/** 예약한 알림의 할 일, 날짜, 시각, 알릴 곳을 고치는 칸 */
export function EditReminder({ row, links, failed, onClose, onSaved }: Shared & { row: BookedRow; onClose: () => void; onSaved: () => void }) {
  const save = async (title: string, at: string, channels: ReminderChannel[]) => {
    const same = title === row.title && Date.parse(at) === Date.parse(row.at) && channels.length === row.channels.length && channels.every((c) => row.channels.includes(c));
    if (same) { onClose(); return true; }
    // 서버에 맡긴 알림도 이 브라우저의 목록에 짝이 있으면 같이 바꾼다
    const s = useData.getState();
    const mine = s.byUser[s.currentUserId]?.reminders?.find((r) => (row.server ? r.serverId === row.id : r.id === row.id));
    if (!await bookReminder(title, at, channels)) return false;
    const note = await dropReplaced({ id: mine?.id, serverId: row.server ? row.id : undefined });
    if (note) toast(note); else toast.success("알림을 바꿨어요.", { description: `${whenText(at)} · ${title}` });
    onClose();
    onSaved();
    return true;
  };
  return (
    <ReminderForm first={row} links={links} failed={failed} fail="바꾸지 못했어요. 예약은 그대로 있어요." onSave={save} buttons={(busy) => (
      <>
        <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={onClose}>닫기</Button>
        <Button type="submit" size="sm" loading={busy} disabled={busy || (!links && row.server)}>저장</Button>
      </>
    )} />
  );
}
