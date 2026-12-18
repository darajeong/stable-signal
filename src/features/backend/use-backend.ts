"use client";
/**
 * 화면 여러 곳(알림·발송, 적합도, 지원 작업 공간, 경력기술서 스튜디오)이 같은 실제 백엔드 상태를 읽는 도우미.
 * 화면 사용자와 같은 상황의 백엔드 가상 사용자를 고른다(다라=U1 작성 중, 형준=U2 지원 완료, 서윤=U4 근거 부족).
 * 백엔드가 꺼져 있거나 깨는 중이면 error/waking으로 알려 주고, 각 화면은 목업 화면을 그대로 보여 준다.
 */
import * as React from "react";
import { useData } from "@/stores/data";
import { uid } from "@/lib/utils";
import { ACCOUNT_EVENT, ACCOUNT_KEY, decideRun, readState, wakeBackend, type BackendRun, type BackendState } from "./client";

export const SCREEN_TO_BACKEND: Record<string, string> = { dara: "U1", hyungjun: "U2", seoyun: "U4" };

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(ACCOUNT_EVENT, onChange);
  return () => { window.removeEventListener("storage", onChange); window.removeEventListener(ACCOUNT_EVENT, onChange); };
};

/** 로그인 계정 id. 로그인하지 않았으면 null (서버 렌더링에서도 null). */
export function useAccountId(): string | null {
  const raw = React.useSyncExternalStore(subscribe, () => window.localStorage.getItem(ACCOUNT_KEY), () => null);
  try {
    return raw ? (JSON.parse(raw).userId as string) : null;
  } catch {
    return null;
  }
}

export function useBackendState() {
  const screenUserId = useData((s) => s.currentUserId);
  const accountId = useAccountId();
  // 로그인했으면 내 계정, 아니면 화면 사용자와 같은 상황의 예제 사용자
  const userId = accountId ?? SCREEN_TO_BACKEND[screenUserId] ?? "U1";
  const [state, setState] = React.useState<BackendState | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [waking, setWaking] = React.useState(false);
  const [loadedFor, setLoadedFor] = React.useState<string | null>(null);
  const loading = loadedFor !== userId; // 화면 사용자를 바꾸면 다시 불러오는 중으로 본다

  const refresh = React.useCallback(async () => {
    try {
      setState(await readState(userId));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [userId]);

  React.useEffect(() => {
    let alive = true;
    wakeBackend(() => { if (alive) setWaking(true); })
      .then(() => readState(userId))
      .then((s) => { if (alive) { setState(s); setError(null); } })
      .catch((e) => { if (alive) { setState(null); setError(e instanceof Error ? e.message : String(e)); } })
      .finally(() => { if (alive) { setWaking(false); setLoadedFor(userId); } });
    return () => { alive = false; };
  }, [userId]);

  const decide = React.useCallback(async (runId: string, approved: boolean) => {
    const run = await decideRun(runId, approved);
    await refresh();
    return run;
  }, [refresh]);

  return { userId, state, error, waking, loading, refresh, decide };
}

type Update = ReturnType<typeof useData.getState>["update"];

/** 백엔드 모의 발송함에 들어간 1건을 화면 '알림·발송 > 보낸 기록'에도 남긴다(같은 실행은 한 번만). */
export function recordSent(update: Update, run: BackendRun, draft = run.result.draft) {
  if (run.status !== "발송됨" || !draft) return;
  const key = `backend:${run.id}`;
  update((dd) => dd.outbox.some((o) => o.idempotencyKey === key) ? {} : ({
    outbox: [{ id: uid("out"), userId: dd.userId, approvalId: run.id, channel: "이메일(모의)", to: `${draft.recipient} · 실제 백엔드 ${run.user_id}`, subject: draft.subject, body: draft.body, createdAt: new Date().toISOString(), idempotencyKey: key }, ...dd.outbox],
  }));
}

/** 결과물이 있는 가장 최근 '공고' 실행 (승인 대기·발송됨·거절 순서와 상관없이 최신).
 * 사건 3·5·6·8의 결과물(숨은 강점, 면접 패키지, 일관성 수정안, 면접 전날 브리핑)은 각자 카드가 따로 있어 여기서 뺀다. */
export function latestWithDraft(state: BackendState | null): BackendRun | undefined {
  return state?.runs.find((run) => run.result.draft && (run.result.event_type ?? "NEW_POSTING") === "NEW_POSTING");
}

/** LangSmith Trace 주소. 첫 실행의 Trace ID가 실행 ID와 같다(backend/app/service.py). */
export function traceUrl(state: BackendState | null, run: BackendRun): string | null {
  return state?.langsmith_url ? `${state.langsmith_url}/r/${run.id}` : null;
}
