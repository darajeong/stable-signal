import { describe, expect, it } from "vitest";
import { isSignedIn } from "@/features/backend/sign-in";

describe("첫 화면 오른쪽 위: 로그인 또는 열기", () => {
  const signed = { loggedIn: true, isGuest: false };
  it("계정이 사라지면 로그인 표시가 남아 있어도 로그아웃으로 본다", () => {
    expect(isSignedIn(true, false, signed)).toBe(false);
    expect(isSignedIn(true, true, signed)).toBe(true);
  });
  it("로그인이 꺼진 데모 환경에서는 모의 로그인을 따르고, 게스트는 로그인이 아니다", () => {
    expect(isSignedIn(false, false, signed)).toBe(true);
    expect(isSignedIn(false, false, { loggedIn: true, isGuest: true })).toBe(false);
  });
});
