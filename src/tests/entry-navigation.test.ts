import { describe, expect, it } from "vitest";
import { asksFirst, entryLink, workspaceDestination } from "@/lib/entry-navigation";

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

  it("알림의 단추로 왔으면 이름을 묻지 않고 그 공고로 간다", () => {
    const pick = workspaceDestination("/jobs/mail?pick=0b1c");
    expect(asksFirst({ named: false, returning: false, destination: pick })).toBe(false);
    expect(asksFirst({ named: false, returning: true, destination: "/studio/resume/write" })).toBe(false); // 쓰던 계정, 새 브라우저
    expect(asksFirst({ named: false, returning: false, destination: "/jobs" })).toBe(true);
    expect(asksFirst({ named: false, returning: true, destination: null })).toBe(true); // 새 브라우저에는 자료가 없으니 올리기부터 안내한다
    expect(asksFirst({ named: true, returning: false, destination: null })).toBe(false);
  });
});
