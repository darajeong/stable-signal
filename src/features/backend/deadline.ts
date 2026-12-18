/**
 * 사건 7 마감 D-3 체크리스트(backend/app/steps/deadline.py checklist_body)를 홈 카드에 맞게 읽는다.
 * 본문은 마크다운 한 덩어리라, 카드에는 마감일·남은 날짜와 체크 항목([x] 준비됨 / [ ] 남음)만 꺼내 보여 준다.
 * 모양이 다르면 찾은 것만 채우고 나머지는 비워 둔다(카드는 전문 보기로 본문을 그대로 보여 준다).
 */
import type { BackendRun, BackendState } from "./client";

export const DEADLINE = "DEADLINE_CHECK";

export interface ChecklistItem { group: string; text: string; done: boolean }
export interface ChecklistSummary { title: string | null; deadline: string | null; daysLeft: number | null; items: ChecklistItem[] }

export function summarizeChecklist(body: string): ChecklistSummary {
  const head = body.match(/^#\s*마감 D-(\d+):\s*(.+)$/m);
  const items: ChecklistItem[] = [];
  let group = "";
  for (const line of body.split("\n")) {
    const g = line.match(/^##\s+(.+)$/);
    if (g) { group = g[1].trim(); continue; }
    const item = line.match(/^-\s+\[( |x)\]\s+(.+)$/);
    if (item) items.push({ group, text: item[2].trim(), done: item[1] === "x" });
  }
  return {
    title: head?.[2].trim() ?? null,
    deadline: body.match(/^- 접수 마감:\s*(\d{4}-\d{2}-\d{2})/m)?.[1] ?? null,
    daysLeft: head ? Number(head[1]) : null,
    items,
  };
}

/** 이 사용자의 마감 확인 사건 (예제 재생용, 마감 3일 전으로 시간을 옮긴 사건) */
export function deadlineEvents(state: BackendState | null) {
  return state?.events.filter((e) => e.event_type === DEADLINE) ?? [];
}

/**
 * 카드에 보여 줄 마감 확인 실행. 가장 최근 실행을 보되, 그게 SILENT이고 그전에 만든 체크리스트가 있으면
 * 체크리스트를 보여 준다(다시 눌러도 카드가 비지 않게). 사건 8 eveRun과 같은 방식.
 * eventId를 주면 그 예제 사건의 실행만 본다(카드에서 다른 지원 건을 고른 경우).
 */
export function deadlineRun(state: BackendState | null, eventId?: string): BackendRun | undefined {
  if (!state) return undefined;
  const ids = new Set(deadlineEvents(state).map((e) => e.event_id).filter((id) => !eventId || id === eventId));
  const runs = state.runs.filter((r) => ids.has(r.event_id)); // /state는 최신 실행이 앞
  const latest = runs[0];
  if (latest?.result.decision?.action === "SILENT") return runs.find((r) => r.result.draft?.kind === "deadline_checklist") ?? latest;
  return latest;
}
