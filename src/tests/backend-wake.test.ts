import { afterEach, expect, it, vi } from "vitest";
import { wakeBackend } from "@/features/backend/client";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("Render 대기 페이지와 일시적인 오류 후 준비된 서버만 통과시킨다", async () => {
  vi.useFakeTimers();
  const fetchHealth = vi.fn()
    .mockResolvedValueOnce(new Response("starting", { status: 502 }))
    .mockResolvedValueOnce(new Response("<html>starting</html>"))
    .mockResolvedValueOnce(Response.json({ ok: false }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal("fetch", fetchHealth);
  const onWaking = vi.fn();
  const ready = wakeBackend(onWaking);
  await vi.advanceTimersByTimeAsync(9000);
  await ready;
  expect(onWaking).toHaveBeenCalledTimes(1);
  expect(fetchHealth).toHaveBeenCalledTimes(4);
});

it("배포 주소가 없으면 즉시 안내한다", async () => {
  const fetchHealth = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetchHealth);
  await expect(wakeBackend()).rejects.toMatchObject({ status: 503 });
  expect(fetchHealth).toHaveBeenCalledTimes(1);
});

it("서버가 계속 잠들어 있으면 설정한 시간에 대기를 끝낸다", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 504 })));
  const timedOut = expect(wakeBackend(undefined, 120_000)).rejects.toMatchObject({ status: 504 });
  await vi.advanceTimersByTimeAsync(120_000);
  await timedOut;
});
