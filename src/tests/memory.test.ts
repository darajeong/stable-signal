import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ALL_REASONS } from "@/features/agent/engine";
import { addMemory, decideRun, forgetMemory } from "@/features/backend/client";

let calls: { url: string; method?: string; body: unknown }[];

beforeEach(() => {
  calls = [];
  const saved = new Map([["ss-backend-session", "guest"]]);
  vi.stubGlobal("window", {
    localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) },
    location: { hash: "", pathname: "/demo", search: "" },
  });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return Response.json({ id: "run-1", status: "거절" });
  }));
});
afterEach(() => vi.unstubAllGlobals());

it("거절하며 남긴 이유만 서버로 보내고, 승인할 때는 보내지 않는다", async () => {
  const reason = { feedback: "더 짧게 써 주세요", mute: true };
  await decideRun("run-1", false, "demo", reason);
  await decideRun("run-1", true, "demo", reason);
  await decideRun("run-1", false, "demo");
  expect(calls.map((c) => c.body)).toEqual([{ approved: false, ...reason }, { approved: true }, { approved: false }]);
});

it("기억을 더하고 지운다", async () => {
  await addMemory("U1", "영어 경험을 넣어 주세요", "demo");
  await forgetMemory("U1", "3f2504e0-4f89-41d3-9a0c-0305e82c3301", "demo");
  expect(calls.map((c) => [c.method, c.url])).toEqual([
    ["POST", "/api/backend/memories"], ["DELETE", "/api/backend/memories/3f2504e0-4f89-41d3-9a0c-0305e82c3301?user_id=U1"],
  ]);
});

it("그만 알려 달라고 한 공고는 조용히 넘어간 이유를 보여 준다", () => {
  expect(ALL_REASONS.USER_MUTED).toMatchObject({ decision: "SILENT" });
});
