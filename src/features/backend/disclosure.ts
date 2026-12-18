/**
 * 사건 4 · 새 공시(DISCLOSURE) 실제 백엔드 결과를 화면에서 읽는 도우미 (backend/app/steps/disclosure.py).
 * 백엔드는 예제 공시 3개(data/disclosures/D-001~003)를 U1의 무신사 JOB-001 지원 건과 비교한다.
 * 관련 → 면접 포인트(승인 대기), 무관 → SILENT, 정정(숫자 바뀜) → HOLD.
 */
import type { BackendState } from "./client";

export const DISCLOSURE = "DISCLOSURE";
/** 공시 화면 '사건으로 보내기'를 눌렀을 때 보내는 화면 안 신호 */
export const DISCLOSURE_SENT_EVENT = "stable-signal:disclosure-sent";

/** 예제 공시 사건 이름 → 화면에 보일 짧은 이름 */
export const DISCLOSURE_LABELS: Record<string, string> = {
  "DIS-D-001": "D-001 회원 데이터 플랫폼 투자",
  "DIS-D-002": "D-002 물류센터 부지 취득",
  "DIS-D-003": "D-003 투자 정정 공시",
};

/** 예제 공시 사건 (모든 사용자에게 같은 3개) */
export function disclosureEvents(state: BackendState | null) {
  return state?.events.filter((e) => e.event_type === DISCLOSURE) ?? [];
}

export interface PointsSummary { title: string | null; summary: string[]; links: string[]; points: { text: string; career: string | null }[] }

function section(body: string, head: RegExp): string[] {
  const lines = body.split("\n");
  const start = lines.findIndex((line) => head.test(line));
  if (start < 0) return [];
  const end = lines.findIndex((line, i) => i > start && line.startsWith("## "));
  return lines.slice(start + 1, end < 0 ? undefined : end);
}

const bullets = (lines: string[]) => lines.filter((l) => /^-\s+/.test(l)).map((l) => l.replace(/^-\s+/, "").trim());

/** 공시 면접 포인트 본문(write.py의 disclosure_template 또는 Deep Agents)에서 화면에 보일 것만 꺼낸다. 형식이 달라도 빈 값으로 돌려준다. */
export function summarizePoints(body: string): PointsSummary {
  const pointLines = section(body, /^##\s*면접에서 쓸 포인트/);
  const points: PointsSummary["points"] = [];
  for (const line of pointLines) {
    const head = line.match(/^\d+\.\s+(.+)$/);
    if (head) points.push({ text: head[1].trim(), career: null });
    const sub = line.match(/^\s+-\s+(.+)$/);
    if (sub && points.length) points[points.length - 1].career = sub[1].trim();
  }
  return {
    title: body.match(/^#\s*공시 면접 포인트:\s*(.+)$/m)?.[1].trim() ?? null,
    summary: bullets(section(body, /^##\s*공시 핵심 요약/)),
    links: bullets(section(body, /^##\s*지원 직무와의 연결/)),
    points,
  };
}
