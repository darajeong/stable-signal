"use client";
/**
 * 홈 캘린더와 구글 캘린더 잇기 (backend/app/google_link.py).
 * 구글 일정은 제목과 시각만 받아 화면에만 보여 준다. 저장하지 않고, 오늘 할 일이나 시그(AI)에도 넘기지 않는다.
 */
import * as React from "react";
import type { CalendarEvent } from "@/types";
import { shiftDemoDate } from "@/lib/schedule";
import { useData, useUserData } from "@/stores/data";
import { api, wakeBackend } from "./client";
import { call, readConnections, startGoogle } from "./reminders";
import { useAccountId } from "./use-backend";

export interface GoogleEvent { id: string; title: string; link: string; day: string; until: string; at: string | null; minutes: number | null }
/** 캘린더에 함께 놓는 구글 일정. 여러 날이면 날마다 하나씩이다 */
export type GoogleItem = Omit<CalendarEvent, "kind"> & { kind: "구글"; link: string };

/** 우리 화면에서 넣은 일정은 이미 보이므로 뺀다 */
export function googleItems(rows: GoogleEvent[], mine: CalendarEvent[], userId: string, start: string, end: string): GoogleItem[] {
  const linked = new Set(mine.map((x) => x.googleId).filter(Boolean));
  return rows.filter((x) => !linked.has(x.id)).flatMap((x) => {
    const out: GoogleItem[] = [];
    for (let day = x.day < start ? start : x.day; day <= x.until && day <= end; day = shiftDemoDate(day, 1)) {
      out.push({ id: `google:${x.id}:${day}`, userId, title: x.title, date: day, time: x.at ?? undefined, durationMinutes: x.minutes ?? undefined, kind: "구글", link: x.link });
    }
    return out;
  });
}

/** 구글에서 옮기거나 이름을 바꾼 일정을 우리 일정에도 옮긴다. 바뀐 것이 없으면 받은 목록을 그대로 돌려준다 */
export function pullChanges(mine: CalendarEvent[], rows: GoogleEvent[]): CalendarEvent[] {
  const found = new Map(rows.map((x) => [x.id, x]));
  let changed = false;
  const next = mine.map((x) => {
    const g = x.googleId ? found.get(x.googleId) : undefined;
    if (!g || (g.title === x.title && g.day === x.date && (g.at ?? "") === (x.time ?? "") && (!g.at || !x.durationMinutes || g.minutes === x.durationMinutes))) return x;
    changed = true;
    return { ...x, title: g.title, date: g.day, time: g.at ?? undefined, durationMinutes: g.at ? g.minutes ?? undefined : undefined };
  });
  return changed ? next : mine;
}

const body = (x: CalendarEvent) => ({ title: x.title.slice(0, 200), day: x.date, at: x.time || null, minutes: x.time ? x.durationMinutes ?? null : null, memo: (x.memo ?? "").slice(0, 2000) });

/** 구글에 넣거나 고친다. 두 번 들어가지 않게, 먼저 깨우고 한 번만 부른다 */
export async function saveToGoogle(x: CalendarEvent): Promise<string> {
  await wakeBackend();
  return (await api<{ id: string }>(x.googleId ? `calendar/${x.googleId}` : "calendar", { method: x.googleId ? "PUT" : "POST", body: body(x) })).id;
}
export async function removeFromGoogle(googleId: string) {
  await wakeBackend();
  await api(`calendar/${googleId}`, { method: "DELETE" });
}

/** start부터 end까지의 구글 일정. can: 연결할 수 있음, on: 연결됨 */
export function useGoogleCalendar(start: string, end: string) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const accountId = useAccountId();
  const [link, setLink] = React.useState<{ can: boolean; on: boolean } | null>(null);
  const [got, setGot] = React.useState<{ start: string; end: string; rows: GoogleEvent[] } | null>(null);
  const [failed, setFailed] = React.useState(false);
  const turn = React.useRef(0);

  React.useEffect(() => {
    let alive = true;
    readConnections().then(({ google }) => { if (alive) setLink({ can: google.ready, on: google.calendar }); }, () => { if (alive) setLink(null); });
    return () => { alive = false; };
  }, [accountId]);

  const on = !!link?.on;
  const load = React.useCallback(async () => {
    const mine = ++turn.current; // 늦게 온 옛 답은 버린다
    try {
      const rows = await call<GoogleEvent[]>(`calendar?start=${start}&end=${end}`);
      if (mine !== turn.current) return;
      setGot({ start, end, rows });
      setFailed(false);
      update((x) => { const calendar = pullChanges(x.calendar, rows); return calendar === x.calendar ? {} : { calendar }; });
    } catch { if (mine === turn.current) setFailed(true); }
  }, [start, end, update]);
  React.useEffect(() => {
    if (!on) return;
    void Promise.resolve().then(load);
    const again = () => void load(); // 구글에서 고치고 돌아오면 다시 본다
    window.addEventListener("focus", again);
    return () => { window.removeEventListener("focus", again); };
  }, [on, load]);

  const hidden = !!d.hideGoogleEvents;
  const items = React.useMemo(() => (on && got && !hidden ? googleItems(got.rows, d.calendar, d.userId, got.start, got.end) : []), [on, got, hidden, d.calendar, d.userId]);
  return {
    can: !!link?.can && !on, on, hidden, failed: on && failed, items, load,
    toggle: () => update(() => ({ hideGoogleEvents: !hidden })),
    connect: () => startGoogle(window.location.pathname + window.location.search),
  };
}
