import { afterEach, expect, it, vi } from "vitest";
import { followRun, parseSse } from "@/features/backend/stream";
import { describe as describeRow } from "@/components/agents/run-timeline";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const sse = (...blocks: string[]) => blocks.join("");
const row = (seq: number, type: string, data: object) => `id: ${seq}\nevent: ${type}\ndata: ${JSON.stringify({ ...data, seq })}\n\n`;
const body = (text: string, cut = 7) => new ReadableStream({
  start(c) { // 아무 데서나 잘려 와도 이어 붙여 읽는지 보려고 작은 조각으로 보낸다
    const bytes = new TextEncoder().encode(text);
    for (let i = 0; i < bytes.length; i += cut) c.enqueue(bytes.slice(i, i + cut));
    c.close();
  },
});

it("SSE 글을 자르고, 잘린 끝은 다음 글로 넘긴다", () => {
  const { events, rest } = parseSse("retry: 2000\n\nid: 1\nevent: started\ndata: {\"a\":1}\n\nid: 2\nevent: st");
  expect(events).toEqual([{ id: "1", event: "started", data: "{\"a\":1}" }]);
  expect(rest).toBe("id: 2\nevent: st");
});

it("50초 한도로 끊기면 마지막 seq 다음부터 다시 열고, end에서 멈춘다", async () => {
  vi.useFakeTimers();
  const store = new Map([["ss-backend-session", "s-1"]]);
  vi.stubGlobal("window", { localStorage: { getItem: (k: string) => store.get(k) ?? null } });
  const fetchStream = vi.fn()
    .mockResolvedValueOnce(new Response(body(sse("retry: 2000\n\n", row(1, "started", { event_id: "JOB-001-v2" }), row(2, "step", { label: "비교" })))))
    .mockResolvedValueOnce(new Response(body(sse(row(2, "step", { label: "비교" }), row(3, "approval_waiting", { status: "승인 대기" }), "event: end\ndata: {\"status\":\"승인 대기\",\"seq\":3}\n\n"))));
  vi.stubGlobal("fetch", fetchStream);
  const seen: number[] = [];
  const done = followRun("run-1", (e) => seen.push(e.seq));
  await vi.advanceTimersByTimeAsync(1500);
  expect(await done).toEqual({ seq: 3, status: "승인 대기" });
  expect(seen).toEqual([1, 2, 3]); // 겹친 2번은 한 번만
  expect(fetchStream.mock.calls.map((c) => c[0])).toEqual(["/api/backend/runs/run-1/stream?after=0", "/api/backend/runs/run-1/stream?after=2"]);
  expect(fetchStream.mock.calls[0][1].headers).toEqual({ authorization: "Bearer s-1" });
});

it("기록 한 줄을 읽기 쉬운 문장으로 바꾼다", () => {
  expect(describeRow({ seq: 6, type: "evidence", data: { requirements: 4, found: 3, count: 9, refs: ["U1/resume#4"], missing: 1 } }))
    .toEqual({ title: "근거 9개 찾음", detail: "요구사항 3/4개에 근거 · 근거 없는 요구사항 1개", chips: ["U1/resume#4"] });
  expect(describeRow({ seq: 7, type: "decision", data: { action: "SILENT", reason_code: "SIGNAL_DUPLICATE" } }).detail).toContain("이미 같은 내용");
});
