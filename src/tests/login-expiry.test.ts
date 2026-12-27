import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { toast } from "sonner";

const auth = vi.hoisted(() => ({ getSession: vi.fn(), signOut: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: () => ({ auth }), loginEnabled: () => true }));

import { enterAccount, joinedBefore, leaveAccount } from "@/features/backend/account";
import { ACCOUNT_KEY, api, readState, setSessionId } from "@/features/backend/client";
import { followRun } from "@/features/backend/stream";

const ME = "11111111-2222-3333-4444-555555555555";
let saved: Map<string, string>;
let alive: Set<string>;
let made: number;
let calls: { method: string; path: string; session: string | null }[];
let loginStatus: number;
let onLogin: (() => void) | null;
let owner: string;

/** 서버 규칙(backend/app/main.py): 살아 있는 열쇠만 받고, POST는 새 열쇠를 주고, DELETE는 그 열쇠를 없앤다. */
async function server(url: string, init?: RequestInit): Promise<Response> {
  const path = url.replace("/api/backend/", "");
  const method = init?.method ?? "GET";
  const session = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "") ?? null;
  calls.push({ method, path, session });
  if (path === "sessions") { alive.add("guest"); return Response.json({ session_id: "guest" }); }
  if (path === "sessions/account" && method === "DELETE") { alive.delete(session!); return Response.json({ ok: true }); }
  if (path === "sessions/account") {
    await Promise.resolve();
    onLogin?.();
    if (loginStatus !== 200) return Response.json({ detail: "안 됨" }, { status: loginStatus });
    const id = `login_${++made}`;
    alive.add(id);
    return Response.json({ session_id: id, user_id: owner, email: "", trace_consent: true });
  }
  if (!session || !alive.has(session)) return Response.json({ detail: "로그인이 끝났습니다." }, { status: 401 });
  if (path.includes("/stream")) return new Response('event: end\ndata: {"status":"완료"}\n\n');
  return Response.json({ ok: true, session });
}
const sent = (method: string, path: string) => calls.filter((call) => call.method === method && call.path === path);

beforeEach(() => {
  saved = new Map([[ACCOUNT_KEY, JSON.stringify({ userId: ME, email: "" })], ["ss-backend-session", "login_old"]]);
  alive = new Set();
  made = 0;
  calls = [];
  loginStatus = 200;
  onLogin = null;
  owner = ME;
  auth.getSession.mockReset().mockResolvedValue({ data: { session: { access_token: "supabase-token" } }, error: null });
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
      removeItem: (key: string) => void saved.delete(key),
    },
    location: { hash: "", pathname: "/", search: "" },
    dispatchEvent: () => true,
  });
  vi.stubGlobal("fetch", vi.fn(server));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

it("열쇠가 끝나면 조용히 새로 받고, 요청 여러 개가 겹쳐도 한 번만 받는다", async () => {
  const got = await Promise.all([readState(ME), api<{ session: string }>("account"), api<{ session: string }>("careers")]);
  expect(got.slice(1).map((one) => (one as { session: string }).session)).toEqual(["login_1", "login_1"]);
  expect(sent("POST", "sessions/account")).toHaveLength(1);
  expect(saved.has(ACCOUNT_KEY)).toBe(true);
});

it("계정 표시만 남고 열쇠가 없어도 새로 받는다", async () => {
  saved.delete("ss-backend-session");
  await expect(api("account")).resolves.toMatchObject({ session: "login_1" });
  expect(sent("POST", "sessions")).toHaveLength(0);
});

it("진행 기록도 열쇠를 새로 받아 이어서 연다", async () => {
  await expect(followRun("run-1", () => {})).resolves.toMatchObject({ status: "완료" });
  expect(calls.at(-1)?.session).toBe("login_1");
});

it.each([
  ["Supabase 로그인이 없을 때", () => auth.getSession.mockResolvedValue({ data: { session: null }, error: null })],
  ["Supabase가 거절할 때", () => { loginStatus = 401; }],
  ["다른 계정으로 바뀌어 있을 때", () => { owner = "99999999-2222-3333-4444-555555555555"; }],
])("%s는 로그아웃 상태로 돌리고, 게스트로 바꿔 보내지 않는다", async (_, given) => {
  given();
  await expect(api("reset", { method: "POST" })).rejects.toMatchObject({ status: 401, message: "로그인이 끝났어요. 다시 로그인해 주세요." });
  expect(saved.size).toBe(0);
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(sent("POST", "reset").map((call) => call.session)).toEqual(["login_old"]);
  await vi.waitFor(() => expect(alive.size).toBe(0)); // 다른 계정으로 받은 열쇠는 바로 돌려준다
});

it("로그인이 끝났다는 알림의 버튼은 로그인 화면으로 보내고, 로그인하면 보던 화면으로 돌아온다", async () => {
  const shown = vi.spyOn(toast, "info");
  const assign = vi.fn();
  Object.assign(window.location, { pathname: "/career/profile", search: "?tab=basic", assign });
  auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  await expect(api("account")).rejects.toMatchObject({ status: 401 });
  const { action } = shown.mock.calls[0][1] as unknown as { action: { label: string; onClick: () => void } };
  expect(action.label).toBe("로그인");
  action.onClick();
  expect(assign).toHaveBeenCalledWith(`/login?next=${encodeURIComponent("/career/profile?tab=basic")}`);
});

it("잠깐 연결이 안 되는 것이면 로그인을 지우지 않는다", async () => {
  auth.getSession.mockResolvedValueOnce({ data: { session: null }, error: new AuthRetryableFetchError("끊김", 0) });
  await expect(api("account")).rejects.toMatchObject({ status: 502 });
  loginStatus = 502;
  await expect(api("account")).rejects.toMatchObject({ status: 502 });
  expect(saved.has(ACCOUNT_KEY)).toBe(true);
  loginStatus = 200;
  await expect(api("account")).resolves.toMatchObject({ session: "login_1" });
});

it("로그아웃하면 서버의 열쇠도 없애고, 이 기기의 Supabase 로그인만 끝낸다", async () => {
  alive.add("login_old");
  await leaveAccount();
  expect(alive.has("login_old")).toBe(false);
  expect(saved.size).toBe(0);
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  await readState("U1");
  expect(calls.at(-1)?.session).toBe("guest");
});

it("서버가 깨는 중이면 로그아웃을 다시 보낸다", async () => {
  vi.useFakeTimers();
  alive.add("login_old");
  vi.mocked(fetch).mockResolvedValueOnce(new Response("", { status: 502 })).mockRejectedValueOnce(new Error("끊김"));
  const done = leaveAccount();
  expect(saved.size).toBe(0); // 화면은 기다리지 않는다
  await vi.runAllTimersAsync();
  await done;
  expect(alive.has("login_old")).toBe(false);
});

it("새 열쇠를 받는 사이에 로그아웃하면 다시 로그인되지 않는다", async () => {
  onLogin = () => { onLogin = null; void leaveAccount(); };
  await expect(api("account")).rejects.toMatchObject({ status: 401 });
  await vi.waitFor(() => expect(alive.size).toBe(0));
  expect(saved.size).toBe(0);
});

it("로그아웃하지 않고 다시 로그인하면 예전 열쇠를 없앤다. 게스트 세션은 그대로 둔다", async () => {
  alive.add("login_old");
  await enterAccount("supabase-token");
  await vi.waitFor(() => expect(alive).toEqual(new Set(["login_1"])));
  saved.clear();
  alive.add("guest");
  setSessionId("guest");
  await enterAccount("supabase-token");
  expect(sent("DELETE", "sessions/account").map((call) => call.session)).toEqual(["login_old"]);
});

it("보관 기간 안내는 바뀌기 전에 가입한 계정에만 보이고, 가입한 때를 모르면 보여 준다", async () => {
  const changed = "2026-12-28T15:00:00Z";
  const joined = (created_at?: string) => auth.getSession.mockResolvedValue({ data: { session: created_at ? { user: { created_at } } : null }, error: null });
  joined("2026-12-20T01:00:00Z");
  expect(await joinedBefore(changed)).toBe(true);
  joined("2026-12-29T01:00:00Z");
  expect(await joinedBefore(changed)).toBe(false);
  joined();
  expect(await joinedBefore(changed)).toBe(true);
  auth.getSession.mockRejectedValue(new Error("끊김"));
  expect(await joinedBefore(changed)).toBe(true);
});
