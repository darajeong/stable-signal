"use client";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ALERT_DAYS, ALERT_KINDS, autoAlerts, siteDeadlineDays, switchDay, switchKind, type AutoAlertChoice } from "@/features/alert-kinds";
import { defaultWatchRules } from "@/features/agent/watch-rules";
import { useAlertWay } from "@/features/backend/alert-way";
import { setAlerts } from "@/features/backend/alerts";
import { useData, useUserData, type Settings } from "@/stores/data";
import { Badge, Card } from "@/components/ui/primitives";
import { Switch } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";
import { BookedReminders, ChannelLines, Line, useConnections } from "./connections";
import { MailReading } from "./mail-reading";
import { KEPT_FOR_ALERTS } from "./my-slack";

/** 환경설정 › 알림: 저절로 오는 알림(직접 예약한 것 포함), 받을 곳, 사이트 안 알림을 한곳에서 */
export function AlertSettings() {
  const { d, user } = useUserData();
  const update = useData((s) => s.update);
  const connections = useConnections();
  const { to, on } = useAlertWay();
  const slack = to !== "none";
  const [busy, setBusy] = React.useState(false);
  const choice = autoAlerts(d.settings);
  const site = d.settings.notifications;
  /** 슬랙으로 받기를 끄면 아래도 모두 꺼진 것으로 보인다. 고른 것은 남아 있어서 다시 켜면 돌아온다 */
  const stopped = slack && !on;
  const slackDeadline = !stopped && !choice.off.includes("deadline");

  /** 마감 며칠 전인지는 사이트 알림도 같은 기준을 쓴다 */
  const save = (next: AutoAlertChoice) => update((x) => ({
    settings: { ...x.settings, autoAlerts: next },
    watchRules: { ...(x.watchRules ?? defaultWatchRules), deadlineDays: siteDeadlineDays(next.days) },
  }));
  // 예전에는 사이트 알림 스위치가 슬랙까지 껐다. 지금 고른 슬랙 알림을 먼저 적어 두어 따로 움직이게 한다
  const saveSite = (patch: Partial<Settings["notifications"]>) => update((x) => ({ settings: { ...x.settings, autoAlerts: autoAlerts(x.settings), notifications: { ...x.settings.notifications, ...patch } } }));
  const switchAll = async (value: boolean) => {
    setBusy(true);
    try {
      await setAlerts(value, user.name);
    } catch {
      toast.error("바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  };
  const days = (
    <div role="group" aria-label="마감 며칠 전에 알릴지" className="mt-2 flex flex-wrap gap-1.5">
      {ALERT_DAYS.map((day) => {
        const picked = choice.days.includes(day.id);
        return <button key={day.id} type="button" aria-pressed={picked} onClick={() => save(switchDay(choice, day.id))} className={cn("h-7 rounded-full border px-3 text-[12px] transition", picked ? "border-primary bg-primary-surface font-medium text-primary" : "border-border text-fg-2 hover:bg-surface-2")}>{day.label}</button>;
      })}
    </div>
  );

  return (
    <>
      <Card className="px-6 py-2">
        <div className="flex items-center justify-between gap-3 py-4">
          <div className="text-[16px] font-semibold">저절로 오는 알림</div>
          {slack && <label className={cn("flex items-center gap-2 text-[13px] text-muted", busy && "pointer-events-none opacity-60")}>슬랙으로 받기<Switch checked={on} onCheckedChange={(v) => void switchAll(v)} label="슬랙으로 받기" /></label>}
        </div>
        {!on && (
          <p className="mb-1 rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-muted">
            {to === "mine" ? `슬랙으로 받기가 꺼져 있어요. 켜면 ${KEPT_FOR_ALERTS}를 서버에 맡기고, 새 공고를 고르거나 재도전 전략을 쓸 때 AI에 보내요. 끄면 바로 지워요. 내가 예약한 알림은 그대로 와요.`
              : to === "team" ? "슬랙으로 받기가 꺼져 있어요. 다시 켜면 골라 둔 그대로 돌아와요. 내가 예약한 알림은 그대로 와요."
                : <>아직 슬랙과 연결되지 않아서 지금은 내가 예약한 알림만 와요. <a href="#slack" className="font-medium text-primary hover:underline">내 슬랙을 연결</a>하면 골라 둔 알림이 내 슬랙으로 와요.</>}
          </p>
        )}
        <BookedReminders {...connections} />
        {ALERT_KINDS.filter((k) => k.id !== "change" || to !== "team").map((k) => (
          <Line key={k.id} title={k.label} desc={k.mine && to !== "team" ? `${k.desc} ${k.mine}` : k.desc} extra={k.id === "deadline" && slackDeadline && days}>
            <Switch checked={!stopped && !choice.off.includes(k.id)} disabled={stopped} onCheckedChange={(v) => save(switchKind(choice, k.id, v))} label={`${k.label} 알림`} />
          </Line>
        ))}
        <p className="py-3 text-[12px] text-muted">어떤 공고를 고를지는 <Link href="/career/profile#prefs" className="font-medium text-primary hover:underline">희망 조건</Link>으로, 보낸 알림은 <Link href="/inbox" className="font-medium text-primary hover:underline">시그 레이더</Link>에서 볼 수 있어요.</p>
      </Card>
      <Card id="channels" className="scroll-mt-32 px-6 py-2">
        <div className="py-4 text-[16px] font-semibold">받을 곳</div>
        <ChannelLines {...connections} />
      </Card>
      <MailReading />
      <Card className="px-6 py-2">
        <div className="py-4 text-[16px] font-semibold">사이트 안 알림</div>
        <Line title="마감 임박" desc={`지원 준비 중인 공고의 마감이 ${siteDeadlineDays(choice.days)}일 안으로 다가오면 사이트에 띄워요.`} extra={site.schedule && !slackDeadline && days}><Switch checked={site.schedule} onCheckedChange={(v) => saveSite({ schedule: v })} label="사이트 마감 알림" /></Line>
        <Line title="검토할 작업" desc="새 승인 요청의 알림만 제어해요. 요청과 처리 기록은 계속 보관돼요."><Switch checked={site.action} onCheckedChange={(v) => saveSite({ action: v })} label="ACTION 알림" /></Line>
        <Line title="확인이 필요한 정보" desc="정보가 부족해서 시그가 멈춘 일을 알려요."><Switch checked={site.hold} onCheckedChange={(v) => saveSite({ hold: v })} label="HOLD 알림" /></Line>
        <Line title="챙길 일이 없는 소식" desc="알림을 보내지 않고 처리 기록에만 남겨요."><Badge tone="outline">항상 끔</Badge></Line>
      </Card>
    </>
  );
}
