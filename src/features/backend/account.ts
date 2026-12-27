/**
 * 로그인 계정 (다라 12/18 '진짜 로그인').
 * Supabase로 로그인 → access token을 백엔드 POST /sessions/account에 보냄 → 그 계정을 여는 열쇠를 받아 저장.
 * 이후 모든 백엔드 요청은 그 열쇠로 가고, 사용자 id는 계정 id다(게스트는 예제 사용자 U1~U4).
 * 열쇠는 24시간 뒤 끝나고(client.ts renewLogin이 새로 받는다), 로그아웃하면 서버에서도 바로 없어진다.
 */
import { supabase } from "@/lib/supabase";
import { ACCOUNT_KEY, announceAccount, api, authHeader, closeLogin, dropAccount, openLogin, setSessionId } from "./client";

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

/** 지금 로그인 열쇠. 게스트면 null이다(게스트 세션은 끝내지 않는다). */
const loginKey = () => (currentAccount() ? authHeader().authorization?.replace("Bearer ", "") ?? null : null);

/** 로그인한 계정이 이 시각보다 먼저 가입했는지. 가입한 때를 모르면 먼저 가입한 것으로 본다(알릴 것을 빠뜨리지 않게) */
export async function joinedBefore(moment: string): Promise<boolean> {
  const { data } = (await supabase()?.auth.getSession().catch(() => null)) ?? { data: null };
  const joined = Date.parse(data?.session?.user.created_at ?? "");
  return Number.isNaN(joined) || joined < Date.parse(moment);
}

/** Supabase 토큰으로 계정을 여는 열쇠를 받는다. trace_consent가 null이면 아직 LangSmith 기록 동의를 묻지 않은 계정이다. */
export async function enterAccount(accessToken: string): Promise<{ account: Account; traceConsent: boolean | null }> {
  const body = await openLogin(accessToken);
  const account = { userId: body.user_id, email: body.email ?? "" };
  const before = loginKey();
  if (before) void closeLogin(before); // 로그아웃하지 않고 다시 로그인했다
  setSessionId(body.session_id);
  window.localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
  announceAccount();
  return { account, traceConsent: body.trace_consent ?? null };
}

/** 이 기기에서 로그아웃. 브라우저에서 먼저 지우고, 우리 서버와 Supabase의 로그인을 끝낸다. 다른 기기의 로그인은 그대로 둔다. */
export async function leaveAccount() {
  const login = loginKey();
  dropAccount();
  // scope: "local"은 인터넷이 끊겨 있어도 브라우저의 Supabase 로그인을 먼저 지운다(기본값은 실패하면 남겨 둔다)
  await Promise.all([login && closeLogin(login), supabase()?.auth.signOut({ scope: "local" }).catch(() => undefined)]);
}

export const setTraceConsent = (trace: boolean) => api<{ trace_consent: boolean }>("account/consent", { method: "POST", body: { trace } });
export const readAccount = () => api<{ user_id: string; trace_consent: boolean }>("account");
/** 예전(12/18~12/23)에 넣은 경력 문서. 이제 새로 받지 않고, 환경설정에서 지울 수만 있다 */
export const listCareers = () => api<Career[]>("careers");
export const deleteCareer = (docId: string) => api<{ ok: boolean }>(`careers/${encodeURIComponent(docId)}`, { method: "DELETE" });
