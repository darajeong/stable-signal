/**
 * 사건 5 · 서류 합격(STAGE_CHANGED) 실제 백엔드 결과를 화면에서 읽는 도우미 (backend/app/steps/stage.py).
 * 서류 합격으로 바뀌면 면접 일정·형식이 있는 지원 건은 면접 패키지(예상 질문 10개, 역질문 3개)를 만든다.
 */
import type { BackendState } from "./client";

export const STAGE = "STAGE_CHANGED";
export const DOC_PASSED = "서류 합격";
/** 지원 현황 칸반에서 카드를 '서류 합격'으로 옮겼을 때 보내는 화면 안 신호 */
export const KANBAN_DOC_PASSED_EVENT = "stable-signal:kanban-doc-passed";

/** 이 사용자의 서류 합격 사건 (예제 재생용). 지금은 U1만 있다. */
export function docPassEvents(state: BackendState | null) {
  return state?.events.filter((e) => e.event_type === STAGE && e.to === DOC_PASSED) ?? [];
}

export interface PackageSummary { title: string | null; interview: string | null; company: string | null; questions: string[]; reverse: string[] }

function section(body: string, head: RegExp): string {
  const lines = body.split("\n");
  const start = lines.findIndex((line) => head.test(line));
  if (start < 0) return "";
  const end = lines.findIndex((line, i) => i > start && line.startsWith("## "));
  return lines.slice(start + 1, end < 0 ? undefined : end).join("\n");
}

const numbered = (text: string) => [...text.matchAll(/^\d+\.\s+(.+)$/gm)].map((m) => m[1].trim());

/** 면접 패키지 본문(stage.py의 템플릿)에서 화면에 보일 것만 꺼낸다. 형식이 달라도 빈 값으로 돌려준다. */
export function summarizePackage(body: string): PackageSummary {
  return {
    title: body.match(/^#\s*면접 준비 패키지:\s*(.+)$/m)?.[1].trim() ?? null,
    interview: body.match(/^-\s*면접:\s*(.+)$/m)?.[1].trim() ?? null,
    company: body.match(/^-\s*회사:\s*(.+)$/m)?.[1].trim() ?? null,
    questions: numbered(section(body, /^##\s*예상 질문/)),
    reverse: numbered(section(body, /^##\s*역질문/)),
  };
}
