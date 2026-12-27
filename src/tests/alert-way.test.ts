import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: () => null, loginEnabled: () => true }));
/** 작업 공간 저장(zustand persist)은 파일을 읽는 순간 localStorage를 잡으므로 그보다 먼저 만들어 둔다 */
const box = vi.hoisted(() => {
  const saved = new Map<string, string>();
  const storage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { localStorage: storage, location: { hash: "", pathname: "/", search: "" }, dispatchEvent: () => true, addEventListener: () => undefined, removeEventListener: () => undefined });
  return { saved, storage };
});

import { alertsOn, alertWay, noteMySlack, switchTeam } from "@/features/backend/alert-way";
import { setAlerts, tellPassed } from "@/features/backend/alerts";
import { ACCOUNT_KEY } from "@/features/backend/client";
import { readConnections } from "@/features/backend/reminders";
import { useData } from "@/stores/data";

const ME = "11111111-2222-3333-4444-555555555555";
let calls: { path: string; method: string; key: string | null; body?: Record<string, unknown> }[];
let mine: { on: boolean; alerts?: boolean };
const signIn = (userId = ME) => box.saved.set(ACCOUNT_KEY, JSON.stringify({ userId, email: "" }));

beforeEach(() => {
  box.saved.clear();
  calls = [];
  mine = { on: true, alerts: false };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace("/api/backend/", ""), method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ path, method, key: new Headers(init?.headers).get("x-demo-key"), body });
    if (path === "health") return Response.json({ ok: true });
    if (path === "sessions") return Response.json({ session_id: "s" });
    if (path === "connections") return Response.json({ google: {}, slack: true, my_slack: mine });
    if (path === "alerts/watch") { if (body.agree) mine.alerts = true; return Response.json({ ok: !!mine.alerts }); }
    if (path === "alerts/now") return Response.json({ slack: "보냄" });
    return Response.json({ ok: true });
  }));
  useData.getState().resetUser("dara");
});
const sent = (path: string) => calls.filter((c) => c.path.startsWith(path));

it("내 슬랙을 연결한 계정은 시연 키가 있어도 팀 채널로 받지 않는다", async () => {
  box.saved.set("ss-demo-key", "team");
  expect(alertWay()).toEqual({ to: "team", on: true });
  signIn();
  await readConnections();
  expect(alertWay()).toEqual({ to: "mine", on: false }); // 켜기 전에는 어디로도 가지 않는다
  signIn("other-account");
  expect(alertWay().to).toBe("team"); // 다른 계정의 슬랙으로 치지 않는다
  box.saved.delete(ACCOUNT_KEY);
  expect(alertWay().to).toBe("team");
});

it("켜기 전에는 아무것도 맡기지 않고, 켤 때 동의를 함께 보낸다", async () => {
  signIn();
  await readConnections();
  await tellPassed({ id: "a1", companyId: useData.getState().byUser.dara.applications[0].companyId }, "정다라");
  expect(sent("alerts")).toEqual([]);
  await setAlerts(true, "정다라");
  expect(sent("alerts/watch")[0]).toMatchObject({ method: "POST", key: null, body: { agree: true, watch: { name: "" } } });
  expect(alertWay()).toEqual({ to: "mine", on: true });
  await setAlerts(false, "정다라");
  expect(calls.at(-1)).toMatchObject({ method: "DELETE" });
  expect(alertsOn()).toBe(false);
});

it("서버가 저장하지 않았다고 하면 켜진 것으로 보이지 않는다", async () => {
  signIn();
  noteMySlack({ on: true, alerts: false });
  vi.mocked(fetch).mockImplementation(async (url) => Response.json(String(url).endsWith("health") ? { ok: true } : { ok: false }));
  await expect(setAlerts(true, "정다라")).rejects.toThrow();
  expect(alertsOn()).toBe(false);
});

it("옛 서버나 연결을 끊은 계정은 내 슬랙이 없는 것으로 본다", () => {
  signIn();
  noteMySlack({ on: true });
  expect(alertWay()).toEqual({ to: "none", on: false });
  noteMySlack({ on: true, alerts: true });
  expect(alertsOn()).toBe(true);
  noteMySlack({ on: false, alerts: false });
  expect(alertsOn()).toBe(false);
});

it("내 슬랙 연결을 끊은 뒤에 팀 채널로 저절로 넘어가지 않는다", () => {
  signIn();
  box.saved.set("ss-demo-key", "team");
  noteMySlack({ on: true, alerts: true });
  noteMySlack({ on: false, alerts: false });
  switchTeam(false); // connections.tsx의 '끊기'
  expect(alertWay()).toEqual({ to: "team", on: false });
});
