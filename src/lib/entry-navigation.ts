const WORKSPACE_PATH = /^\/(?:dashboard|demo|jobs(?:\/[a-z0-9-]+)?|(?:career|companies|applications|studio|interview|my)(?:\/[a-z0-9-]+)*|inbox|settings)$/;

export function workspaceDestination(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || /[\\\u0000-\u001f]/.test(value)) return null;
  try {
    const parsed = new URL(value, "https://stable-signal.invalid");
    if (parsed.origin !== "https://stable-signal.invalid" || !WORKSPACE_PATH.test(parsed.pathname)) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function entryLink(path: string, destination: string | null) {
  return destination ? `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(destination)}` : path;
}

/**
 * 로그인한 뒤 이름과 상황을 묻는 안내부터 보여 줄지. 자료가 브라우저마다 따로라서, 쓰던 계정도 새 브라우저(휴대폰 슬랙 안의 창 등)에서는 처음처럼 보인다.
 * 슬랙 알림의 단추로 왔거나, 이미 쓰던 계정(returning)으로 보던 화면이 있으면 묻지 않고 그 화면으로 간다.
 */
export function asksFirst({ named, returning, destination }: { named: boolean; returning: boolean; destination: string | null }) {
  if (named) return false;
  return !destination || !(returning || /^\/jobs\/mail\?/.test(destination));
}

export const AUTH_DESTINATION_KEY = "ss-auth-destination";
export const PENDING_ANALYZE_KEY = "ss-pending-analyze";
