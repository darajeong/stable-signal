"use client";
/**
 * 지금 로그인한 상태인지와 로그아웃. 첫 화면·입력창·사용자 메뉴가 같이 쓴다.
 * 진짜 로그인이 켜져 있으면 서버 계정(ACCOUNT_KEY)만 믿는다. 화면에 저장된 loggedIn 표시는
 * 계정이 만료되거나 예전 모의 로그인이 남아도 그대로라서, 그것만 보면 로그아웃한 사람에게 '열기'가 보인다.
 */
import * as React from "react";
import { useData } from "@/stores/data";
import { loginEnabled } from "@/lib/supabase";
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

/** 작업 공간을 열 때: 처음 온 사람과, 계정이 사라졌는데 로그인 표시만 남은 사람을 게스트로 맞춘다 */
export function settleGuest() {
  const s = useData.getState();
  if (!s.loggedIn || (!s.isGuest && !isSignedIn(loginEnabled(), currentAccount() !== null, s))) s.login(s.currentUserId || "dara", true);
}

export function signOut() {
  sessionStorage.removeItem(AUTH_DESTINATION_KEY);
  sessionStorage.removeItem(PENDING_ANALYZE_KEY);
  void leaveAccount();
  useData.getState().logout();
}
