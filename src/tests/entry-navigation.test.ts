import { describe, expect, it } from "vitest";
import { entryLink, workspaceDestination } from "@/lib/entry-navigation";

describe("작업 공간 복귀 경로", () => {
  it.each(["/jobs/lg-tvod?instant=1&tab=match#sec-fit-status", "/jobs/samsung-gbs?instant=1", "/demo#user-comparison"])("%s를 가입과 온보딩을 거쳐 보존한다", (destination) => {
    const login = new URL(entryLink("/login?mode=signup", destination), "https://test.invalid");
    expect(login.searchParams.get("mode")).toBe("signup");
    const next = workspaceDestination(login.searchParams.get("next"));
    const onboarding = new URL(entryLink("/onboarding", next), "https://test.invalid");
    expect(workspaceDestination(onboarding.searchParams.get("next"))).toBe(destination);
  });

  it.each(["https://elsewhere.invalid/jobs", "//elsewhere.invalid", "/\\elsewhere.invalid", "/%2f%2felsewhere.invalid", "/login", "/auth/callback", "/jobs/../privacy"])("%s는 작업 공간 복귀 주소로 쓰지 않는다", (destination) => {
    expect(workspaceDestination(destination)).toBeNull();
  });
});
