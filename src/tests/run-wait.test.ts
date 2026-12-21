import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RUN_WAIT_MS, waitRun } from "@/features/backend/client";

// 배포 서버에서 공고 두 개를 동시에 돌리면 174초까지 걸렸다(12/21). 화면이 먼저 포기하면 안 된다.
let started = 0;
let takes = 0;

beforeEach(() => {
  vi.useFakeTimers();
  started = Date.now();
  vi.stubGlobal("window", { sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, location: { hash: "", pathname: "/demo", search: "" }, dispatchEvent: () => true });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const body = url.includes("sessions") ? { session_id: "guest-1" } : { id: "run-1", status: Date.now() - started < takes ? "처리 중" : "승인 대기" };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("240초 걸리는 실행도 끝까지 기다린다", async () => {
  takes = 240_000;
  const run = waitRun("run-1");
  await vi.advanceTimersByTimeAsync(takes + 2_000);
  await expect(run).resolves.toMatchObject({ status: "승인 대기" });
});

it("끝나지 않는 실행은 제한 시간 뒤에 알린다", async () => {
  takes = Infinity;
  const failed = expect(waitRun("run-1")).rejects.toMatchObject({ status: 408 });
  await vi.advanceTimersByTimeAsync(RUN_WAIT_MS + 2_000);
  await failed;
});
