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

export const AUTH_DESTINATION_KEY = "ss-auth-destination";
export const PENDING_ANALYZE_KEY = "ss-pending-analyze";
