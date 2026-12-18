/**
 * 로그인 계정 (다라 12/18 '진짜 로그인').
 * Supabase로 로그인 → access token을 백엔드 POST /sessions/account에 보냄 → 계정 고정 세션을 받아 저장.
 * 이후 모든 백엔드 요청은 그 세션으로 가고, 사용자 id는 계정 id다(게스트는 예제 사용자 U1~U4).
 */
import { supabase } from "@/lib/supabase";
import { ACCOUNT_KEY, BackendError, announceAccount, api, setSessionId } from "./client";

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

export async function leaveAccount() {
  window.localStorage.removeItem(ACCOUNT_KEY);
  setSessionId(null); // 다음 요청에서 새 게스트 세션을 만든다
  announceAccount();
  await supabase()?.auth.signOut().catch(() => undefined);
}

export const setTraceConsent = (trace: boolean) => api<{ trace_consent: boolean }>("account/consent", { method: "POST", body: { trace } });
export const readAccount = () => api<{ user_id: string; trace_consent: boolean }>("account");
export const listCareers = () => api<Career[]>("careers");
export const saveCareer = (docId: string, title: string, body: string) =>
  api<{ ok: boolean }>(`careers/${encodeURIComponent(docId)}`, { method: "PUT", body: { title, body } });
export const deleteCareer = (docId: string) => api<{ ok: boolean }>(`careers/${encodeURIComponent(docId)}`, { method: "DELETE" });
export const addApplication = (jobId: string) =>
  api<{ ok: boolean; added: boolean }>("applications/add", { method: "POST", body: { job_id: jobId } });
