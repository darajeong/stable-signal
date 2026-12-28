/**
 * 나와의 적합도: 요건마다 내 경험 글에서 근거를 찾아 판단한 서버 결과를 화면 계산(matchJob)에 덮어쓴다.
 * 화면 계산은 역량 낱말로 맞춘 1차 결과라서, 서버 결과가 오면 판단·근거·TOP 5를 모두 서버 결과로 바꾼다.
 */
import type { CareerProfile, JobVersion, MatchResult, Project } from "@/types";
import { hashString } from "@/lib/utils";
import { knownYears } from "@/features/career-years";
import { careerDocs } from "./docs";
import type { RagMatch, RagMatchBody, RagStatus } from "./client";

type Row = MatchResult["required"][number];
const STATUS: Record<RagStatus, Row["status"]> = { 충족: "충족", "부분 충족": "부분 충족", "근거 없음": "미충족", "확인 필요": "확인 필요" };

export function matchBody(version: Pick<JobVersion, "required" | "preferred">, projects: Project[], profile: CareerProfile): RagMatchBody {
  const pick = (kind: string, list: JobVersion["required"]) => list.map((r, i) => ({ id: `${kind}${i}`, text: r.text.trim().slice(0, 400) })).filter((r) => r.text.length >= 2);
  return { requirements: [...pick("r", version.required), ...pick("p", version.preferred)].slice(0, 30), documents: careerDocs(projects, profile), years: knownYears(profile) ?? undefined };
}

/** 공고 요건이나 내 경험이 바뀌면 값이 달라져서 다시 묻는다 */
export const matchKey = (body: RagMatchBody) => { const s = JSON.stringify(body); return `${hashString(s).toString(36)}-${s.length}`; };

export function applyRagMatch(m: MatchResult, result: RagMatch, projects: Project[]): MatchResult {
  const items = new Map(result.items.map((x) => [x.id, x]));
  const byId = new Map(projects.map((p) => [p.id, p]));
  const change = (kind: string) => (row: Row, i: number): Row => {
    const item = items.get(`${kind}${i}`);
    if (!item) return { ...row, status: "확인 필요", evidence: [], reason: "아직 근거를 확인하지 못했어요.", quotes: [] };
    const seen = new Set<string>();
    return {
      req: row.req, status: STATUS[item.status], reason: item.reason,
      quotes: item.evidence.map((e) => ({ title: e.title, text: e.text })),
      evidence: item.evidence.filter((e) => !seen.has(e.doc_id) && seen.add(e.doc_id)).map((e) => ({ projectId: e.doc_id, why: `${e.title} — ${e.text}` })),
    };
  };
  const required = m.required.map(change("r")), preferred = m.preferred.map(change("p"));
  const all = [...required.map((r) => ({ r, w: 2 })), ...preferred.map((r) => ({ r, w: 1 }))];

  // 지원서에 넣을 프로젝트: 요건을 증명한 프로젝트만, 많이 증명한 순서로
  const score = new Map<string, { s: number; reqs: string[] }>();
  for (const { r, w } of all) for (const e of r.evidence) {
    if (!byId.has(e.projectId)) continue;
    const x = score.get(e.projectId) ?? { s: 0, reqs: [] };
    score.set(e.projectId, { s: x.s + w * (r.status === "충족" ? 1 : 0.5), reqs: [...x.reqs, r.req.text] });
  }
  const topProjects = [...score.entries()].sort((a, b) => b[1].s - a[1].s).slice(0, 5).map(([id, x], i) => {
    const p = byId.get(id)!;
    return {
      rank: i + 1, project: p, score: Math.round(x.s * 10) / 10,
      reason: `요건 ${x.reqs.length}개의 근거가 되는 프로젝트예요.`, jdQuote: x.reqs[0], role: p.role,
      outcome: p.quantitative.join(" / ") || p.outcome,
      supplement: !p.role ? "맡은 역할을 채워 주세요." : !p.quantitative.length ? "숫자로 된 성과를 더하면 좋아요." : p.evidence.length ? "근거 자료 연결됨" : "근거 자료(포트폴리오·결과물)를 연결해 주세요.",
    };
  });
  const top = new Set(topProjects.map((t) => t.project.id));
  const texts = (...s: Row["status"][]) => [...required, ...preferred].filter((r) => s.includes(r.status)).map((r) => r.req.text);
  return {
    ...m, required, preferred, topProjects, judgedBy: result.ai ? "ai" : "search",
    excludeProjects: m.excludeProjects.filter((x) => !top.has(x.project.id)),
    gaps: texts("미충족"), toConfirm: texts("확인 필요", "부분 충족"),
    requiredMet: required.filter((r) => r.status === "충족").length, requiredTotal: required.length,
  };
}

/* 같은 공고·같은 경험이면 다시 묻지 않는다 (이 브라우저에 최근 20개) */
const CACHE = "ss-rag-match-v1";
type Saved = Record<string, { at: number; result: RagMatch }>;
const read = (): Saved => { try { return JSON.parse(localStorage.getItem(CACHE) ?? "{}") as Saved; } catch { return {}; } };
export const readMatch = (key: string): RagMatch | null => read()[key]?.result ?? null;
export function saveMatch(key: string, result: RagMatch) {
  const kept = Object.entries({ ...read(), [key]: { at: Date.now(), result } }).sort((a, b) => b[1].at - a[1].at).slice(0, 20);
  try { localStorage.setItem(CACHE, JSON.stringify(Object.fromEntries(kept))); } catch { /* 저장 공간이 없으면 다음에 다시 묻는다 */ }
}
