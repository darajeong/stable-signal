/**
 * 로그인한 사람의 작업 공간 (다라 12/24).
 * 게스트는 데모 네 명의 예시 자료를 보고, 로그인하면 예시 자료가 하나도 없는 내 작업 공간에서 시작한다.
 * 작업 공간 id는 계정마다 달라서, 한 브라우저에서 두 계정을 써도 자료가 섞이지 않는다. 자료는 이 브라우저에만 저장된다.
 * 내 경험과 프로필은 처음에 알린 뒤 계정에도 저절로 저장해서 다른 기기와 맞춘다. 환경설정에서 끌 수 있다(features/backend/career-sync.ts).
 */
import type { CareerProfile, User } from "@/types";

export interface MyAccount { name: string; email: string }

const PREFIX = "me-";
/** 진짜 로그인이 꺼진 환경(모의 로그인)에서 쓰는 내 작업 공간 */
export const LOCAL_WORKSPACE = `${PREFIX}local`;
export const DEFAULT_DEMO_USER = "dara";

export const workspaceIdOf = (accountId: string) => `${PREFIX}${accountId}`;
export const isMyWorkspace = (userId: string) => userId.startsWith(PREFIX);
/** 게스트가 보고 있던 데모 사용자(시그 데모나 로그인 화면에서 고른 사람). 내 작업 공간을 보고 있었으면 기본 데모 사용자다. 게스트로 새로 들어갈 때는 늘 DEFAULT_DEMO_USER로 연다 */
export const demoUserId = (currentUserId: string) => (!currentUserId || isMyWorkspace(currentUserId) ? DEFAULT_DEMO_USER : currentUserId);

/** 소셜 로그인이 준 이름. 없으면 이메일 앞부분 */
export function accountName(meta: Record<string, unknown> | undefined, email: string): string {
  const found = ["full_name", "name", "nickname", "user_name", "preferred_username"].map((k) => meta?.[k]).find((v) => typeof v === "string" && v.trim());
  return ((found as string | undefined) ?? email.split("@")[0]).trim() || "내 계정";
}

/** 부르는 이름: 세 글자 한글 이름은 성을 빼고, 나머지(별명·영문)는 그대로 부른다 */
export const callName = (name: string) => (/^[가-힣]{3}$/.test(name) ? name.slice(1) : name);

/** 깃허브 아이디나 이메일 앞부분처럼 띄어쓰기 없는 영문·숫자 */
export const looksLikeId = (name: string) => /^[\w.+-]+$/.test(name.trim());
/** 처음 로그인했을 때 이름 칸에 미리 넣을 값. 아이디처럼 보이면 비워 두고 직접 적게 한다 */
export const suggestedName = (account?: MyAccount) => (!account || looksLikeId(account.name) || account.name === "내 계정" ? "" : account.name);

/** backendId는 시그 데모에서 처음 보여 줄 예시 사용자다. 내 자료를 부를 때는 로그인 계정 id를 쓴다 */
export const myUser = (userId: string, account?: MyAccount, name?: string): User & { backendId: string } => ({
  id: userId, backendId: "U1", name: name?.trim() || (account?.name ?? "내 계정"), email: account?.email ?? "", avatarColor: "#4F46E5",
  persona: "내 작업 공간", demoNote: "", expectedDecision: "SILENT",
});

export const emptyProfile = (userId: string): CareerProfile => ({
  userId, status: "", segment: "", totalYears: 0, currentCompany: "", currentRole: "",
  desiredRoles: [], industries: [], desiredSalary: 0, currentSalary: 0, locations: [], companySize: [], workStyle: [],
  moveTiming: "", moveReason: "", mustHaves: [], interestCompanies: [], skills: [], certificates: [],
  languages: [], awards: [], culture: [], values: [], headline: "",
});

/** 12/24 전에 만든 작업 공간에는 고르지 않은 '이직 준비·경력·미정'이 들어 있다. 프로필에 손대지 않은 사람만 빈칸으로 돌린다 */
export function clearOldDefaults(p: CareerProfile): CareerProfile {
  if (!isMyWorkspace(p.userId) || p.name !== undefined || p.status !== "이직 준비" || p.segment !== "경력" || p.moveTiming !== "미정") return p;
  const blank = emptyProfile(p.userId);
  const cleared: CareerProfile = { ...p, status: "", segment: "", moveTiming: "" };
  return Object.entries(cleared).every(([k, v]) => JSON.stringify(v) === JSON.stringify(blank[k as keyof CareerProfile])) ? cleared : p;
}
