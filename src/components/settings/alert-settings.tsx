"use client";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ALERT_DAYS, ALERT_KINDS, autoAlerts, siteDeadlineDays, switchDay, switchKind, type AutoAlertChoice } from "@/features/alert-kinds";
import { defaultWatchRules } from "@/features/agent/watch-rules";
import { alertsOn, setAlerts } from "@/features/backend/alerts";
import { hasDemoKey } from "@/features/backend/client";
import { bookedRows, comingRows, whenText, type ServerReminder } from "@/features/backend/reminders";
import { useData, useUserData, type Settings } from "@/stores/data";
import { AddReminder } from "@/components/reminders/reminder-form";
import { Badge, Card } from "@/components/ui/primitives";
import { Switch } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { BookedReminders, ChannelLines, Line, useConnections } from "./connections";

function AutoAlertCard({ rows }: { rows: ServerReminder[] }) {
  const { d, user } = useUserData();
  const update = useData((s) => s.update);
  const [slack] = React.useState(hasDemoKey);
  const [on, setOn] = React.useState(alertsOn);
  const [busy, setBusy] = React.useState(false);
  const choice = autoAlerts(d.settings);
  const [now] = React.useState(() => Date.now());
  const coming = comingRows(bookedRows(rows, d.reminders), now);

  /** 마감 알림은 사이트 알림도 같은 기준을 쓴다 */
  const save = (next: AutoAlertChoice) => update((x) => ({
    settings: { ...x.settings, autoAlerts: next, notifications: { ...x.settings.notifications, schedule: !next.off.includes("deadline") } },
    watchRules: { ...(x.watchRules ?? defaultWatchRules), deadlineDays: siteDeadlineDays(next.days) },
  }));
  const switchAll = async (value: boolean) => {
    setBusy(true);
    try {
      await setAlerts(value, user.name);
      setOn(value);
    } catch {
      toast.error("바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="px-6 py-2">
      <div className="flex items-center justify-between gap-3 py-4">
        <div className="text-[16px] font-semibold">저절로 오는 알림</div>
        {slack && <label className={cn("flex items-center gap-2 text-[13px] text-muted", busy && "pointer-events-none opacity-60")}>슬랙으로 받기<Switch checked={on} onCheckedChange={(v) => void switchAll(v)} label="슬랙으로 받기" /></label>}
      </div>
      {!on && <p className="mb-1 rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-muted">{slack ? "슬랙 알림이 꺼져 있어서 지금은 예약한 알림과 사이트에 뜨는 마감 알림만 와요." : "이 브라우저는 슬랙과 연결되지 않아서 지금은 예약한 알림과 사이트에 뜨는 마감 알림만 와요. 나머지는 골라 두면 연결된 뒤부터 와요."}</p>}
      <Line title="내가 예약한 알림" desc="정한 시각에 한 번 와요." extra={coming.length > 0 && (
        <ul className="mt-2 space-y-1 text-[13px]">
          {coming.slice(0, 3).map((r) => <li key={r.id}><span className="font-medium">{r.title}</span> <span className="text-[12px] text-muted">{whenText(r.at)} · {r.where}</span></li>)}
          {coming.length > 3 && <li className="text-[12px] text-muted">외 {coming.length - 3}건</li>}
        </ul>
      )}>
        <Link href="#reminders" className="text-[13px] font-medium text-primary hover:underline">관리</Link>
      </Line>
      {ALERT_KINDS.map((k) => (
        <Line key={k.id} title={k.label} desc={k.desc} extra={k.id === "deadline" && !choice.off.includes("deadline") && (
          <div role="group" aria-label="마감 며칠 전에 알릴지" className="mt-2 flex flex-wrap gap-1.5">
            {ALERT_DAYS.map((day) => {
              const picked = choice.days.includes(day.id);
              return <button key={day.id} type="button" aria-pressed={picked} onClick={() => save(switchDay(choice, day.id))} className={cn("h-7 rounded-full border px-3 text-[12px] transition", picked ? "border-primary bg-primary-surface font-medium text-primary" : "border-border text-fg-2 hover:bg-surface-2")}>{day.label}</button>;
            })}
          </div>
        )}>
          <Switch checked={!choice.off.includes(k.id)} onCheckedChange={(v) => save(switchKind(choice, k.id, v))} label={`${k.label} 알림`} />
        </Line>
      ))}
      <p className="py-3 text-[12px] text-muted">어떤 공고를 고를지는 <Link href="/career/profile#prefs" className="font-medium text-primary hover:underline">희망 조건</Link>으로, 보낸 알림은 <Link href="/inbox" className="font-medium text-primary hover:underline">시그 레이더</Link>에서 볼 수 있어요.</p>
    </Card>
  );
}

function SiteAlertCard() {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const n = d.settings.notifications;
  // 예전에는 이 스위치가 슬랙의 새 공고까지 껐다. 지금 고른 슬랙 알림을 먼저 적어 두어 따로 움직이게 한다
  const set = (patch: Partial<Settings["notifications"]>) => update((x) => ({ settings: { ...x.settings, autoAlerts: autoAlerts(x.settings), notifications: { ...x.settings.notifications, ...patch } } }));
  return (
    <Card className="px-6 py-2">
      <div className="py-4 text-[16px] font-semibold">사이트 안 알림</div>
      <Line title="검토할 작업" desc="새 승인 요청의 알림만 제어해요. 요청과 처리 기록은 계속 보관돼요."><Switch checked={n.action} onCheckedChange={(v) => set({ action: v })} label="ACTION 알림" /></Line>
      <Line title="확인이 필요한 정보" desc="정보가 부족해서 시그가 멈춘 일을 알려요."><Switch checked={n.hold} onCheckedChange={(v) => set({ hold: v })} label="HOLD 알림" /></Line>
      <Line title="챙길 일이 없는 소식" desc="알림을 보내지 않고 처리 기록에만 남겨요."><Badge tone="outline">항상 끔</Badge></Line>
    </Card>
  );
}

/** 환경설정 › 알림: 저절로 오는 알림, 직접 예약한 알림, 받을 곳, 사이트 안 알림을 한곳에서 */
export function AlertSettings() {
  const connections = useConnections();
  return (
    <>
      <AutoAlertCard rows={connections.rows} />
      <Card id="reminders" className="scroll-mt-32 px-6 py-2">
        <div className="py-4 text-[16px] font-semibold">내가 예약한 알림</div>
        <AddReminder links={connections.links} failed={connections.error && !connections.links} onAdded={() => void connections.load()} />
        <BookedReminders {...connections} />
      </Card>
      <Card id="channels" className="scroll-mt-32 px-6 py-2">
        <div className="py-4 text-[16px] font-semibold">받을 곳</div>
        <ChannelLines {...connections} />
      </Card>
      <SiteAlertCard />
    </>
  );
}
