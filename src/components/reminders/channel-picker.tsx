"use client";
import Link from "next/link";
import { CHANNELS, type Connections } from "@/features/backend/reminders";
import type { ReminderChannel } from "@/stores/data";

/** 지금 고를 수 있는 곳 (연결된 곳) */
export const usableChannels = (links: Connections | null) => CHANNELS.filter((c) => !!links && (c.id === "slack" ? links.slack : links.google[c.id])).map((c) => c.id);

/** 예약한 알림을 받을 곳 고르기. 사이트는 늘 켜져 있고, 연결하지 않은 곳은 흐리게 둔다 */
export function ChannelPicker({ links, failed, value, onChange, disabled, href = "/settings#channels" }: { links: Connections | null; failed: boolean; value: ReminderChannel[]; onChange: (value: ReminderChannel[]) => void; disabled?: boolean; href?: string }) {
  const usable = usableChannels(links);
  const closed = !!links && usable.length < CHANNELS.length;
  return (
    <fieldset className="mt-2.5">
      <legend className="text-[12px] text-muted">알릴 곳</legend>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1.5">
        <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked readOnly disabled />사이트</label>
        {CHANNELS.map((c) => {
          const can = usable.includes(c.id);
          return (
            <label key={c.id} className={can ? "inline-flex items-center gap-1.5" : "inline-flex items-center gap-1.5 text-muted opacity-60"}>
              <input type="checkbox" disabled={!can || disabled} checked={value.includes(c.id)} onChange={(e) => onChange(e.target.checked ? [...value, c.id] : value.filter((x) => x !== c.id))} />{c.label}
            </label>
          );
        })}
      </div>
      <p className="mt-1.5 text-[12px] text-muted">
        {failed ? "연결을 확인하지 못해서 사이트 알림만 예약할 수 있어요." : !links ? "연결된 곳을 확인하는 중…" : closed ? "흐린 곳은 아직 연결되지 않았어요. " : ""}
        {closed && <Link href={href} className="font-medium text-primary hover:underline">연결하기</Link>}
      </p>
    </fieldset>
  );
}
