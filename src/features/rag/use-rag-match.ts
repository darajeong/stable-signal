"use client";
import * as React from "react";
import type { CareerProfile, JobVersion, Project } from "@/types";
import { ragError, ragMatch, type RagMatch } from "./client";
import { matchBody, matchKey, readMatch, saveMatch } from "./match";

export type RagMatchState =
  | { status: "idle" }
  | { status: "loading"; waking: boolean }
  | { status: "done"; result: RagMatch }
  | { status: "error"; message: string };

// 같은 요청이 동시에 두 번 나가지 않게 한다(개발 모드의 두 번 실행, 탭을 빨리 오갈 때)
const running = new Map<string, Promise<RagMatch>>();

/** 요건마다 내 경험에서 근거를 찾는다. 공고 분석이 끝난 뒤(version이 정해진 뒤) 한 번 부른다. */
export function useRagMatch(version: Pick<JobVersion, "required" | "preferred"> | null, projects: Project[], profile: CareerProfile) {
  const body = React.useMemo(() => (version ? matchBody(version, projects, profile) : null), [version, projects, profile]);
  const key = React.useMemo(() => (body?.requirements.length ? matchKey(body) : null), [body]);
  const [found, setFound] = React.useState<{ key: string; state: RagMatchState } | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (!key || !body) return;
    let alive = true;
    const tell = (state: RagMatchState) => { if (alive) setFound({ key, state }); };
    const saved = readMatch(key);
    const work = saved ? Promise.resolve(saved) : running.get(key) ?? ragMatch(body, () => tell({ status: "loading", waking: true }));
    if (!saved) running.set(key, work);
    work.then((result) => { if (result.ai) saveMatch(key, result); tell({ status: "done", result }); })
      .catch((error: unknown) => tell({ status: "error", message: ragError(error) }))
      .finally(() => running.delete(key));
    return () => { alive = false; };
  }, [key, body, attempt]);

  const state: RagMatchState = !key ? { status: "idle" } : found?.key === key ? found.state : { status: "loading", waking: false };
  const retry = React.useCallback(() => { setFound(null); setAttempt((n) => n + 1); }, []);
  return { state, retry };
}
