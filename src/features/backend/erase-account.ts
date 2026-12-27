/**
 * 계정 전체 삭제 (튜터 피드백 12/24).
 * 서버 자료와 로그인 계정을 먼저 지우고(backend/app/erase.py), 지워진 것을 확인한 뒤에 이 브라우저의 내 자료를 지운다.
 */
import { delMany, keys } from "idb-keyval";
import { workspaceIdOf } from "@/lib/my-workspace";
import { useData } from "@/stores/data";
import { currentAccount, readAccount } from "./account";
import { alertsOn } from "./alert-way";
import { dropAlertWatch } from "./alerts";
import { api, BackendError, wakeBackend, withoutRenewal } from "./client";
import { signOut } from "./sign-in";

/** 자동으로 지우지 못한 것: 로그인 계정, LangSmith 실행 기록 */
export type Leftover = "login" | "traces";

/** 브라우저 저장소에서 남기는 것. 사람의 자료가 아닌 화면 설정·팀 시연 설정이다. 여기 없는 ss- 값은 모두 지운다 */
const KEEP = new Set(["ss-data-v1", "ss-ui", "ss-effort", "ss-demo-key", "ss-alert-id", "ss-alert-off", "ss-backend-demo-session", "ss-ai-hello-seen"]);

export async function eraseAccount(): Promise<Leftover[]> {
  const account = currentAccount();
  if (!account) throw new Error("로그인한 계정이 없어요.");
  await wakeBackend();
  await readAccount(); // 열쇠가 끝났으면 여기서 새로 받는다. 지우기 시작하면 새로 받지 않는다
  return withoutRenewal(async () => {
    const left = await eraseOnServer();
    await eraseInBrowser(workspaceIdOf(account.userId));
    return left;
  });
}

async function eraseOnServer(): Promise<Leftover[]> {
  try {
    return (await api<{ left: Leftover[] }>("account", { method: "DELETE" })).left;
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) throw error; // 지우기 전에 거절됐다
    // 지웠는데 답만 못 받았을 수 있다. 방금 살아 있던 열쇠가 서버에 없으면 지워진 것이다
    const gone = await readAccount().then(() => false, (e) => e instanceof BackendError && e.status === 401);
    if (!gone) throw error;
    return ["login", "traces"]; // 이 둘은 지웠는지 알 수 없다
  }
}

async function eraseInBrowser(workspaceId: string) {
  signOut();
  useData.getState().forget(workspaceId);
  for (const store of [window.localStorage, window.sessionStorage]) {
    for (const key of Object.keys(store)) if (key.startsWith("ss-") && !KEEP.has(key)) store.removeItem(key);
  }
  if (alertsOn()) void dropAlertWatch().catch(() => undefined);
  try {
    await delMany((await keys()).filter((key) => String(key).startsWith(`ss-file-${workspaceId}-`))); // 올린 파일 원본
  } catch { /* 브라우저 저장소를 못 쓰면 올린 파일도 없다 */ }
}
