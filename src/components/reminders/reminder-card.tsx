"use client";
import * as React from "react";
import Link from "next/link";
import { AlarmClock, CalendarPlus, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { calendarLink, CHANNELS, createReminder, fromInput, isPast, readConnections, toInput, whenText, type Connections } from "@/features/backend/reminders";
import { cancelOnServer, closeReminder } from "@/features/sig-actions";
import { useData, useMe, type ChatReminder, type ReminderChannel } from "@/stores/data";
import { Button } from "@/components/ui/button";
import { seoulDay } from "@/lib/schedule";
import { uid } from "@/lib/utils";
import { WhenPicker } from "./when-picker";

const openTo = (c: Connections | null, id: ReminderChannel) => !!c && (id === "slack" ? c.slack : c.google[id]);
const field = "mt-1 w-full rounded-[8px] border border-border bg-surface px-2.5 py-1.5 text-[13px] text-fg outline-none focus:border-primary";

/** 시그가 읽은 알림을 보여 주고, 사용자가 누른 뒤에만 예약한다 */
export function ReminderCard({ messageId, reminder }: { messageId: string; reminder: ChatReminder }) {
  const { data } = useMe();
  const update = useData((s) => s.update);
  const [title, setTitle] = React.useState(reminder.title);
  const [at, setAt] = React.useState(() => toInput(reminder.at));
  const [today] = React.useState(() => seoulDay());
  const [links, setLinks] = React.useState<Connections | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [picked, setPicked] = React.useState<ReminderChannel[] | null>(null);
  const [busy, setBusy] = React.useState(false);
  const waiting = reminder.state === "확인";

  React.useEffect(() => {
    if (!waiting) return;
    let alive = true;
    readConnections().then((c) => { if (alive) setLinks(c); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [waiting]);

  const mark = (state: ChatReminder["state"], extra?: Partial<ChatReminder>) =>
    update((d) => ({ chat: d.chat.map((m) => (m.id === messageId && m.reminder ? { ...m, reminder: { ...m.reminder, ...extra, state } } : m)) }));

  if (!waiting) {
    return (
      <div className="mt-2 rounded-[10px] bg-surface px-3 py-2.5 text-[13px] whitespace-normal">
        <div className="flex items-center gap-1.5 font-semibold">{reminder.state === "예약" ? <><CheckCircle2 className="size-4 text-success" />예약했어요</> : reminder.note ?? "예약하지 않았어요"}</div>
        {reminder.state === "예약" && (
          <>
            <p className="mt-1">{whenText(reminder.at)} · {reminder.title}</p>
            <p className="mt-0.5 text-[12px] text-muted">알릴 곳: {["사이트", ...CHANNELS.filter((c) => reminder.channels.includes(c.id)).map((c) => c.label)].join(", ")}</p>
            {!reminder.channels.length && <p className="mt-0.5 text-[12px] text-warning">사이트를 열어 두었을 때만 알릴 수 있어요. 휴대폰으로 받으려면 캘린더에 추가해 주세요.</p>}
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] font-medium text-primary">
              {!reminder.channels.includes("calendar") && <a href={calendarLink(reminder.title, reminder.at)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline"><CalendarPlus className="size-3.5" />구글 캘린더에 추가</a>}
              <Link href="/settings#integrations" className="hover:underline">예약한 알림 관리</Link>
            </div>
          </>
        )}
      </div>
    );
  }

  // 말로 고른 곳이 있으면 그곳만, 없으면 연결된 곳을 모두 켜 둔다. 연결된 곳이 없으면 사이트 알림만
  const usable = CHANNELS.filter((c) => openTo(links, c.id)).map((c) => c.id);
  const wanted = picked ?? (reminder.channels.length ? reminder.channels : usable);
  const channels = usable.filter((id) => wanted.includes(id));
  const closed = !!links && usable.length < CHANNELS.length;

  const book = async () => {
    const time = fromInput(at);
    const name = title.trim().slice(0, 100);
    if (!name) { toast.error("무엇을 알려 드릴지 적어 주세요."); return; }
    if (!time || isPast(time)) { toast.error("앞으로 올 시각을 골라 주세요."); return; }
    setBusy(true);
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission().catch(() => undefined);
      const owner = data?.userId;
      const made = channels.length ? await createReminder(name, time, channels) : null;
      if (useData.getState().currentUserId !== owner) return; // 기다리는 동안 데모 사용자를 바꿨다. 서버 예약은 관리 목록에 보인다
      const id = uid("rem");
      update((d) => ({ reminders: [...(d.reminders ?? []), { id, title: name, at: time, channels, serverId: made?.id }].slice(-50) }));
      mark("예약", { title: name, at: time, channels, reminderId: id });
      if (reminder.replaces) { // 새 예약이 된 뒤에 예전 것을 지운다. 그래야 중간에 실패해도 알림이 사라지지 않는다
        const old = data?.reminders?.find((r) => r.id === reminder.replaces);
        try {
          const note = await cancelOnServer(old?.serverId);
          if (old) update((d) => closeReminder(d, old.id, "새 내용으로 바꿨어요"));
          if (note) toast(note);
        } catch { toast.error("새로 예약했지만 예전 알림은 지우지 못했어요.", { description: "환경설정 › 연동에서 취소해 주세요." }); }
      }
    } catch (e) {
      toast.error("예약하지 못했어요.", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2 rounded-[10px] bg-surface p-3 text-[13px] whitespace-normal">
      <div className="flex items-center gap-1.5 font-semibold"><AlarmClock className="size-4 text-primary" />{reminder.replaces ? "알림 바꾸기" : "알림 예약"}</div>
      <label className="mt-2 block text-[12px] text-muted">할 일<input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} className={field} /></label>
      <div className="mt-2 text-[12px] text-muted">알릴 시각<WhenPicker value={at} today={today} onChange={setAt} disabled={busy} /></div>
      <fieldset className="mt-2.5">
        <legend className="text-[12px] text-muted">알릴 곳</legend>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1.5">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked readOnly disabled />사이트</label>
          {CHANNELS.map((c) => {
            const can = usable.includes(c.id);
            return (
              <label key={c.id} className={can ? "inline-flex items-center gap-1.5" : "inline-flex items-center gap-1.5 text-muted opacity-60"}>
                <input type="checkbox" disabled={!can || busy} checked={channels.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...channels, c.id] : channels.filter((x) => x !== c.id))} />{c.label}
              </label>
            );
          })}
        </div>
        <p className="mt-1.5 text-[12px] text-muted">
          {failed ? "연결을 확인하지 못해서 사이트 알림만 예약할 수 있어요." : !links ? "연결된 곳을 확인하는 중…" : closed ? "흐린 곳은 아직 연결되지 않았어요. " : ""}
          {closed && <Link href="/settings#integrations" className="font-medium text-primary hover:underline">연결하기</Link>}
        </p>
      </fieldset>
      <div className="mt-3 flex gap-2">
        <Button size="sm" onClick={book} loading={busy} disabled={busy || (!links && !failed)}>{reminder.replaces ? "바꾸기" : "예약하기"}</Button>
        <Button size="sm" variant="secondary" onClick={() => mark("취소")} disabled={busy}>취소</Button>
      </div>
    </div>
  );
}
