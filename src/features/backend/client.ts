/**
 * 실제 파이썬 백엔드를 부르는 브라우저 쪽 도우미 (backend/API.md 기준).
 * 모든 요청은 같은 사이트의 /api/backend/* (Route Handler)를 거쳐 BACKEND_URL로 간다.
 * 목업 엔진(src/features/agent/engine.ts)은 그대로 두고, 이 파일은 /demo의 '실제 백엔드' 카드만 쓴다.
 */
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { toast } from "sonner";
import { entryLink, workspaceDestination } from "@/lib/entry-navigation";
import { supabase } from "@/lib/supabase";

const SESSION_KEY = "ss-backend-session";
/** 로그인 계정 {userId, email}. 있으면 SESSION_KEY는 로그인할 때 받은 열쇠다(24시간 뒤 끝난다. src/features/backend/account.ts). */
export const ACCOUNT_KEY = "ss-backend-account";
/** 홈이 바로 뜨게 남겨 둔 지난번 메일 소식 (mails.ts) */
export const LAST_MAILS_KEY = "ss-last-mails";
/** 같은 탭에서 로그인·로그아웃했을 때 화면에 알리는 이벤트(storage 이벤트는 다른 탭에만 온다). */
export const ACCOUNT_EVENT = "ss-account";
export const announceAccount = () => window.dispatchEvent(new Event(ACCOUNT_EVENT));

/** 로그인 계정 세션으로 바꾼다. 게스트 세션은 버린다(게스트 기록은 그 세션에 남는다). */
export function setSessionId(sessionId: string | null) {
  if (sessionId) window.localStorage.setItem(SESSION_KEY, sessionId);
  else window.localStorage.removeItem(SESSION_KEY);
}

/** 이 브라우저에서 계정을 내려놓는다. 그 계정의 메일에서 온 것도 남기지 않는다 */
export function dropAccount() {
  window.localStorage.removeItem(ACCOUNT_KEY);
  window.localStorage.removeItem(LAST_MAILS_KEY);
  setSessionId(null); // 다음 요청에서 새 게스트 세션을 만든다
  announceAccount();
}

/**
 * 로그인한 사람이 /demo에서 예제 사용자(U1~U4)를 써 볼 때만 쓰는 게스트 세션.
 * 계정 세션은 자기 id만 볼 수 있어서(403), 계정 세션은 그대로 두고 체험용 세션을 따로 둔다.
 */
const DEMO_SESSION_KEY = "ss-backend-demo-session";
/** 어느 세션으로 부를지. "demo"는 로그인했을 때만 체험용 세션이 되고, 게스트는 원래 쓰던 세션 그대로다. */
export type SessionKind = "main" | "demo";
const sessionKey = (kind: SessionKind) =>
  kind === "demo" && window.localStorage.getItem(ACCOUNT_KEY) ? DEMO_SESSION_KEY : SESSION_KEY;
const DEMO_KEY = "ss-demo-key";
/** 환경설정에서 고른 생각의 깊이(features/backend/models.ts). AI를 부르는 요청에만 붙인다 */
export const EFFORT_KEY = "ss-effort";
function modelHeaders(path: string): Record<string, string> {
  if (!/^(rag|ai|reminders)\//.test(path)) return {};
  const effort = window.localStorage.getItem(EFFORT_KEY);
  return effort ? { "x-effort": effort } : {};
}

export type BackendAction = "ACTION" | "SILENT" | "HOLD";

export interface BackendEvidence { ref: string; title: string; text: string; score: number }

export interface BackendRun {
  id: string;
  user_id: string;
  job_id: string;
  version: number;
  event_id: string;
  application_status: string;
  status: "처리 중" | "완료" | "승인 대기" | "발송됨" | "거절" | "무효" | "실패" | string;
  created_at: string;
  result: {
    /** 사건 종류. 공고 사건은 NEW_POSTING (backend/app/service.py가 결과에 남김) */
    event_type?: string;
    decision?: { action: BackendAction; rule: number; reason: string; reason_code: string };
    evidence?: Record<string, BackendEvidence[]>;
    missing?: string[];
    gaps?: string[];
    draft?: { kind: string; made_by: string; recipient: string; subject: string; body: string; files?: Record<string, string> };
    matching?: BackendMatching;
    outcome_reason?: string;
    /** 앞 버전과 달라진 요건·마감 (backend/app/steps/draft_check.py posting_changes) */
    changes?: { kind: string; before: string | null; after: string | null }[];
    /** 이 결과물에 반영한 사용자의 부탁(시그의 기억) */
    wishes?: string[];
    /** 반영하지 않은 부탁. 경력에 없는 내용을 넣어 달라고 한 경우 등 */
    wishes_skipped?: string[];
    error?: string;
    /** 팀 시연 키로 보낸 사건의 소식을 알렸을 때만: "보냄" 또는 "보내지 못함(이유)" */
    slack?: string;
    /** 지원서 수정안을 승인해 '지원서가 완성됐어요'를 알렸을 때 */
    slack_approved?: string;
  };
}

/** 시그의 기억: 거절하며 남긴 부탁, 그만 알려 달라고 한 공고 */
export interface BackendMemory { id: string; kind: "부탁" | "그만 보기" | string; text: string; job_id: string | null; created_at: string }
/** 거절할 때 남기는 이유. 비어 있으면 그냥 거절이다 */
export interface Rejection { feedback?: string; mute?: boolean }

/** 시그에게 맡긴 실제 공고 (backend/app/real_postings.py) */
export interface RealPosting {
  job_id: string; version: number; event_id: string; source: "real"; company: string; title: string; url: string; received_at: string; status?: string;
  /** 회사 채용 목록에서 내려갔는지 */
  closed?: boolean;
  /** 마지막으로 다시 읽은 때. 로그인하면 서버가 매일 아침 스스로 읽는다 (backend/app/recheck.py) */
  checked_at?: string | null;
}

export interface BackendState {
  applications: { user_id: string; job_id: string; status: string }[];
  events: { event_id: string; event_type?: string; to?: string; job_id: string; version: number; source: string; received_at: string }[];
  /** 옛 서버에는 없을 수 있다 */
  real_postings?: RealPosting[];
  runs: BackendRun[];
  outbox: { run_id: string; recipient: string; subject: string; created_at: string }[];
  /** 옛 서버에는 없을 수 있다 */
  memories?: BackendMemory[];
  runs_used: number;
  run_limit: number;
  has_model: boolean;
  langsmith_url?: string | null;
}

/** 적합도와 앞에 둘 프로젝트 (backend/app/steps/match.py, 모델 없이 계산) */
export interface BackendMatching {
  fit: { score: number; required: [number, number]; preferred: [number, number] };
  requirements: { requirement: string; kind: string; refs: string[] }[];
  top_projects: { project: string; title: string; requirements: string[]; refs: string[]; points?: number; score: number }[];
}

export class BackendError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/**
 * 팀 시연 키(슬랙 시연 채널 알림용, 노션 9. 알림 정책). 발표용 브라우저에서 /demo#demo-key=키 로 한 번 열면 저장된다.
 * 주소창의 키는 바로 지운다(화면 공유에 보이지 않게). /demo#demo-key= 로 열면 지운다.
 * 키가 없으면(일반 방문자) 사건과 승인은 그대로 되고 슬랙 알림만 가지 않는다.
 */
export function demoKey(): string | null {
  if (typeof window === "undefined") return null;
  const found = window.location.hash.match(/(?:^#|&)demo-key=([^&]*)/);
  if (found) {
    const key = decodeURIComponent(found[1]).trim();
    if (key) window.localStorage.setItem(DEMO_KEY, key);
    else window.localStorage.removeItem(DEMO_KEY);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  return window.localStorage.getItem(DEMO_KEY);
}

/** 저장된 시연 키가 있는지. 주소창은 건드리지 않아서 화면을 그리는 중에도 쓸 수 있다 */
export const hasDemoKey = () => typeof window !== "undefined" && !!window.localStorage.getItem(DEMO_KEY);

if (typeof window !== "undefined") demoKey(); // 이 파일을 쓰는 화면(/demo)이 열리자마자 주소창의 키를 치운다

/** 지금 세션을 붙인 헤더(진행 기록 스트림처럼 api()를 못 쓰는 곳용). 세션이 없으면 빈 값. */
export function authHeader(kind: SessionKind = "main"): Record<string, string> {
  const session = typeof window === "undefined" ? null : window.localStorage.getItem(sessionKey(kind));
  return session ? { authorization: `Bearer ${session}` } : {};
}

export interface AccountLogin { session_id: string; user_id: string; email?: string; trace_consent?: boolean | null }

/** Supabase 토큰을 보내 계정을 여는 새 열쇠를 받는다. */
export async function openLogin(accessToken: string): Promise<AccountLogin> {
  const res = await fetch("/api/backend/sessions/account", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ access_token: accessToken }),
  });
  if (!res.ok) throw new BackendError(res.status, await detail(res));
  return res.json() as Promise<AccountLogin>;
}

/**
 * 서버에서도 그 열쇠를 없앤다. 화면을 옮겨도 끝까지 가게 keepalive로 보내고, 서버가 깨는 중이면 두 번 더 보낸다.
 * 끝내 닿지 못해도 열쇠는 하루 안에 저절로 끝난다.
 */
export async function closeLogin(sessionId: string): Promise<void> {
  for (const wait of [0, 3000, 15_000]) {
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    const res = await fetch("/api/backend/sessions/account", {
      method: "DELETE", headers: { authorization: `Bearer ${sessionId}` }, keepalive: true,
    }).catch(() => null);
    if (res && res.status < 500) return;
  }
}

/** 로그인 화면으로 간다. 로그인하면 보던 화면으로 돌아온다. */
function goLogin() {
  const { pathname, search, hash } = window.location;
  window.location.assign(entryLink("/login", workspaceDestination(pathname + search + hash)));
}

const loginOver = () => new BackendError(401, "로그인이 끝났어요. 다시 로그인해 주세요.");
let renewing: Promise<void> | null = null;
let held = false;

/** 계정을 지우는 동안에는 열쇠를 새로 받지 않는다. 다른 화면의 요청이 새로 로그인해 빈 계정을 다시 만들지 않게 한다. */
export async function withoutRenewal<T>(work: () => Promise<T>): Promise<T> {
  held = true;
  try { return await work(); } finally { held = false; }
}

/**
 * 서버의 로그인 열쇠가 끝났을 때(24시간) Supabase 로그인이 살아 있으면 새 열쇠를 받는다. 여러 요청이 한꺼번에 불러도 한 번만 받는다.
 * Supabase 로그인도 끝났으면 로그아웃 상태로 돌린다. 잠깐 연결이 안 되는 것이면 로그인은 그대로 두고 오류만 알린다.
 */
export function renewLogin(): Promise<void> {
  if (held) return Promise.reject(loginOver());
  renewing ??= renew().finally(() => { renewing = null; });
  return renewing;
}

async function renew(): Promise<void> {
  const account = window.localStorage.getItem(ACCOUNT_KEY);
  const { data, error } = (await supabase()?.auth.getSession()) ?? { data: { session: null }, error: null };
  if (error && isAuthRetryableFetchError(error)) throw new BackendError(502, "로그인을 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  const login = data.session && await openLogin(data.session.access_token).catch((e) => {
    if (e instanceof BackendError && e.status === 401) return null; // Supabase가 거절했다
    throw e;
  });
  if (account === null || window.localStorage.getItem(ACCOUNT_KEY) !== account) { // 기다리는 사이에 로그아웃했거나 다른 계정으로 바꿨다
    if (login) void closeLogin(login.session_id);
    throw loginOver();
  }
  if (login && login.user_id === JSON.parse(account).userId) return setSessionId(login.session_id);
  if (login) void closeLogin(login.session_id);
  dropAccount();
  void supabase()?.auth.signOut({ scope: "local" }).catch(() => undefined); // 거절된 Supabase 로그인도 브라우저에 남기지 않는다
  toast.info("로그인이 끝났어요.", {
    description: "내 자료를 보려면 다시 로그인해 주세요.",
    duration: 10_000, // 버튼을 누를 시간을 준다
    action: { label: "로그인", onClick: goLogin },
  });
  throw loginOver();
}

/** 이 요청이 로그인 계정으로 가는지(체험용 세션이 아닌지) */
export const usesLogin = (kind: SessionKind = "main") => sessionKey(kind) === SESSION_KEY && !!window.localStorage.getItem(ACCOUNT_KEY);

async function newSession(key: string): Promise<string> {
  const res = await fetch("/api/backend/sessions", { method: "POST" });
  if (!res.ok) throw new BackendError(res.status, await detail(res));
  const body = await res.json();
  const id: string = body.session_id ?? body.id;
  window.localStorage.setItem(key, id);
  return id;
}

async function detail(res: Response): Promise<string> {
  try {
    const body = await res.json();
    return typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? body);
  } catch {
    return `HTTP ${res.status}`;
  }
}

/**
 * 세션을 붙여 백엔드를 부른다. 401이면 게스트는 세션을 새로 만들고, 로그인 계정은 열쇠를 새로 받아 한 번 다시 부른다.
 * 로그인이 정말 끝났으면 게스트로 바꿔 부르지 않고 알린다(내 자료를 지웠다고 했는데 게스트 자료만 지워지는 일이 없게).
 */
export async function api<T>(
  path: string,
  init?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown; headers?: Record<string, string>; session?: SessionKind },
): Promise<T> {
  const key = sessionKey(init?.session ?? "main");
  const call = async (session: string) => fetch(`/api/backend/${path}`, {
    method: init?.method ?? "GET",
    headers: { authorization: `Bearer ${session}`, "content-type": "application/json", ...modelHeaders(path), ...init?.headers },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const login = usesLogin(init?.session);
  const used = window.localStorage.getItem(key) ?? (login ? "" : await newSession(key));
  let res = await call(used);
  if (res.status === 401 && login) {
    if ((window.localStorage.getItem(key) ?? "") === used) await renewLogin(); // 다른 요청이 벌써 새로 받았으면 그것을 쓴다
    if (!usesLogin(init?.session)) throw loginOver();
    res = await call(window.localStorage.getItem(key) ?? "");
  } else if (res.status === 401) {
    res = await call(await newSession(key));
  }
  if (!res.ok) throw new BackendError(res.status, await detail(res));
  return res.json() as Promise<T>;
}

/** 서버가 잠에서 깨는 중일 때 오는 응답. 503(주소 미설정)은 설정 문제라 다시 부르지 않는다. */
const WAKING = new Set([502, 504]);

/**
 * 백엔드를 깨운다. Render 무료 서버는 15분 쉬면 잠들고, 깨는 데 1분쯤 걸린다.
 * /health가 준비 완료를 알릴 때까지 다시 부르고, 처음 실패하면 onWaking()을 한 번 부른다(화면에 '서버 깨우는 중').
 */
export async function wakeBackend(onWaking?: () => void, timeoutMs = 120_000): Promise<void> {
  const started = Date.now();
  let told = false;
  const deadline = started + timeoutMs;
  while (Date.now() < deadline) {
    let status = 0;
    try {
      const response = await fetch("/api/backend/health", {
        cache: "no-store",
        signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
      });
      status = response.status;
      if (status === 200) {
        const health = await response.json();
        if (health?.ok === true) return;
        status = 502;
      }
    } catch {
      status = 0; // 네트워크 오류도 깨는 중으로 본다
    }
    if (status !== 0 && !WAKING.has(status)) {
      throw new BackendError(status, status === 503 ? "백엔드 주소(BACKEND_URL)가 설정되지 않았어요." : `백엔드 확인 실패 (HTTP ${status})`);
    }
    if (!told) { told = true; onWaking?.(); }
    const remaining = deadline - Date.now();
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(3000, remaining)));
  }
  throw new BackendError(504, "서버가 깨어나지 않았어요. 잠시 뒤 다시 시도해 주세요.");
}

export const readState = (userId: string, session?: SessionKind) =>
  api<BackendState>(`state?user_id=${encodeURIComponent(userId)}`, { session });

/** 사건 보내기. 팀 시연 키가 있는 브라우저면 준비가 끝났을 때 슬랙 시연 채널에도 소식이 간다. */
export const sendEvent = (userId: string, eventId: string, session?: SessionKind) => {
  const key = demoKey();
  return api<BackendRun>("events", {
    method: "POST", body: { user_id: userId, event_id: eventId }, headers: key ? { "x-demo-key": key } : undefined, session,
  });
};

/** 이 브라우저의 시연 키로 슬랙 알림이 갈 수 있는지. 키가 없으면 null(일반 방문자에게는 아무것도 보여 주지 않는다) */
export async function slackStatus(session?: SessionKind): Promise<{ ok: boolean; text: string } | null> {
  const key = demoKey();
  if (!key) return null;
  try {
    const s = await api<{ key: boolean; slack: "ready" | "off" | "address" | null }>("slack/check", { headers: { "x-demo-key": key }, session });
    if (!s.key) return { ok: false, text: "슬랙 알림 안 됨: 이 브라우저의 시연 키가 서버의 DEMO_KEY와 달라요" };
    if (s.slack === "off") return { ok: false, text: "슬랙 알림 안 됨: 서버의 SLACK_ENABLED가 꺼져 있어요" };
    if (s.slack === "address") return { ok: false, text: "슬랙 알림 안 됨: 서버의 SLACK_WEBHOOK_URL이 비었거나 형식이 달라요" };
    return { ok: true, text: "슬랙 알림 켜짐" };
  } catch {
    return { ok: false, text: "슬랙 알림 상태를 확인하지 못했어요" };
  }
}

/** 지원 상태 바꾸기. 사건 5(서류 합격)는 상태를 먼저 바꾼 뒤 사건을 보낸다. */
export const changeStatus = (userId: string, jobId: string, status: string, session?: SessionKind) =>
  api<{ ok: boolean }>("applications", { method: "POST", body: { user_id: userId, job_id: jobId, status }, session });

export const readRun = (runId: string, session?: SessionKind) => api<BackendRun>(`runs/${runId}`, { session });

export const decideRun = (runId: string, approved: boolean, session?: SessionKind, rejection?: Rejection) => {
  const key = demoKey();
  return api<BackendRun>(`runs/${runId}/decision`, {
    method: "POST", body: { approved, ...(approved ? {} : rejection) }, headers: key ? { "x-demo-key": key } : undefined, session,
  });
};

export const addMemory = (userId: string, text: string, session?: SessionKind) =>
  api<BackendMemory[]>("memories", { method: "POST", body: { user_id: userId, text }, session });

export const forgetMemory = (userId: string, id: string, session?: SessionKind) =>
  api<{ ok: boolean }>(`memories/${id}?user_id=${encodeURIComponent(userId)}`, { method: "DELETE", session });

export const resetSession = (session?: SessionKind) => api<{ ok: boolean }>("reset", { method: "POST", session });

/** 사건 하나를 최대 5분 기다린다. 12/21 배포 서버: 공고 하나는 144초, 두 개를 같이 돌리면 174초까지 걸려 3분으로는 빠듯했다. */
export const RUN_WAIT_MS = 300_000;

/** '처리 중'이 끝날 때까지 1초마다 다시 읽는다(모델을 쓰면 1~3분). */
export async function waitRun(
  runId: string, onTick?: (run: BackendRun) => void, timeoutMs = RUN_WAIT_MS, session?: SessionKind,
): Promise<BackendRun> {
  const started = Date.now();
  for (;;) {
    const run = await readRun(runId, session);
    onTick?.(run);
    if (run.status !== "처리 중") return run;
    if (Date.now() - started > timeoutMs) throw new BackendError(408, "처리 시간이 너무 길어요. 잠시 뒤 다시 확인해 주세요.");
    await new Promise((r) => setTimeout(r, 1000));
  }
}
