"use client";
import * as React from "react";
import { hashString } from "@/lib/utils";
import { siteAi, siteAiError, type SiteAiTask } from "./client";

export type SiteAiState<T> =
  | { status: "idle" }
  | { status: "loading"; waking: boolean }
  | { status: "done"; data: T }
  | { status: "off"; message: string };
export interface SiteAi<T> { state: SiteAiState<T>; data: T | null; loading: boolean; retry: () => void }

/* 같은 글이면 다시 묻지 않는다 (이 브라우저에 최근 40개) */
const CACHE = "ss-site-ai-v1";
type Saved = Record<string, { at: number; data: unknown }>;
const read = (): Saved => { try { return JSON.parse(localStorage.getItem(CACHE) ?? "{}") as Saved; } catch { return {}; } };
function save(key: string, data: unknown) {
  const kept = Object.entries({ ...read(), [key]: { at: Date.now(), data } }).sort((a, b) => b[1].at - a[1].at).slice(0, 40);
  try { localStorage.setItem(CACHE, JSON.stringify(Object.fromEntries(kept))); } catch { /* 저장 공간이 없으면 다음에 다시 묻는다 */ }
}
/** 결과 모양이 바뀐 일은 번호를 올려 예전에 저장한 결과를 쓰지 않는다 */
const SHAPE: Partial<Record<SiteAiTask, number>> = { posting: 3 };
export const siteAiKey = (task: SiteAiTask, json: string) => `${task}${SHAPE[task] ?? ""}-${hashString(json).toString(36)}-${json.length}`;

/** 이 브라우저에 저장해 둔 결과가 있는지 */
export const hasSavedAi = (task: SiteAiTask, body: unknown, day = "") => !!read()[siteAiKey(task, JSON.stringify(body)) + day];

// 같은 요청이 동시에 두 번 나가지 않게 한다
const running = new Map<string, Promise<unknown>>();

/** 나눠 부른 결과들의 상태를 한 줄로 알릴 때: 못 쓴 것, 쓰는 중인 것 순으로 고르고, 다시 시도는 못 쓴 것을 모두 다시 부른다 */
export function together(...parts: SiteAi<unknown>[]): Pick<SiteAi<unknown>, "state" | "retry"> {
  const off = parts.filter((x) => x.state.status === "off");
  return { state: (off[0] ?? parts.find((x) => x.loading) ?? parts[0]).state, retry: () => off.forEach((x) => x.retry()) };
}

/** body가 정해지면 AI를 부른다. null이면 부르지 않는다. 입력 중에 바뀌는 글이면 delay(ms)만큼 멈춘 뒤에 부른다.
 * day를 주면 날짜가 바뀔 때 같은 글이라도 새로 묻는다 */
export function useSiteAi<T>(task: SiteAiTask, body: unknown, delay = 0, day = ""): SiteAi<T> {
  const json = body ? JSON.stringify(body) : null;
  const key = json && siteAiKey(task, json) + day;
  const [found, setFound] = React.useState<{ key: string; state: SiteAiState<T> } | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (!key || !json) return;
    let alive = true;
    const tell = (state: SiteAiState<T>) => { if (alive) setFound({ key, state }); };
    const saved = read()[key]?.data as T | undefined;
    const timer = setTimeout(() => {
      const work = saved ? Promise.resolve(saved) : (running.get(key) as Promise<T | null> | undefined) ?? siteAi<T>(task, JSON.parse(json), () => tell({ status: "loading", waking: true }));
      if (!saved) running.set(key, work);
      work.then((data) => {
        if (data && !saved) save(key, data);
        tell(data ? { status: "done", data } : { status: "off", message: "지금은 AI가 꺼져 있어요." });
      }).catch((error: unknown) => tell({ status: "off", message: siteAiError(error) })).finally(() => running.delete(key));
    }, saved ? 0 : delay);
    return () => { alive = false; clearTimeout(timer); };
  }, [task, key, json, delay, attempt]);

  const retry = React.useCallback(() => { setFound(null); setAttempt((n) => n + 1); }, []);
  const state: SiteAiState<T> = !key ? { status: "idle" } : found?.key === key ? found.state : { status: "loading", waking: false };
  return { state, data: state.status === "done" ? state.data : null, loading: state.status === "loading", retry };
}
