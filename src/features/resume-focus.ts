/**
 * 경력기술서 화면의 계산 부분.
 * - 이 공고의 핵심: 공고 요건에서 중점 역량 3~5개를 뽑고, 지금 문서에 그 근거가 있는지(있음/약함/없음) 본다.
 * - 직접 입력한 공고: 회사·직무·JD 본문을 공고 형식으로 바꿔, 목록에 있는 공고와 같은 방식으로 수정 제안을 만든다.
 * - 내 자료에서 불러오기: 파일 본문을 문서 형식으로 바꾸거나, 고른 프로젝트를 문서에 넣는다. 내용은 지어내지 않는다.
 */
import { parseJD } from "@/features/analysis";
import { guessRoleKey } from "@/features/cover-letter-questions";
import { hasTitle } from "@/features/project-format";
import { projectBlock, type Block, type Change } from "@/features/resume";
import { COMPANIES } from "@/mocks/companies";
import { compLabel, extractCompetencies } from "@/mocks/competencies";
import { ROLES } from "@/mocks/roles";
import type { CompetencyKey, JobPosting, JobVersion, Project, Resume } from "@/types";

type PlainBlock = Omit<Block, "id" | "section">;

/* ── 직접 입력한 공고 ── */
export const companyNameOf = (job: Pick<JobPosting, "companyId">) => COMPANIES.find((c) => c.id === job.companyId)?.name ?? job.companyId.replace(/^custom:/, "");

export function customPosting(c: NonNullable<Resume["custom"]>): JobPosting {
  const jd = c.jdText?.trim() ? parseJD(c.jdText) : null;
  const roleKey = jd?.roleKey ?? guessRoleKey(c.jobTitle);
  const rt = ROLES[roleKey];
  const id = `custom:${c.companyName}:${c.jobTitle}`;
  // JD 본문이 없으면 직무 유형의 일반 요건으로 본다 (화면에서 그렇게 알려 준다)
  const version: JobVersion = {
    id: `${id}-v1`, jobId: id, version: 1, publishedAt: "", title: c.jobTitle, deadline: "",
    responsibilities: jd?.responsibilities ?? rt.responsibilities.map((r) => r.text),
    required: jd?.required ?? rt.required.map((r, i) => ({ id: `${roleKey}-r${i}`, text: r.text, competencies: r.c })),
    preferred: jd?.preferred ?? rt.preferred.map((r, i) => ({ id: `${roleKey}-p${i}`, text: r.text, competencies: r.c })),
  };
  return {
    id, companyId: `custom:${c.companyName}`, title: c.jobTitle, department: "", roleKey, segment: "무관", careerMin: 0, location: "",
    workType: "정규직", remote: "출근", postedAt: "", deadline: "", keywords: rt.keywords, currentVersion: 1, versions: [version], source: "사용자 입력", summary: "",
  };
}

/* ── 이 공고의 핵심 ── */
export type FocusStatus = "있음" | "약함" | "없음";
export interface FocusPoint {
  comp: CompetencyKey; label: string; quote: string; must: boolean;
  status: FocusStatus; note: string;
  /** 문서에는 없지만 내 프로젝트 보관함에 있는, 이 역량의 프로젝트 */
  candidateIds: string[];
}

/** 문서에 이미 들어 있는 프로젝트인지 (소제목이 프로젝트 이름으로 시작) */
export const inDocument = (blocks: Pick<Block, "tag" | "text">[], p: Pick<Project, "name" | "titles">) => blocks.some((b) => b.tag === "h3" && hasTitle(p, b.text));

export function focusPoints(args: { version: Pick<JobVersion, "required" | "preferred">; blocks: Block[]; projects: Project[] }): FocusPoint[] {
  const { version, blocks } = args;
  const projects = args.projects.filter((p) => !p.archived);
  const weight = new Map<CompetencyKey, number>();
  for (const [reqs, w] of [[version.required, 2], [version.preferred, 1]] as const)
    for (const r of reqs) for (const c of r.competencies) weight.set(c, (weight.get(c) ?? 0) + w);
  const top = [...weight.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => c);

  // 문서를 소제목(h3) 묶음으로 나눠, 묶음마다 어떤 역량을 보여 주고 성과 숫자가 있는지 본다
  const groups: { name: string; comps: Set<CompetencyKey>; numbers: boolean }[] = [];
  let cur: { head: string; lines: string[] } | null = null;
  const close = () => {
    if (!cur) return;
    const { head, lines } = cur;
    const p = projects.find((x) => hasTitle(x, head));
    groups.push({ name: p?.name ?? head, comps: new Set([...(p?.competencies ?? []), ...extractCompetencies([head, ...lines].join("\n")).map((c) => c.key)]), numbers: lines.some((l) => /\d/.test(l)) });
    cur = null;
  };
  for (const b of blocks) {
    if (b.tag === "h3") { close(); cur = { head: b.text, lines: [] }; }
    else if (b.tag === "h1" || b.tag === "h2") close();
    else if (cur) (cur as { lines: string[] }).lines.push(b.text);
  }
  close();
  const mentioned = new Set(extractCompetencies(blocks.map((b) => b.text).join("\n")).map((c) => c.key));

  return top.map((comp) => {
    const strong = groups.filter((g) => g.comps.has(comp) && g.numbers);
    const status: FocusStatus = strong.length ? "있음" : mentioned.has(comp) || groups.some((g) => g.comps.has(comp)) ? "약함" : "없음";
    const candidates = projects.filter((p) => p.competencies.includes(comp) && p.role && !inDocument(blocks, p));
    const req = version.required.find((r) => r.competencies.includes(comp));
    const note = status === "있음" ? `'${strong[0].name}'${strong.length > 1 ? ` 등 ${strong.length}곳에` : "에"} 성과와 함께 있어요`
      : candidates.length ? `${status === "약함" ? "성과 숫자가 없어요." : "문서에 없어요."} 내 경험 '${candidates[0].name}'로 채울 수 있어요`
        : status === "약함" ? "말은 있지만 성과 숫자가 없어요" : "등록한 경험에서도 근거를 찾지 못했어요";
    return { comp, label: compLabel(comp), quote: (req ?? version.preferred.find((r) => r.competencies.includes(comp)))?.text ?? "", must: !!req, status, note, candidateIds: candidates.map((p) => p.id) };
  });
}

/** 이 수정 제안이 몇 번째 핵심을 위한 것인지. 관련이 없으면(빼기·위치 정리) -1 */
export function focusIndexOf(c: Change, points: FocusPoint[], version: Pick<JobVersion, "required" | "preferred">, projects: Project[]): number {
  if (c.type === "삭제") return -1;
  if (c.comp) return points.findIndex((p) => p.comp === c.comp);
  const quoted = [...version.required, ...version.preferred].find((r) => r.text === c.jdQuote)?.competencies ?? [];
  const byQuote = points.findIndex((p) => quoted.includes(p.comp));
  if (byQuote >= 0) return byQuote;
  const own = projects.find((p) => p.id === c.evidence.projectId)?.competencies ?? [];
  return points.findIndex((p) => own.includes(p.comp));
}

/* ── 내 자료에서 불러오기 ── */
/** 고른 프로젝트를 Project Experience 맨 뒤에 넣는다. 이미 있는 프로젝트는 건너뛴다 */
export function insertProjects(blocks: Block[], projects: Project[]): PlainBlock[] {
  const add = projects.filter((p) => !inDocument(blocks, p)).flatMap((p) => projectBlock(p));
  const plain: PlainBlock[] = blocks.map((b) => ({ tag: b.tag, text: b.text }));
  if (!add.length) return plain;
  const start = blocks.findIndex((b) => b.tag === "h2" && b.text === "Project Experience");
  if (start >= 0) {
    const next = blocks.findIndex((b, i) => i > start && b.tag === "h2");
    plain.splice(next < 0 ? plain.length : next, 0, ...add);
    return plain;
  }
  const edu = blocks.findIndex((b) => b.tag === "h2" && ["Education", "Certificates", "Skills"].includes(b.text));
  plain.splice(edu < 0 ? plain.length : edu, 0, { tag: "h2", text: "Project Experience" }, ...add);
  return plain;
}

const HEADINGS: [RegExp, string][] = [
  [/^(기본\s*정보|인적\s*사항)$/, "기본 정보"],
  [/^(professional\s*)?(summary|profile)$|^(경력\s*요약|요약|자기\s*소개|소개)$/i, "Professional Summary"],
  [/^(core\s*)?competenc(y|ies)$|^(핵심|보유|주요)\s*역량$/i, "Core Competencies"],
  [/^(work\s*)?experience$|^(경력|경력\s*사항|경력\s*상세|업무\s*경험|근무\s*경력)$/i, "Work Experience"],
  [/^projects?(\s*experience)?$|^(주요\s*)?프로젝트(\s*(경험|이력))?$/i, "Project Experience"],
  [/^education$|^(학력|학력\s*사항|교육|학력\s*및\s*교육)$/i, "Education"],
  [/^certificat(e|es|ions?)$|^(자격증|자격\s*사항|자격)$/i, "Certificates"],
  [/^(technical\s*)?skills?$|^(기술|보유\s*기술|기술\s*스택|활용\s*도구)$/i, "Skills"],
];
const BULLET = /^[-•·*▪●○■□‣–]\s*/;

/** 파일에서 읽은 본문 → 문서 블록. 줄을 버리거나 바꾸지 않고, 제목·목록만 알아본다 */
export function textToBlocks(text: string): PlainBlock[] {
  const out: PlainBlock[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const md = line.match(/^(#{1,4})\s+(.*)$/);
    const body = (md ? md[2] : line).trim();
    if (!body) continue;
    const bare = body.replace(/^[[【■□●▶◆\d.\s]+/, "").replace(/[\]】:：\s]+$/, "");
    const known = !/^[-•·*]/.test(line) && HEADINGS.find(([re]) => re.test(bare));
    if (known) out.push({ tag: "h2", text: known[1] });
    else if (md) out.push({ tag: md[1].length === 1 && !out.length ? "h1" : md[1].length <= 2 ? "h2" : "h3", text: body });
    else if (BULLET.test(line)) out.push({ tag: "li", text: line.replace(BULLET, "") || line });
    else if (!out.length && body.length <= 40) out.push({ tag: "h1", text: body });
    else if (body.length <= 80 && /(19|20)\d{2}\s*[.\-/년]/.test(body) && /[~–—]|현재|\s-\s/.test(body)) out.push({ tag: "h3", text: body });
    else out.push({ tag: "p", text: body });
  }
  return out;
}
