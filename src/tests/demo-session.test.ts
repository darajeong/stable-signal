import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leaveAccount } from "@/features/backend/account";
import { ACCOUNT_KEY, decideRun, readState, sendEvent, setSessionId, waitRun } from "@/features/backend/client";

const ME = "11111111-2222-3333-4444-555555555555";
let saved: Map<string, string>;
let calls: { path: string; session: string | null; method: string }[];
let guests: number;
let dead: Set<string>;
let asleep: boolean;

/** 서버 규칙 그대로(backend/app/main.py Access.user): 계정 세션은 자기 id만, 게스트 세션은 예제 사용자만. */
function server(url: string, init?: RequestInit): Response {
  const path = url.replace("/api/backend/", "");
  if (path === "sessions") return Response.json({ session_id: `guest-${++guests}` });
  const session = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "") ?? null;
  if (path === "health") return Response.json({ ok: true });
  calls.push({ path, session, method: init?.method ?? "GET" });
  if (asleep) { asleep = false; return Response.json({ detail: "백엔드에 연결하지 못했어요." }, { status: 502 }); }
  if (!session || dead.has(session)) return Response.json({ detail: "게스트 세션이 없습니다." }, { status: 401 });
  const asked = new URLSearchParams(path.split("?")[1]).get("user_id") ?? (init?.body ? JSON.parse(String(init.body)).user_id : undefined);
  if (asked && (session === "account") !== (asked === ME)) return Response.json({ detail: "다른 계정의 자료는 볼 수 없습니다." }, { status: 403 });
  return Response.json({ id: "run-1", status: "완료" });
}

beforeEach(() => {
  saved = new Map();
  calls = [];
  guests = 0;
  dead = new Set();
  asleep = false;
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
      removeItem: (key: string) => void saved.delete(key),
    },
    location: { hash: "", pathname: "/demo", search: "" },
    dispatchEvent: () => true,
  });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => server(url, init)));
});
afterEach(() => vi.unstubAllGlobals());

function login() {
  setSessionId("account");
  saved.set(ACCOUNT_KEY, JSON.stringify({ userId: ME, email: "" }));
}

it("로그인한 사람도 데모에서 예제 사용자로 사건을 보내고 승인할 수 있다", async () => {
  login();
  await expect(readState("U1")).rejects.toMatchObject({ status: 403 }); // 고치기 전 데모 화면이 하던 호출
  calls = [];
  await readState("U1", "demo");
  const run = await sendEvent("U1", "JOB-001-v1", "demo");
  await waitRun(run.id, undefined, undefined, "demo");
  await decideRun(run.id, true, "demo");
  expect(new Set(calls.map((call) => call.session))).toEqual(new Set(["guest-1"])); // 세션 하나를 계속 쓴다
  await readState(ME); // 다른 화면은 그대로 내 계정
  expect(calls.at(-1)?.session).toBe("account");
});

it("게스트는 데모와 다른 화면이 같은 세션을 쓴다", async () => {
  await readState("U1", "demo");
  await readState("U1");
  expect(calls.map((call) => call.session)).toEqual(["guest-1", "guest-1"]);
});

it("체험용 세션이 없어져도 로그인은 풀리지 않는다", async () => {
  login();
  await readState("U1", "demo");
  dead.add("guest-1");
  await readState("U1", "demo");
  expect(calls.at(-1)?.session).toBe("guest-2");
  expect(saved.has(ACCOUNT_KEY)).toBe(true);
  await readState(ME);
  expect(calls.at(-1)?.session).toBe("account");
});

it("로그아웃하면 서버의 로그인도 끝내고, 브라우저에도 남기지 않는다", async () => {
  login();
  await leaveAccount();
  expect(calls).toEqual([{ path: "sessions/account", session: "account", method: "DELETE" }]);
  expect([...saved.values()].some((value) => value.includes("account") || value.includes(ME))).toBe(false);
  await readState("U1");
  expect(calls.at(-1)?.session).toBe("guest-1");
});

it("서버가 잠들어 있으면 깨운 뒤 로그아웃을 한 번 더 보낸다", async () => {
  login();
  asleep = true;
  await leaveAccount();
  expect(calls.map((call) => [call.method, call.session])).toEqual([["DELETE", "account"], ["DELETE", "account"]]);
});

it("게스트는 로그아웃할 서버 로그인이 없다", async () => {
  await readState("U1");
  calls = [];
  await leaveAccount();
  expect(calls).toEqual([]);
});
