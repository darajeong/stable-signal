/**
 * 실행 진행 기록(SSE) 받기 (다라 12/18 타임라인 탭, 강의 S4-2). 백엔드: GET /runs/{id}/stream (backend/API.md 6절).
 *
 * 브라우저 EventSource는 Authorization 헤더를 못 붙여서, fetch로 열고 본문을 직접 읽는다.
 * - 한 연결은 서버가 최대 50초 뒤 닫는다. 'end'를 못 받고 끊기면 마지막 seq 다음부터(?after=) 다시 연다.
 * - 'end'는 승인 대기나 끝에 닿았다는 뜻이라 거기서 멈춘다. 승인한 뒤에는 같은 seq부터 다시 부르면 이어진다.
 * - 새로고침하면 after=0부터 다시 받는다. 기록은 서버 DB에 있어서 같은 seq·같은 줄이 그대로 다시 나온다.
 */
import { authHeader, renewLogin, usesLogin, type SessionKind } from "./client";

export interface RunLogEvent {
  seq: number;
  type: string;
  at?: string;
  data: Record<string, unknown>;
}

/** SSE 글을 이벤트로 자른다. 끝이 잘린 마지막 덩어리는 rest로 돌려줘서 다음 글과 이어 붙인다. */
export function parseSse(text: string): { events: { id?: string; event: string; data: string }[]; rest: string } {
  const blocks = text.replace(/\r\n/g, "\n").split("\n\n");
  const rest = blocks.pop() ?? "";
  const events = [];
  for (const block of blocks) {
    let id: string | undefined;
    let event = "message";
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith(":")) continue;
      const at = line.indexOf(":");
      const field = at < 0 ? line : line.slice(0, at);
      const value = at < 0 ? "" : line.slice(at + 1).replace(/^ /, "");
      if (field === "id") id = value;
      else if (field === "event") event = value;
      else if (field === "data") data.push(value);
    }
    if (data.length) events.push({ id, event, data: data.join("\n") });
  }
  return { events, rest };
}

/** 'end'를 받을 때까지 진행 기록을 받는다. 돌려주는 값은 마지막 seq와 끝 상태. */
export async function followRun(
  runId: string,
  onEvent: (event: RunLogEvent) => void,
  { after = 0, signal, maxRetries = 20, session }: { after?: number; signal?: AbortSignal; maxRetries?: number; session?: SessionKind } = {},
): Promise<{ seq: number; status: string | null }> {
  let seq = after;
  let renewed = false;
  for (let tries = 0; tries <= maxRetries; tries++) {
    const res = await fetch(`/api/backend/runs/${encodeURIComponent(runId)}/stream?after=${seq}`, {
      headers: authHeader(session), cache: "no-store", signal,
    });
    if (res.status === 401 && !renewed && usesLogin(session)) { // 로그인 열쇠가 끝났다. 새로 받아 이어서 연다
      renewed = true;
      await renewLogin();
      continue;
    }
    if (!res.ok || !res.body) throw new Error(res.status === 404 ? "이 세션의 실행이 아니에요." : `진행 기록을 열지 못했어요(HTTP ${res.status}).`);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const parsed = parseSse(buffer + value);
      buffer = parsed.rest;
      for (const e of parsed.events) {
        const data = JSON.parse(e.data) as Record<string, unknown>;
        if (e.event === "end") {
          await reader.cancel().catch(() => {});
          return { seq, status: typeof data.status === "string" ? data.status : null };
        }
        const n = Number(e.id ?? data.seq);
        if (Number.isFinite(n) && n <= seq) continue; // 다시 연결할 때 겹친 줄은 건너뛴다
        if (Number.isFinite(n)) seq = n;
        onEvent({ seq, type: e.event, at: typeof data.at === "string" ? data.at : undefined, data });
      }
    }
    await new Promise((r) => setTimeout(r, 1000)); // 50초 한도로 닫혔다. 이어서 다시 연다
  }
  throw new Error("진행 기록 연결이 계속 끊겨요. 잠시 뒤 다시 열어 주세요.");
}
