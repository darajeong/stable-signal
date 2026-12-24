/**
 * 로그인 계정 (다라 12/18 '진짜 로그인').
 * Supabase로 로그인 → access token을 백엔드 POST /sessions/account에 보냄 → 이번 로그인에만 쓰는 열쇠를 받아 저장.
 * 로그아웃하면 서버에서도 그 열쇠를 지운다(backend/app/logins.py). 로그아웃하지 않아도 14일이 지나면 끝난다.
 * 이후 모든 백엔드 요청은 그 열쇠로 가고, 사용자 id는 계정 id다(게스트는 예제 사용자 U1~U4).
 */
import { supabase } from "@/lib/supabase";
import { ACCOUNT_KEY, BackendError, announceAccount, api, authHeader, setSessionId, wakeBackend } from "./client";

export interface Account { userId: string; email: string }
export interface Career { doc_id: string; title: string; body: string }

export function currentAccount(): Account | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACCOUNT_KEY);
    return raw ? (JSON.parse(raw) as Account) : null;
  } catch {
    return null;
  }
}

/** Supabase 토큰으로 계정 세션을 받는다. trace_consent가 null이면 아직 LangSmith 기록 동의를 묻지 않은 계정이다. */
export async function enterAccount(accessToken: string): Promise<{ account: Account; traceConsent: boolean | null }> {
  const res = await fetch("/api/backend/sessions/account", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ access_token: accessToken }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new BackendError(res.status, typeof body.detail === "string" ? body.detail : `HTTP ${res.status}`);
  const account = { userId: body.user_id as string, email: (body.email as string) ?? "" };
  setSessionId(body.session_id);
  window.localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
  announceAccount();
  return { account, traceConsent: body.trace_consent ?? null };
}

/** 로그아웃. 이 브라우저에서 먼저 지우고, 서버와 Supabase의 로그인도 끝낸다. */
export async function leaveAccount() {
  const headers = currentAccount() ? authHeader() : null;
  window.localStorage.removeItem(ACCOUNT_KEY);
  setSessionId(null); // 다음 요청에서 새 게스트 세션을 만든다
  announceAccount();
  await Promise.all([headers && endLogin(headers), supabase()?.auth.signOut().catch(() => undefined)]);
}

/** 서버의 로그인 열쇠를 지운다. 창을 닫아도 요청은 끝까지 가고, 서버가 잠들어 있으면 깨운 뒤 한 번 더 보낸다. */
async function endLogin(headers: Record<string, string>) {
  const send = () => fetch("/api/backend/sessions/account", { method: "DELETE", headers, keepalive: true }).then((r) => r.ok, () => false);
  if (!(await send())) await wakeBackend().then(send).catch(() => undefined);
}

export const setTraceConsent = (trace: boolean) => api<{ trace_consent: boolean }>("account/consent", { method: "POST", body: { trace } });
export const readAccount = () => api<{ user_id: string; trace_consent: boolean }>("account");
/** 예전(12/18~12/23)에 넣은 경력 문서. 이제 새로 받지 않고, 환경설정에서 지울 수만 있다 */
export const listCareers = () => api<Career[]>("careers");
export const deleteCareer = (docId: string) => api<{ ok: boolean }>(`careers/${encodeURIComponent(docId)}`, { method: "DELETE" });
