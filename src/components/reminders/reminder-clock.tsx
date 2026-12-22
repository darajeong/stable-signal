"use client";
import * as React from "react";
import { toast } from "sonner";
import { useData, useMe } from "@/stores/data";
import { whenText } from "@/features/backend/reminders";
import { uid } from "@/lib/utils";

/** 사이트를 열어 둔 동안, 예약한 시각이 되면 알림 센터와 화면에 띄운다. 닫아 둔 사이에 지난 것은 다시 열 때 보인다 */
export function ReminderClock() {
  const { data } = useMe();
  const waiting = data?.reminders?.some((r) => !r.shown);
  React.useEffect(() => {
    if (!waiting) return;
    const check = () => {
      const s = useData.getState();
      const d = s.byUser[s.currentUserId];
      const now = Date.now();
      const due = (d?.reminders ?? []).filter((r) => !r.shown && Date.parse(r.at) <= now);
      if (!d || !due.length) return;
      const ids = new Set(due.map((r) => r.id));
      s.update((x) => ({
        reminders: (x.reminders ?? []).map((r) => (ids.has(r.id) ? { ...r, shown: true } : r)),
        notifications: [
          ...due.map((r) => ({ id: uid("ntf"), userId: x.userId, at: r.at, title: `${r.title}, 챙길 시간이에요`, body: `부탁하신 ${whenText(r.at)} 알림이에요.`, read: false, kind: "일정" as const })),
          ...x.notifications,
        ],
      }));
      for (const r of due) {
        toast(`${r.title}, 챙길 시간이에요`, { description: `부탁하신 ${whenText(r.at)} 알림이에요.`, duration: 15_000 });
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          try { new Notification("Stable Signal", { body: `${r.title}, 챙길 시간이에요`, tag: r.id }); } catch { /* 휴대폰 브라우저는 지원하지 않는다 */ }
        }
      }
    };
    const first = setTimeout(check, 1500);
    const timer = setInterval(check, 5000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [waiting]);
  return null;
}
