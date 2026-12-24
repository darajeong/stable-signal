import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountName, callName, clearOldDefaults, demoUserId, emptyProfile, isMyWorkspace, LOCAL_WORKSPACE, myUser, suggestedName, workspaceIdOf } from "@/lib/my-workspace";
import { useData } from "@/stores/data";
import { buildBaseResumeHtml, htmlToBlocks } from "@/features/resume";

const account = vi.hoisted(() => ({ now: null as { userId: string; email: string } | null, enabled: true }));
vi.mock("@/features/backend/account", () => ({ currentAccount: () => account.now, leaveAccount: async () => { account.now = null; } }));
vi.mock("@/lib/supabase", () => ({ loginEnabled: () => account.enabled, supabase: () => null }));
import { settleWorkspace } from "@/features/backend/sign-in";

const store = useData.getState;
const current = () => store().byUser[store().currentUserId];
const A = { userId: "acct-a", email: "a.kim@example.com" };

beforeEach(() => { account.now = null; account.enabled = true; useData.setState({ currentUserId: "dara", isGuest: true, loggedIn: false, byUser: {} }); });
afterEach(() => { account.now = null; });

describe("로그인한 사람의 빈 작업 공간", () => {
  it("게스트는 데모 사용자의 예시 자료를 그대로 본다", () => {
    settleWorkspace();
    expect(store()).toMatchObject({ currentUserId: "dara", isGuest: true, loggedIn: true });
    expect(current().projects.length).toBeGreaterThan(0);
    expect(current().account).toBeUndefined();
  });

  it("로그인하면 예시 자료가 하나도 없는 내 작업 공간에서 시작한다", () => {
    account.now = A;
    settleWorkspace();
    expect(store()).toMatchObject({ currentUserId: workspaceIdOf(A.userId), isGuest: false, loggedIn: true });
    const d = current();
    for (const key of ["projects", "applications", "documents", "calendar", "resumes", "interviewRecords", "offers", "favoriteJobs", "favoriteCompanies", "monitoredJobs", "approvals", "outbox", "runs", "notifications", "coverLetters", "chat"] as const) {
      expect(d[key], key).toEqual([]);
    }
    expect(d.profile).toMatchObject({ userId: d.userId, currentCompany: "", currentRole: "", headline: "", totalYears: 0, desiredRoles: [], skills: [], interestCompanies: [] });
    expect(d.account).toEqual({ name: "a.kim", email: A.email });
    expect(d.onboarded).toBe(false);
  });

  it("예전에 정다라 화면으로 로그인해 둔 브라우저도 내 작업 공간으로 옮기고, 정다라 자료는 지우지 않는다", () => {
    store().login("dara", false);
    store().update(() => ({ personalityInput: "예전 메모" }));
    account.now = A;
    settleWorkspace();
    expect(store().currentUserId).toBe(workspaceIdOf(A.userId));
    expect(current().personalityInput).toBe("");
    expect(store().byUser.dara.personalityInput).toBe("예전 메모");
  });

  it("로그아웃하면 데모로 돌아가고, 다시 로그인하면 이어서 쓴다. 다른 계정과는 섞이지 않는다", () => {
    account.now = A;
    settleWorkspace();
    store().setProfile({ currentCompany: "가나다상사" });
    account.now = null;
    store().logout();
    expect(store()).toMatchObject({ currentUserId: "dara", loggedIn: false });
    settleWorkspace();
    expect(store()).toMatchObject({ currentUserId: "dara", isGuest: true });
    account.now = { userId: "acct-b", email: "b@example.com" };
    settleWorkspace();
    expect(current().profile.currentCompany).toBe("");
    account.now = A;
    settleWorkspace();
    expect(current().profile.currentCompany).toBe("가나다상사");
  });

  it("계정이 만료되면 내 자료가 아니라 게스트 데모를 보여 준다", () => {
    account.now = A;
    settleWorkspace();
    account.now = null;
    settleWorkspace();
    expect(store()).toMatchObject({ currentUserId: "dara", isGuest: true });
  });

  it("내 자료를 지우면 이름은 남고 빈 상태가 되며, 게스트 초기화는 내 작업 공간을 건드리지 않는다", () => {
    account.now = A;
    settleWorkspace();
    store().setProfile({ currentCompany: "가나다상사" });
    const mine = store().currentUserId;
    store().login("dara", true);
    store().resetAll();
    expect(store().byUser[mine].profile.currentCompany).toBe("가나다상사");
    store().resetUser(mine);
    expect(store().byUser[mine].profile.currentCompany).toBe("");
    expect(store().byUser[mine].account?.name).toBe("a.kim");
  });

  it("로그인이 꺼진 환경의 모의 로그인도 빈 작업 공간을 쓴다", () => {
    account.enabled = false;
    store().login(LOCAL_WORKSPACE, false);
    settleWorkspace();
    expect(store().currentUserId).toBe(LOCAL_WORKSPACE);
    expect(current().projects).toEqual([]);
  });

  it("빈 프로필로 만든 첫 경력기술서에는 지어낸 내용이 없다", () => {
    account.now = A;
    settleWorkspace();
    const d = current();
    const text = htmlToBlocks(buildBaseResumeHtml(d.profile, "김하나", d.projects)).filter((b) => b.tag !== "h2").map((b) => b.text);
    expect(text).toEqual(["김하나 · 경력기술서"]);
  });
});

describe("처음 값은 빈칸", () => {
  const old = { ...emptyProfile("me-a"), status: "이직 준비", segment: "경력", moveTiming: "미정" } as const;
  it("새 프로필은 현재 상태·신입/경력·이직 시기를 골라 두지 않고, 이름은 아직 묻지 않은 상태다", () => {
    expect(emptyProfile("me-a")).toMatchObject({ status: "", segment: "", moveTiming: "" });
    expect(emptyProfile("me-a").name).toBeUndefined();
  });
  it("예전 처음 값이 든 프로필은 손대지 않은 것만 빈칸으로 돌린다", () => {
    expect(clearOldDefaults(old)).toEqual(emptyProfile("me-a"));
    for (const kept of [{ ...old, currentCompany: "가나다상사" }, { ...old, segment: "신입" as const }, { ...old, name: "정다라" }, { ...old, userId: "dara" }]) expect(clearOldDefaults(kept)).toBe(kept);
  });
  it("직접 적은 이름은 다시 로그인해도 소셜 로그인 이름보다 먼저 쓴다", () => {
    account.now = A;
    settleWorkspace();
    store().setProfile({ name: "정다라" });
    store().login(workspaceIdOf(A.userId), false, { name: "githubid", email: A.email });
    const d = current();
    expect(myUser(d.userId, d.account, d.profile.name).name).toBe("정다라");
    expect(myUser(d.userId, d.account, " ").name).toBe("githubid");
  });
  it("내 자료를 지워도 직접 적은 이름은 남아, 처음 온 사람으로 보지 않는다", () => {
    account.now = A;
    settleWorkspace();
    store().setProfile({ name: "정다라", currentCompany: "가나다상사" });
    store().resetUser(store().currentUserId);
    expect(current().profile).toMatchObject({ name: "정다라", currentCompany: "" });
  });
  it("아이디처럼 보이는 이름은 이름 칸에 미리 넣지 않는다", () => {
    expect(["githubid", "a.kim", "내 계정", "김하나", "Hana Kim"].map((name) => suggestedName({ name, email: "" }))).toEqual(["", "", "", "김하나", "Hana Kim"]);
    expect(suggestedName(undefined)).toBe("");
  });
});

describe("이름과 작업 공간 id", () => {
  it("소셜 로그인 이름을 먼저 쓰고, 없으면 이메일 앞부분을 쓴다", () => {
    expect(accountName({ full_name: "김하나", user_name: "hana" }, "x@example.com")).toBe("김하나");
    expect(accountName({ name: "  " }, "hana@example.com")).toBe("hana");
    expect(accountName(undefined, "")).toBe("내 계정");
  });
  it("세 글자 한글 이름만 성을 빼고 부른다", () => {
    expect(["정다라", "김산", "hana", "남궁하나"].map(callName)).toEqual(["다라", "김산", "hana", "남궁하나"]);
  });
  it("게스트로 돌아갈 때 내 작업 공간이면 기본 데모 사용자를 연다", () => {
    expect([demoUserId("jihoon"), demoUserId(workspaceIdOf("x")), demoUserId("")]).toEqual(["jihoon", "dara", "dara"]);
    expect(isMyWorkspace("dara")).toBe(false);
  });
});
