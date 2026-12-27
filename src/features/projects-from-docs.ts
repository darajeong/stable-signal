/**
 * 자료 → 프로젝트 초안 (내 경험에 자료를 올리면 ingest.ts가 바로 부른다).
 * 올린 자료(본문을 뽑은 파일, GitHub·Notion 링크)에서 프로젝트 초안을 만든다.
 * - 본문이 있으면 문단을 경험 단위로 나누고, 그 안의 숫자 성과·도구·역량만 옮긴다(없는 내용을 지어내지 않는다).
 * - 본문이 없는 샘플·링크는 자료 1개당 초안 1개를 만들고, 채울 칸은 '확인 필요'로 남긴다.
 * 만든 초안은 aiTags에 DRAFT_TAG가 붙고, 사용자가 보관함에서 다듬거나 '적용 안 함'으로 뺀다.
 */
import type { CareerDocument, CompetencyKey, Project } from "@/types";
import { extractCompetencies } from "@/mocks/competencies";
import { docSource } from "@/features/read-link";
import { uid } from "@/lib/utils";

export const DRAFT_TAG = "AI 초안";

export type ProjectSource = "file" | "github" | "notion" | "link" | "manual";
export const SOURCE_LABEL: Record<ProjectSource, string> = { file: "첨부파일", github: "GitHub", notion: "Notion", link: "링크", manual: "직접 추가" };

const TOOLS = ["SQL", "BigQuery", "Python", "pandas", "R", "Excel", "Tableau", "Power BI", "Looker", "GA4", "Google Analytics", "Figma", "Notion", "Jira", "Confluence", "PowerPoint", "Streamlit", "OpenAI", "LangGraph", "Amplitude", "Mixpanel", "Braze", "Salesforce", "DART", "Photoshop", "Premiere"];
const METRIC = /[+-]?\d[\d,.]*\s?(?:%p|%|배|건|명|원|만\s?원|억\s?원|억|천만|시간|일|주|개월|년|개|곳|점|회)(?:\s?(?:증가|감소|상승|단축|절감|달성|개선|확보|유치))?/g;
const HAS_METRIC = new RegExp(METRIC.source);
const ARROW = /\d[\d,.]*\s?%?\s?(?:→|->|에서)\s?\d[\d,.]*\s?%?/g;

/** 프로젝트가 어디서 왔는지: 근거 자료의 종류로 판단 */
export function projectSource(p: Project, docs: CareerDocument[]): ProjectSource {
  const ev = p.evidence.map((id) => docs.find((d) => d.id === id)).filter(Boolean) as CareerDocument[];
  if (ev.some((d) => docSource(d) === "github") || /github\.com/i.test(p.link ?? "")) return "github";
  if (ev.some((d) => docSource(d) === "notion") || /notion\.(so|site)/i.test(p.link ?? "")) return "notion";
  if (ev.some((d) => !d.url)) return "file";
  if (ev.length || p.link) return "link";
  return "manual";
}

/** 아직 어느 프로젝트의 근거로도 쓰이지 않은 자료 (= 프로젝트로 만들 후보) */
export function unusedDocuments(docs: CareerDocument[], projects: Project[]) {
  const used = new Set(projects.flatMap((p) => p.evidence));
  return docs.filter((d) => !used.has(d.id) && d.status !== "분석 중" && d.status !== "추출 실패" && d.kind !== "자격증");
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const baseName = (doc: CareerDocument) => {
  if (doc.url) {
    const tail = doc.name.replace(/^https?:\/\//, "").split(/[/?#]/).filter(Boolean).pop() ?? doc.name;
    return docSource(doc) === "github" ? `GitHub 저장소 · ${tail}` : doc.name.replace(/^https?:\/\//, "");
  }
  return doc.name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ");
};

/** 본문을 경험 단위 문단으로 나눈다: 빈 줄·글머리표·번호·[제목] 기준 */
export function splitExperiences(text: string): { title: string; body: string }[] {
  const lines = text.replace(/\r/g, "").split("\n").map((l) => l.trim());
  const blocks: string[][] = [];
  let cur: string[] = [];
  const isHead = (l: string) => /^(\[.+\]|■|▶|◆|#{1,3}\s|\d{1,2}[.)]\s|프로젝트\s*[:：]|Project\s*[:：])/i.test(l);
  for (const l of lines) {
    if (!l) { if (cur.length) { blocks.push(cur); cur = []; } continue; }
    if (isHead(l) && cur.length) { blocks.push(cur); cur = []; }
    cur.push(l);
  }
  if (cur.length) blocks.push(cur);
  return blocks
    .map((b) => ({ title: clean(b[0].replace(/^(\[|■|▶|◆|#{1,3}\s|\d{1,2}[.)]\s|프로젝트\s*[:：]|Project\s*[:：])\s*/i, "").replace(/\]$/, "")), body: clean(b.slice(1).join(" ") || b[0]) }))
    .filter((b) => b.body.length >= 40 && /(했|하였|였|습니다|함|음|운영|기획|분석|개선|구축|담당|리드|달성)/.test(b.body))
    .slice(0, 6);
}

function fromText(doc: CareerDocument, title: string, body: string, userId: string): Project {
  const arrows = (body.match(ARROW) ?? []).map(clean);
  // '3.1% → 5.5%'를 잡았으면 그 안의 '3.1%'·'5.5%'는 따로 세지 않는다
  const singles = (body.match(METRIC) ?? []).map(clean).filter((m) => !arrows.some((a) => a.includes(m.replace(/\s?(증가|감소|상승|단축|절감|달성|개선|확보|유치)$/, ""))));
  const metrics = [...new Set([...arrows, ...singles])].filter((m) => /\d/.test(m)).slice(0, 4);
  const comps = extractCompetencies(`${title} ${body}`).map((c) => c.key as CompetencyKey).slice(0, 5);
  const tools = TOOLS.filter((t) => new RegExp(`(^|[^A-Za-z])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z]|$)`, "i").test(body));
  const sentences = body.split(/(?<=[.!?다음함])\s+/).map(clean).filter(Boolean);
  const outcomeSentence = sentences.find((s) => HAS_METRIC.test(s)) ?? "";
  const period = body.match(/(20\d{2})[.\-/년]\s?(\d{1,2})/);
  const ym = period ? `${period[1]}-${period[2].padStart(2, "0")}` : "";
  return {
    id: uid("p"), userId,
    name: cut(title || baseName(doc), 48), originalName: cut(title || baseName(doc), 48),
    period: { start: ym, end: ym },
    org: "",
    purpose: cut(sentences[0] ?? "", 140),
    problem: "",
    process: cut(sentences.slice(1, 3).join(" "), 200),
    role: "",
    outcome: cut(outcomeSentence, 160),
    quantitative: metrics,
    qualitative: [],
    tools,
    competencies: comps,
    industries: [],
    link: doc.url,
    evidence: [doc.id],
    aiTags: [DRAFT_TAG, ...comps.slice(0, 2).map(String)],
    updatedAt: new Date().toISOString(),
  };
}

function fromNothing(doc: CareerDocument, userId: string): Project {
  return {
    id: uid("p"), userId,
    name: baseName(doc), originalName: baseName(doc),
    period: { start: "", end: "" }, org: "",
    purpose: "", problem: "", process: "", role: "", outcome: "",
    quantitative: [], qualitative: [], tools: [], competencies: [], industries: [],
    link: doc.url, evidence: [doc.id], aiTags: [DRAFT_TAG],
    updatedAt: new Date().toISOString(),
  };
}

/** 자료들로 프로젝트 초안을 만든다. 본문이 있는 자료는 경험 문단마다, 없는 자료는 1개씩. */
export function draftProjects(docs: CareerDocument[], userId: string): Project[] {
  const out: Project[] = [];
  for (const doc of docs) {
    const parts = doc.extractedText ? splitExperiences(doc.extractedText) : [];
    if (parts.length) parts.forEach((p) => out.push(fromText(doc, p.title, p.body, userId)));
    else out.push(fromNothing(doc, userId));
  }
  return out;
}

/** 초안에서 사람이 채워야 할 칸 */
export function missingFields(p: Project): string[] {
  const miss: string[] = [];
  if (!p.role && !p.roles?.length) miss.push("담당 역할");
  if (!p.outcome && !p.quantitative.length) miss.push("핵심성과");
  if (!p.period.start) miss.push("기간");
  if (!p.org) miss.push("소속");
  return miss;
}

/** 내 프로젝트에서 찾기: 낱말이 겹치는 프로젝트와 그 문장을 돌려준다 (AI 없이, 적용한 프로젝트만) */
export function searchProjects(q: string, projects: Project[]) {
  const words = q.toLowerCase().replace(/[?？!.,]/g, " ").split(/\s+/).filter((w) => w.length >= 2 && !/^(경험|사례|있|무엇|어떤|어떻게|했던|은|는|이|가|을|를|에서|으로)$/.test(w));
  if (!words.length) return [];
  const stems = words.map((w) => w.replace(/(은|는|이|가|을|를|의|에|로|으로|에서|했던|한|를)$/, ""));
  return projects
    .map((p) => {
      const fields: [string, string][] = [["목적", p.purpose], ["문제", p.problem], ["과정", p.process], ["역할", p.role], ["성과", p.outcome], ["수치", p.quantitative.join(" · ")], ["도구", p.tools.join(" · ")], ["태그", p.aiTags.join(" · ")]];
      const hay = `${p.name} ${fields.map((f) => f[1]).join(" ")}`.toLowerCase();
      const hits = stems.filter((s) => s && hay.includes(s));
      const best = fields.map(([k, v]) => ({ k, v, n: stems.filter((s) => s && v.toLowerCase().includes(s)).length })).sort((a, b) => b.n - a.n)[0];
      return { project: p, score: hits.length + (stems.some((s) => p.name.toLowerCase().includes(s)) ? 1 : 0), field: best?.n ? best.k : "프로젝트", snippet: best?.n ? best.v : p.outcome || p.purpose, words: stems };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}
