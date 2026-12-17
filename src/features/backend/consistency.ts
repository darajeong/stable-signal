/**
 * 사건 6 · 지원서 저장(RESUME_SAVED) 실제 백엔드 결과를 화면에서 읽는 도우미 (backend/app/steps/consistency.py).
 * 백엔드는 예제 지원서 파일(data/submissions/U1_JOB-003.md 등)끼리 같은 프로젝트의 수치를 비교한다.
 */
import type { BackendRun, BackendState } from "./client";

export const SAVED = "RESUME_SAVED";
/** 스튜디오 '버전 저장'을 눌렀을 때 보내는 화면 안 신호 */
export const STUDIO_SAVED_EVENT = "stable-signal:studio-saved";

export interface ConsistencyItem {
  project: string;
  docs: string[];
  values: Record<string, string[]>;
  source: { ref: string; title: string; text: string }[];
  fix_doc?: string;
  before?: string;
  after?: string;
  right?: string[];
  wrong?: string[];
}

/** 이 사용자의 지원서 저장 사건 (예제 재생용). 지금은 U1만 있다. */
export function savedEvents(state: BackendState | null) {
  return state?.events.filter((e) => e.event_type === SAVED) ?? [];
}

/** 이 저장 사건의 가장 최근 실행 (runs는 최신이 앞) */
export function savedRun(state: BackendState | null, eventId: string): BackendRun | undefined {
  return state?.runs.find((run) => run.event_id === eventId);
}

/** 수정안 파일(/work/consistency.json)에서 다르게 적힌 프로젝트 목록을 꺼낸다. 없거나 깨져 있으면 빈 목록 */
export function consistencyItems(run: BackendRun | undefined): ConsistencyItem[] {
  const raw = run?.result.draft?.files?.["/work/consistency.json"];
  if (!raw) return [];
  try {
    const items = JSON.parse(raw);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}
