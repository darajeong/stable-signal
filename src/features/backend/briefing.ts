/**
 * 사건 8 면접 전날 브리핑(backend/app/steps/eve.py briefing_template)을 홈 카드에 맞게 줄여 읽는다.
 * 브리핑 본문은 마크다운 한 덩어리라, 카드에는 면접 일시·장소·회사, 예상 질문 몇 개, 운세 한마디만 꺼내 보여 준다.
 * 모델이 쓴 브리핑처럼 모양이 다르면 찾은 것만 채우고 나머지는 비워 둔다(카드는 전문 보기로 본문을 그대로 보여 준다).
 */
import type { BackendRun, BackendState } from "./client";

export interface BriefingSummary {
  title: string | null;
  when: string | null;
  format: string | null;
  place: string | null;
  company: string | null;
  questions: string[];
  advice: string | null;
}

const DAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** "2026-12-22 11:00" → "12월 22일 (화) 11:00". 모양이 다르면 그대로 돌려준다. */
export function prettyWhen(raw: string): string {
  const m = raw.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}:\d{2})/);
  if (!m) return raw;
  const day = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay();
  return `${Number(m[2])}월 ${Number(m[3])}일 (${DAYS[day]}) ${m[4]}`;
}

export function summarizeBriefing(body: string): BriefingSummary {
  const line = (re: RegExp) => body.match(re)?.[1]?.trim() || null;
  const meeting = body.match(/^- 면접:\s*(.+?)\s*(?:·\s*(.+))?$/m);
  const section = body.match(/##\s*예상 질문[^\n]*\n([\s\S]*?)(?=\n##\s|$)/)?.[1] ?? "";
  return {
    title: line(/^#\s+(?:면접 전날 브리핑:\s*)?(.+)$/m),
    when: meeting ? prettyWhen(meeting[1]) : null,
    format: meeting?.[2]?.trim() || null,
    place: line(/^- 장소:\s*(.+)$/m),
    company: line(/^- 회사:\s*(.+)$/m),
    questions: [...section.matchAll(/^\d+\.\s+(.+)$/gm)].map((m) => m[1].trim()),
    advice: line(/^- 한마디:\s*(.+)$/m),
  };
}

const EVE = "INTERVIEW_EVE";

/** 이 사용자에게 보이는 면접 전날 사건 중, 지원 상태가 '서류 합격'인 것(= 면접이 잡힌 지원 건) */
export function interviewEvents(state: BackendState | null) {
  if (!state) return [];
  return state.events.filter((e) => e.event_type === EVE
    && state.applications.some((a) => a.job_id === e.job_id && a.status === "서류 합격"));
}

/**
 * 카드에 보여 줄 면접 전날 실행. 가장 최근 실행을 보되, 그게 '이미 있음·할 일 없음'(SILENT)이고
 * 그전에 만든 브리핑이 있으면 브리핑을 보여 준다(다시 눌러도 카드가 비지 않게).
 */
export function eveRun(state: BackendState | null): BackendRun | undefined {
  if (!state) return undefined;
  const ids = new Set(state.events.filter((e) => e.event_type === EVE).map((e) => e.event_id));
  const runs = state.runs.filter((r) => ids.has(r.event_id)); // /state는 최신 실행이 앞
  const latest = runs[0];
  if (latest?.result.decision?.action === "SILENT") return runs.find((r) => r.result.draft?.kind === "interview_briefing") ?? latest;
  return latest;
}
