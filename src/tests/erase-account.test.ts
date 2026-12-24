import { beforeEach, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ getSession: vi.fn(), signOut: vi.fn() }));
const files = vi.hoisted(() => new Set<string>());
vi.mock("@/lib/supabase", () => ({ supabase: () => ({ auth }), loginEnabled: () => true }));
vi.mock("idb-keyval", () => ({ keys: async () => [...files], delMany: async (names: string[]) => names.forEach((name) => files.delete(name)) }));

/** Object.keys가 진짜 저장소처럼 저장한 이름만 돌려주게 값은 객체 자신에, 함수는 클래스에 둔다 */
class FakeStorage {
  [name: string]: unknown;
  getItem(name: string) { return Object.hasOwn(this, name) ? (this[name] as string) : null; }
  setItem(name: string, value: string) { this[name] = value; }
  removeItem(name: string) { delete this[name]; }
}
/** 작업 공간 저장(zustand persist)은 파일을 읽는 순간 localStorage를 잡으므로 그보다 먼저 만들어 둔다 */
const local = vi.hoisted(() => {
  const box = { now: null as unknown as Storage };
  vi.stubGlobal("localStorage", { getItem: (k: string) => box.now?.getItem(k) ?? null, setItem: (k: string, v: string) => box.now?.setItem(k, v), removeItem: (k: string) => box.now?.removeItem(k) });
  return box;
});

import { eraseAccount } from "@/features/backend/erase-account";
import { ACCOUNT_KEY, api } from "@/features/backend/client";
import { useData } from "@/stores/data";

const ME = "11111111-2222-3333-4444-555555555555";
const WORKSPACE = `me-${ME}`;
let session: Storage;
let calls: string[];
let alive: boolean;
let onDelete: () => Response | Promise<Response>;

/** 서버 규칙(backend/app/main.py): 계정을 지우면 열쇠도 사라져 그 뒤의 요청은 401이다. */
async function server(url: string, init?: RequestInit): Promise<Response> {
  const path = url.replace("/api/backend/", "");
  const method = init?.method ?? "GET";
  calls.push(`${method} ${path}`);
  if (path === "health") return Response.json({ ok: true });
  if (path === "sessions") return Response.json({ session_id: "guest" });
  if (path.startsWith("sessions/account")) return Response.json({ session_id: "login_new", user_id: ME });
  if (path.startsWith("alerts/")) return Response.json({ ok: true });
  if (!alive) return Response.json({ detail: "로그인이 끝났습니다." }, { status: 401 });
  if (path === "account" && method === "DELETE") return onDelete();
  return Response.json({ user_id: ME, trace_consent: false });
}
const erased = (left: string[] = []) => () => { alive = false; return Response.json({ ok: true, left }); };

beforeEach(() => {
  local.now = new FakeStorage() as unknown as Storage;
  session = new FakeStorage() as unknown as Storage;
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("window", { localStorage: local.now, sessionStorage: session, location: { hash: "", pathname: "/", search: "" }, dispatchEvent: () => true, history: { replaceState: () => undefined } });
  vi.stubGlobal("fetch", vi.fn(server));
  auth.getSession.mockReset().mockResolvedValue({ data: { session: { access_token: "supabase-token" } }, error: null });
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  calls = [];
  alive = true;
  onDelete = erased();
  useData.setState({ byUser: {}, currentUserId: "dara", isGuest: true, loggedIn: false });
  useData.getState().login("dara", true);
  useData.getState().login(WORKSPACE, false, { name: "나", email: "me@example.com" });
  for (const [key, value] of Object.entries({
    [ACCOUNT_KEY]: JSON.stringify({ userId: ME, email: "me@example.com" }), "ss-backend-session": "login_old",
    "ss-site-ai-v1": "내 글로 만든 결과", "ss-rag-match-v1": "내 경력 문장", "ss-new-thing": "나중에 생긴 값", "ss-ui": "어두운 화면", "ss-effort": "high", "other-site": "그대로",
  })) local.now.setItem(key, value);
  session.setItem("ss-analyze-input", "넣은 공고");
  files.clear();
  [`ss-file-${WORKSPACE}-d1`, `ss-file-${WORKSPACE}-d2`, "ss-file-dara-d1"].forEach((name) => files.add(name));
});

it("서버에서 지운 뒤 이 브라우저의 내 자료만 지우고 게스트로 돌아간다", async () => {
  expect(local.now.getItem("ss-data-v1")).toContain(ME);
  expect(await eraseAccount()).toEqual([]);
  expect(calls).toContain("DELETE account");
  expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  const s = useData.getState();
  expect(Object.keys(s.byUser)).toEqual(["dara"]);
  expect([s.currentUserId, s.loggedIn, s.isGuest]).toEqual(["dara", false, true]);
  expect(Object.keys(local.now).sort()).toEqual(["other-site", "ss-data-v1", "ss-effort", "ss-ui"]);
  expect(local.now.getItem("ss-data-v1")).not.toContain(ME);
  expect(Object.keys(session)).toEqual([]);
  expect([...files]).toEqual(["ss-file-dara-d1"]);
});

it("서버가 지우지 못하면 브라우저의 자료와 로그인도 그대로 둔다", async () => {
  onDelete = () => Response.json({ detail: "DB 오류" }, { status: 500 });
  await expect(eraseAccount()).rejects.toThrow("DB 오류");
  expect(useData.getState().byUser[WORKSPACE]).toBeTruthy();
  expect(local.now.getItem(ACCOUNT_KEY)).toContain(ME);
  expect(local.now.getItem("ss-site-ai-v1")).toBe("내 글로 만든 결과");
  expect(files.size).toBe(3);
  onDelete = erased(["traces"]); // 다시 누르면 된다
  expect(await eraseAccount()).toEqual(["traces"]);
});

it("지웠는데 답만 끊기면 지워진 것으로 보고 브라우저도 정리한다", async () => {
  onDelete = () => { alive = false; throw new TypeError("network"); };
  expect(await eraseAccount()).toEqual(["login", "traces"]);
  expect(useData.getState().byUser[WORKSPACE]).toBeUndefined();
});

it("답도 끊기고 계정도 살아 있으면 지우지 못했다고 알린다", async () => {
  onDelete = () => { throw new TypeError("network"); };
  await expect(eraseAccount()).rejects.toThrow("network");
  expect(useData.getState().byUser[WORKSPACE]).toBeTruthy();
});

it("지우는 사이에 다른 화면이 새로 로그인해 빈 계정을 만들지 않는다", async () => {
  onDelete = async () => {
    alive = false;
    await expect(api("state")).rejects.toThrow("로그인이 끝났어요");
    return Response.json({ ok: true, left: [] });
  };
  await eraseAccount();
  expect(calls).not.toContain("POST sessions/account");
});

it("끝난 열쇠로 시작하면 먼저 새로 받고 지운다", async () => {
  alive = false;
  const real = vi.mocked(fetch).getMockImplementation()!;
  vi.mocked(fetch).mockImplementation(async (url, init) => { const res = await real(url as string, init); if (String(url).endsWith("sessions/account") && init?.method === "POST") alive = true; return res; });
  expect(await eraseAccount()).toEqual([]);
  expect(calls.indexOf("POST sessions/account")).toBeLessThan(calls.indexOf("DELETE account"));
});

it("팀 시연 브라우저면 서버에 맡긴 알림 정보도 지운다", async () => {
  local.now.setItem("ss-demo-key", "k");
  local.now.setItem("ss-alert-saved", "내 지원 일정");
  await eraseAccount();
  await vi.waitFor(() => expect(calls.some((call) => call.startsWith("DELETE alerts/watch/"))).toBe(true));
  expect(local.now.getItem("ss-alert-saved")).toBeNull();
  expect(local.now.getItem("ss-demo-key")).toBe("k");
});
