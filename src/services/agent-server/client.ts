/**
 * Stable Signal AI 서버(backend/, FastAPI + LangGraph + Deep Agents) 클라이언트.
 *
 * - 주소는 NEXT_PUBLIC_AGENT_API_URL 하나만 쓴다. OpenAI 키·DB 주소는 AI 서버에만 있고 화면에는 없다.
 * - 로그인 대신 게스트 세션: 서버가 발급한 guest_id를 X-Guest-Id 헤더로 보낸다.
 */

export const AGENT_API_URL = (process.env.NEXT_PUBLIC_AGENT_API_URL ?? "").replace(/\/$/, "");
export const agentServerEnabled = () => AGENT_API_URL.length > 0;

export type ServerDecision = "ACTION" | "SILENT" | "HOLD";

export interface ServerDraftChange { sentence_id: string; before: string; after: string; reason: string; evidence_ids: string[] }
export interface ServerDraft { summary: string; changes: ServerDraftChange[] }

export interface ServerRun {
  run_id: string;
  job_id?: string;
  version?: number;
  status?: "RUNNING" | "WAITING_APPROVAL" | "COMPLETED" | "REJECTED" | "SILENT" | "HOLD";
  decision: ServerDecision;
  reason_code: string;
  reason?: string;
  approval_id?: string;
  invalidated?: string[];
  evidence_retries?: number;
  coverage?: { covered: string[]; total: number; ratio: number } | null;
  bad_citations?: string[];
  files?: Record<string, string>;
  todos?: { content: string; status: string }[];
  duplicate?: boolean;
  new_run_created?: boolean;
  created_at?: string;
}

export interface ServerApproval {
  approval_id: string;
  run_id: string;
  job_id: string;
  version: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "INVALIDATED" | "EXPIRED";
  created_at: string;
  expires_at: string;
  draft: ServerDraft;
}

export interface DecideResult { ok: boolean; code: string; status: string; outbox_created: boolean; slack_sent?: boolean }

export interface ServerEvent { event_id: string; type: "JOB_CREATED" | "JOB_UPDATED"; job_id: string; version: number; persona_id: string; source?: string }

export class AgentServerError extends Error {
  constructor(public status: number, public code: string) { super(`${status} ${code}`); }
}

const GUEST_KEY = "ss-agent-guest-id";

/** 발표자용 시연 키. 화면 코드·환경변수에 넣지 않고, 발표자가 입력하면 이 탭(sessionStorage)에만 둔다. */
const DEMO_KEY = "ss-agent-demo-key";
export const demoKey = {
  get: () => (typeof window !== "undefined" ? window.sessionStorage.getItem(DEMO_KEY) ?? "" : ""),
  set: (v: string) => { if (v) window.sessionStorage.setItem(DEMO_KEY, v); else window.sessionStorage.removeItem(DEMO_KEY); },
};

async function call<T>(path: string, init: RequestInit & { guestId?: string; withDemoKey?: boolean } = {}): Promise<T> {
  if (!agentServerEnabled()) throw new AgentServerError(0, "AGENT_API_URL_NOT_SET");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (init.guestId) headers["X-Guest-Id"] = init.guestId;
  if (init.withDemoKey && demoKey.get()) headers["X-Demo-Key"] = demoKey.get();
  const res = await fetch(`${AGENT_API_URL}${path}`, { ...init, headers });
  if (!res.ok) {
    let code = res.statusText;
    try { code = (await res.json()).detail ?? code; } catch { /* 본문 없음 */ }
    throw new AgentServerError(res.status, String(code));
  }
  return res.json() as Promise<T>;
}

export const agentServer = {
  health: () => call<{ ok: boolean; mode: "offline" | "live"; retrieval_mode: string; model: string | null }>("/api/health"),

  /** 새 게스트 세션. 시나리오를 독립 실행할 때마다 새로 받는다. */
  newGuest: async () => (await call<{ guest_id: string; personas: { persona_id: string; name: string }[] }>("/api/session", { method: "POST" })).guest_id,

  /** 브라우저에 저장해 두고 계속 쓰는 게스트 ID(자유 실행용). */
  async persistentGuest(): Promise<string> {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(GUEST_KEY) : null;
    if (saved && /^[0-9a-f]{32}$/.test(saved)) return saved;
    const id = await agentServer.newGuest();
    window.localStorage.setItem(GUEST_KEY, id);
    return id;
  },

  sendEvent: (guestId: string, e: ServerEvent) =>
    call<ServerRun>(`/api/personas/${e.persona_id}/events`, { method: "POST", body: JSON.stringify(e), guestId }),
  runs: (guestId: string, persona: string) => call<ServerRun[]>(`/api/personas/${persona}/runs`, { guestId }),
  run: (guestId: string, persona: string, runId: string) => call<ServerRun>(`/api/personas/${persona}/runs/${runId}`, { guestId }),
  approvals: (guestId: string, persona: string) => call<ServerApproval[]>(`/api/personas/${persona}/approvals`, { guestId }),
  outbox: (guestId: string, persona: string) => call<{ outbox_id: string; approval_id: string; subject: string }[]>(`/api/personas/${persona}/outbox`, { guestId }),
  approve: (guestId: string, persona: string, approvalId: string) =>
    call<DecideResult>(`/api/personas/${persona}/approvals/${approvalId}/approve`, { method: "POST", guestId, withDemoKey: true }),
  reject: (guestId: string, persona: string, approvalId: string) =>
    call<DecideResult>(`/api/personas/${persona}/approvals/${approvalId}/reject`, { method: "POST", guestId }),
  reset: (guestId: string) => call<{ ok: boolean }>("/api/demo/reset", { method: "POST", guestId }),
};

let seq = 0;
export const serverEvent = (persona: string, version: number, jobId = "JOB-NOVA-PM"): ServerEvent => ({
  event_id: `${jobId}-v${version}-${Date.now().toString(36)}${(seq++).toString(36)}`,
  type: version === 1 ? "JOB_CREATED" : "JOB_UPDATED",
  job_id: jobId,
  version,
  persona_id: persona,
  source: "demo",
});
