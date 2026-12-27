"use client";
/**
 * 저절로 오는 알림이 어디로 가는지 (backend/app/daily.py).
 * 내 슬랙을 연결한 계정이면 내 슬랙, 아니면 팀 시연 키가 있는 브라우저만 팀 채널. 마지막 결정은 서버가 하고, 여기 적힌 것은 서버 답의 사본이다.
 */
import * as React from "react";
import { ACCOUNT_EVENT, ACCOUNT_KEY, hasDemoKey } from "./client";
import type { MySlack } from "./reminders";

/** "계정 id on" 또는 "계정 id off". 내 슬랙을 연결한 계정일 때만 있다 */
const MINE_KEY = "ss-alert-mine";
const OFF_KEY = "ss-alert-off"; // 팀 채널로 받기를 껐다
const EVENT = "ss-alert-way";
export interface AlertWay { to: "mine" | "team" | "none"; on: boolean }
type Mark = `${AlertWay["to"]} ${"on" | "off"}`;

/** 로그인한 계정 id. 게스트면 null */
export function accountId(): string | null {
  try { return (JSON.parse(window.localStorage.getItem(ACCOUNT_KEY) ?? "null") as { userId: string } | null)?.userId ?? null; }
  catch { return null; }
}

function mark(): Mark {
  const account = accountId();
  const [owner, state] = (window.localStorage.getItem(MINE_KEY) ?? "").split(" ");
  if (account && owner === account) return state === "on" ? "mine on" : "mine off";
  if (!hasDemoKey()) return "none off";
  return window.localStorage.getItem(OFF_KEY) ? "team off" : "team on";
}
const wayOf = (found: Mark): AlertWay => { const [to, on] = found.split(" "); return { to: to as AlertWay["to"], on: on === "on" }; };

export const alertWay = () => wayOf(mark());
export const alertsOn = () => alertWay().on;

const subscribe = (onChange: () => void) => {
  const events = ["storage", ACCOUNT_EVENT, EVENT];
  for (const name of events) window.addEventListener(name, onChange);
  return () => { for (const name of events) window.removeEventListener(name, onChange); };
};
export function useAlertWay(): AlertWay {
  const found = React.useSyncExternalStore(subscribe, mark, () => "none off" as const);
  return React.useMemo(() => wayOf(found), [found]);
}

function put(key: string, value: string | null) {
  if (value === null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, value);
  window.dispatchEvent(new Event(EVENT));
}
/** 서버가 알려 준 내 슬랙 상태를 적어 둔다. 옛 서버(alerts 없음)는 내 슬랙으로 보낼 줄 모르므로 없는 것으로 본다 */
export function noteMySlack(slack: Pick<MySlack, "on" | "alerts"> | undefined) {
  const account = accountId();
  put(MINE_KEY, account && slack?.on && slack.alerts !== undefined ? `${account} ${slack.alerts ? "on" : "off"}` : null);
}
export const switchTeam = (on: boolean) => put(OFF_KEY, on ? null : "1");
