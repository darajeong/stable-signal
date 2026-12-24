"use client";
/**
 * 지금 로그인한 상태인지와 로그아웃. 첫 화면·입력창·사용자 메뉴가 같이 쓴다.
 * 진짜 로그인이 켜져 있으면 서버 계정(ACCOUNT_KEY)만 믿는다. 화면에 저장된 loggedIn 표시는
 * 계정이 만료되거나 예전 모의 로그인이 남아도 그대로라서, 그것만 보면 로그아웃한 사람에게 '열기'가 보인다.
 */
import * as React from "react";
import { useData } from "@/stores/data";
import { loginEnabled, supabase } from "@/lib/supabase";
import { accountName, demoUserId, LOCAL_WORKSPACE, workspaceIdOf } from "@/lib/my-workspace";
import { AUTH_DESTINATION_KEY, PENDING_ANALYZE_KEY } from "@/lib/entry-navigation";
import { currentAccount, leaveAccount } from "./account";
import { useAccountId } from "./use-backend";

/** 로그인이 켜져 있으면 계정이 있어야 로그인이고, 꺼진 데모 환경에서는 모의 로그인 표시를 따른다. 게스트는 로그인이 아니다 */
export const isSignedIn = (enabled: boolean, hasAccount: boolean, s: { loggedIn: boolean; isGuest: boolean }) => (enabled ? hasAccount : s.loggedIn && !s.isGuest);

const noop = () => () => {};
/** 서버 그림과 첫 화면을 맞추려고, 브라우저에서 그린 뒤에만 본다 */
export function useSignedIn(): boolean {
  const mounted = React.useSyncExternalStore(noop, () => true, () => false);
  const accountId = useAccountId();
  const loggedIn = useData((s) => s.loggedIn);
  const isGuest = useData((s) => s.isGuest);
  return mounted && isSignedIn(loginEnabled(), accountId !== null, { loggedIn, isGuest });
}

/**
 * 작업 공간을 열 때: 로그인한 사람은 내 작업 공간으로, 나머지(처음 온 사람, 계정이 사라졌는데 로그인 표시만 남은 사람)는 게스트 데모로 맞춘다.
 * 예전에는 로그인해도 데모 사용자(정다라) 화면을 썼다. 그때 로그인해 둔 브라우저도 여기서 내 작업 공간으로 옮겨 온다.
 * 로그인이 끝나서(14일이 지났거나 다른 창에서 로그아웃) 게스트로 바뀌었으면 true.
 */
export function settleWorkspace(): boolean {
  const s = useData.getState();
  const account = currentAccount();
  if (isSignedIn(loginEnabled(), account !== null, s)) {
    const id = account ? workspaceIdOf(account.userId) : LOCAL_WORKSPACE;
    if (s.currentUserId === id && s.loggedIn && !s.isGuest) return false;
    s.login(id, false, s.byUser[id]?.account ?? (account ? { name: accountName(undefined, account.email), email: account.email } : undefined));
    if (account) void fillName(id, account.email);
    return false;
  }
  const ended = s.loggedIn && !s.isGuest;
  const demo = demoUserId(s.currentUserId);
  if (!s.loggedIn || !s.isGuest || s.currentUserId !== demo) s.login(demo, true);
  return ended;
}

/** 이메일 앞부분 대신 소셜 로그인이 준 이름을 넣는다. 이름을 못 받으면 그대로 둔다 */
async function fillName(id: string, email: string) {
  const session = await supabase()?.auth.getSession().then((r) => r.data.session, () => null);
  if (session?.user.email !== email || useData.getState().currentUserId !== id) return;
  useData.getState().update(() => ({ account: { name: accountName(session.user.user_metadata, email), email } }));
}

export function signOut() {
  sessionStorage.removeItem(AUTH_DESTINATION_KEY);
  sessionStorage.removeItem(PENDING_ANALYZE_KEY);
  void leaveAccount();
  useData.getState().logout();
}
