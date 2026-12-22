import type { CareerProfile, Company, CompetencyKey, JobPosting, Project, RoleKey } from "@/types";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { findHype } from "./resume";
import { applyHeadlineAt, currentHeadline, paragraphHeadlines, splitParagraphs, joinParagraphs } from "./headlines";
import { QUESTION_KINDS, type QuestionKind } from "./cover-letter-questions";

export type Basis = "withSpace" | "withoutSpace";
/** 글자 수 (공백 포함 / 공백 제외) */
export const lengthOf = (text: string, basis: Basis = "withSpace") => (basis === "withSpace" ? text.length : text.replace(/\s/g, "").length);

export type Tone = "기본" | "진정성 있는" | "논리적인" | "열정적인" | "간결한";

/** 자기소개서 문항 하나 = 한 줄. 같은 회사(companyId)의 문항들이 한 자기소개서다. 뒤의 값들은 예전에 저장된 데이터에는 없을 수 있다 */
export interface CoverLetterDocument {
  id: string; companyId: string; question: string; limit: number; text: string; updatedAt: string;
  jobId?: string; postingVersion?: number; title?: string; basis?: Basis; kind?: string; projectId?: string; notes?: Record<string, string>; order?: number;
  /** 직접 입력한 회사·직무 (기업 분석 목록에 없을 때). companyId는 'custom:회사명' */
  companyName?: string; jobTitle?: string; roleKey?: RoleKey; need?: string;
  /** 강조할 강점·가치관. 비우면 고른 경험과 직무에서 알아서 정한다 */
  emphasis?: string;
  /** 이 문항에 문단마다 소제목을 넣을지 */
  headlines?: boolean;
  /** 이 문항에 쓸 프로젝트 여러 개 (앞에서부터 초안에 씀) */
  projectIds?: string[];
  /** projectIds를 AI가 골랐는지 (다시 작성할 때 새로 고른다) */
  autoPicked?: boolean;
  /** 직접 붙여넣은 공고(JD) 본문 */
  jdText?: string;
}

export function coverLetterJob(doc: CoverLetterDocument) {
  return JOBS.find((job) => job.companyId === doc.companyId && job.id === doc.jobId)
    ?? JOBS.find((job) => job.companyId === doc.companyId);
}

export function coverLetterForJob(documents: CoverLetterDocument[], job: JobPosting) {
  return documents.filter((doc) => doc.companyId === job.companyId && coverLetterJob(doc)?.id === job.id && doc.text.trim())
    .sort((a, b) => Number(b.jobId === job.id) - Number(a.jobId === job.id) || b.updatedAt.localeCompare(a.updatedAt))[0];
}

export function coverLetterHref(doc: CoverLetterDocument) {
  const query = new URLSearchParams({ id: doc.id });
  const job = coverLetterJob(doc);
  if (job) query.set("job", job.id);
  return `/studio/cover-letter?${query}`;
}

export function coverLetterBlocks(text: string): { tag: "h1" | "p"; text: string }[] {
  const headline = currentHeadline(text);
  const lines = text.trim().split(/\r?\n/).filter((line) => line.trim());
  return lines.map((line, index) => index === 0 && headline ? { tag: "h1", text: headline } : { tag: "p", text: line });
}

const OPENERS: Record<Tone, (v: string) => string> = {
  "기본": (v) => `제가 가장 자신 있는 역량은 ${v}입니다.`,
  "진정성 있는": (v) => `제가 일하며 가장 소중히 여겨 온 것은 ${v}입니다.`,
  "논리적인": (v) => `${v}은(는) 문제를 정의하고 근거로 설득하는 과정에서 증명된다고 생각합니다.`,
  "열정적인": (v) => `${v}을(를) 증명할 수 있는 순간을 늘 기다려 왔습니다.`,
  "간결한": (v) => `저의 강점은 ${v}입니다.`,
};

/* ── 초안 만들기 ──
 * 문장을 '꼭 넣을 문장(0)'과 '자리가 남으면 넣을 문장(1, 2, 3 …)'으로 나눠 두고,
 * 글자 수 한도에 가깝게 될 때까지 우선순위 순서대로 채운다(합격 자소서처럼 한도의 90% 이상이 목표).
 * 등록된 프로젝트·프로필·공고 사실과 사용자가 직접 적은 답만 쓰고, 없는 내용은 〔빈칸〕으로 남긴다.
 */

/** 강점 문구를 따로 적지 않았을 때: 경험의 역량과 직무에서 정한다 (예: '데이터로 근거를 만들어 설득하는 힘') */
const STRENGTH_BY_COMP: Partial<Record<CompetencyKey, string>> = {
  partnership: "파트너와 조건을 맞춰 끝까지 성사시키는 실행력",
  negotiation: "서로의 기준을 맞춰 합의를 이끄는 협상력",
  data: "데이터로 근거를 만들어 설득하는 힘",
  sql: "데이터로 근거를 만들어 설득하는 힘",
  performance: "숫자를 보고 빠르게 고쳐 성과를 올리는 힘",
  campaign: "캠페인을 기획부터 성과까지 책임지는 실행력",
  crm: "고객을 나눠 보고 다시 찾게 만드는 힘",
  strategy: "문제를 구조로 나눠 방향을 잡는 기획력",
  newbiz: "새 사업의 숫자를 따져 길을 여는 기획력",
  research: "고객과 시장에서 근거를 찾는 힘",
  global: "시장마다 다른 조건을 읽고 맞추는 힘",
  ai: "새 기술을 실무 성과로 연결하는 힘",
  pm: "여러 팀을 한 목표로 모아 끝까지 해내는 힘",
  communication: "이해관계자를 한 방향으로 모으는 소통력",
};
export function autoStrength(p?: Project, roleKey?: RoleKey): string {
  for (const c of p?.competencies ?? []) if (STRENGTH_BY_COMP[c]) return STRENGTH_BY_COMP[c];
  const role = roleKey ? ROLES[roleKey] : undefined;
  return role ? `${role.name} 업무를 숫자로 끝까지 해내는 실행력` : "끝까지 해내는 실행력";
}

/** 초안에 쓰는 회사 정보: 목록에 있는 회사(known)면 채용 테마를, 직접 입력한 회사면 이름과(있으면) 공고에서 강조한 내용만 */
export interface DraftCompany { name: string; known: boolean; themes: { change: string; need: string; strategy: string }[]; products: string[]; need?: string }
export const toDraftCompany = (c: Company | DraftCompany): DraftCompany =>
  "known" in c ? c : { name: c.name, known: true, themes: c.hiringThemes.map((t) => ({ change: t.change, need: t.need, strategy: t.strategy.replace(/강조$/, "") })), products: c.products ?? [] };

type Slot = [priority: number, text: string];
/** 문단(섹션)마다 슬롯 목록. 0순위는 다 넣고, 1순위부터 한도 안에 들어가는 것만 넣는다. 문장 순서는 원래 자리 그대로 */
function fillSections(secs: Slot[][], budget: number, basis: Basis): string[] {
  const on = secs.map((s) => s.map(([p, t]) => p === 0 && Boolean(t)));
  const render = () => secs.map((s, i) => s.filter((_, k) => on[i][k]).map(([, t]) => t).join(" ")).filter(Boolean);
  const maxP = Math.max(0, ...secs.flat().map(([p]) => p));
  for (let p = 1; p <= maxP; p++) {
    secs.forEach((s, i) => s.forEach(([q, t], k) => {
      if (q !== p || !t) return;
      on[i][k] = true;
      if (lengthOf(render().join("\n\n"), basis) > budget) on[i][k] = false;
    }));
  }
  return render();
}

export interface DraftArgs {
  company: Company | DraftCompany; jobTitle: string; question: string; limit: number;
  /** 강조할 강점. 비우면 고른 경험과 직무에서 알아서 정한다 */
  emphasis?: string;
  project?: Project; project2?: Project; profile?: CareerProfile; roleKey?: RoleKey;
  tone: Tone; basis?: Basis; headlines?: boolean; seed?: number; notes?: Record<string, string>;
}

/** 지원 동기·포부 초안 (예전 이름 그대로) */
export function draftCoverLetter(args: DraftArgs) {
  return draftAnswer({ ...args, kind: "motivation" });
}

/** 문항 종류에 맞는 구조로 답변 초안을 쓴다 */
export function draftAnswer(args: DraftArgs & { kind: QuestionKind }) {
  const { kind, jobTitle, tone, limit } = args;
  const basis = args.basis ?? "withSpace";
  const co = toDraftCompany(args.company);
  const usesProject = QUESTION_KINDS[kind].usesProject;
  const p = usesProject ? args.project : undefined;
  const p2 = usesProject && args.project2 && args.project2.id !== p?.id ? args.project2 : undefined;
  const role = args.roleKey ? ROLES[args.roleKey] : undefined;
  const prof = args.profile;
  const strength = args.emphasis?.trim() || autoStrength(args.project, args.roleKey);
  const notes = args.notes ?? {};
  const t0 = co.themes[0];
  const need = co.need || t0?.need || (role ? role.keywords.slice(0, 2).join("·") : jobTitle);
  const sentence = (x: string) => (/[.!?]$/.test(x.trim()) ? x.trim() : `${x.trim()}했습니다.`);
  const res = (x: Project) => x.quantitative.join(", ") || x.outcome;
  const tools = (x: Project) => x.tools.slice(0, 4).join(", ");
  /** 사용자가 적은 답: 없으면 〔빈칸〕, 문장으로 적었으면 그대로, 짧은 말이면 틀에 넣는다 */
  const fill = (key: string, label: string, wrap: (x: string) => string, lead?: string) => {
    const v = (notes[key] ?? "").trim();
    if (!v) return wrap(`〔${label}〕`).replace(/'(〔[^〕]+〕)'/g, "$1");
    if (/[.!?]$|(다|요)$/.test(v)) return `${lead ? `${lead} ` : ""}${/[.!?]$/.test(v) ? v : `${v}.`}`;
    return wrap(v);
  };
  // 회사 이야기: 목록에 있는 회사는 채용 테마(사실), 직접 입력한 회사는 '생각합니다'로만
  const companyNeed = co.known && t0
    ? `${co.name}은(는) 지금 ${t0.change}에 집중하고 있고, ${jobTitle} 직무는 ${need} 역량을 필요로 한다고 이해했습니다.`
    : `${co.name}의 ${jobTitle} 직무는 ${need} 역량이 무엇보다 중요하다고 생각합니다.`;
  const contribute = co.known && t0 ? `${t0.change}에 기여하겠습니다.` : `${jobTitle} 직무에서 숫자로 확인되는 성과로 기여하겠습니다.`;
  const resp = role?.responsibilities[0] ? `입사 후에는 ${role.responsibilities[0].text} 같은 업무가 중심이 될 것이라 생각합니다.` : "";
  const kpi = role?.kpis[0] ? `앞으로 ${role.kpis[0].name}처럼 숫자로 확인되는 성과를 꾸준히 끌어올리겠습니다.` : "";
  const t1 = co.known ? co.themes[1] : undefined;
  const certs = prof?.certificates.length ? `업무 역량을 넓히기 위해 ${prof.certificates.slice(0, 3).join(", ")} 등을 취득하며 꾸준히 학습해 왔습니다.` : "";
  const years = prof?.totalYears && prof.currentRole ? `지난 ${Math.floor(prof.totalYears)}년간 ${prof.currentRole}(으)로 일하며 실무의 기반을 다져 왔습니다.` : "";
  const resp2 = role?.responsibilities[1] ? `${role.responsibilities[1].text}에서도 같은 방식으로 성과를 만들겠습니다.` : "";
  const kpi2 = role?.kpis[1] ? `${role.kpis[1].name} 같은 지표도 꾸준히 확인하며 개선하겠습니다.` : "";
  const p2line = p2 ? `또한 '${p2.name}'에서 ${p2.role}을(를) 맡아 ${res(p2)}(이)라는 성과를 내며 같은 강점을 확인했습니다.` : "";
  const skills = prof?.skills.length ? `${prof.skills.slice(0, 4).join(", ")}을(를) 실무에 바로 활용할 수 있습니다.` : "";
  const noProject = "〔대표 경험: 어떤 상황에서 무엇을 했고 결과가 어땠는지〕";

  let secs: Slot[][];
  let single = limit <= 600; // 600자 이하는 한 문단(합격 자소서 1번처럼)
  switch (kind) {
    case "motivation":
      secs = [
        [[0, OPENERS[tone](strength)], [0, p ? `${p.org}에서 진행한 '${p.name}' 프로젝트가 대표적입니다.` : "아직 연결된 프로젝트가 없어 구체 경험을 보완해야 합니다."], [3, p ? `이 프로젝트는 ${p.purpose}을(를) 목표로 했습니다.` : ""]],
        p ? [[0, `당시에는 ${problemOf(p.problem)}가 있었습니다.`], [0, `저는 ${p.role}을(를) 맡아 ${sentence(p.process)}`], [4, p.tools.length ? `이 과정에서 ${tools(p)}을(를) 활용했습니다.` : ""]] : [],
        p ? [[0, `그 결과 ${res(p)}(이)라는 성과를 만들었습니다.`], [1, p.qualitative[0] ? `무엇보다 ${p.qualitative[0]}까지 이뤄 냈다는 점에서 의미가 컸습니다.` : ""], [3, p2line], [4, years]] : [],
        [[0, companyNeed], [2, co.known && co.products.length ? `${co.products.slice(0, 2).join(", ")}처럼 많은 사용자가 쓰는 서비스에서 제 경험을 키우고 싶어 지원했습니다.` : ""], [1, resp], [0, `이 경험을 바탕으로 ${contribute}`], [2, kpi], [3, t1 ? `또한 ${t1.change}에서도 ${t1.need} 역량으로 힘을 보태겠습니다.` : ""], [4, resp2], [5, kpi2], [5, certs]],
      ];
      break;
    case "contribution":
      single = false; // 첫째·둘째는 문단을 나눈다(합격 자소서 2번처럼)
      secs = [
        [[0, companyNeed], [2, resp], [3, years], [0, `저의 두 가지 경험과 능력이 ${jobTitle} 직무에 기여할 수 있다고 자신합니다.`]],
        p ? [[0, `첫째, ${p.org}의 '${p.name}'에서 ${p.role}을(를) 맡아 ${sentence(p.process)}`], [1, `그 결과 ${res(p)}(이)라는 성과를 냈습니다.`], [2, p.qualitative[0] ? `특히 ${p.qualitative[0]}까지 이뤄 냈습니다.` : ""], [4, p.tools.length ? `이 과정에서 ${tools(p)}을(를) 직접 다뤘습니다.` : ""], [0, `입사 후에도 이 경험을 살려 ${need} 업무에서 빠르게 성과를 내겠습니다.`]] : [[0, `첫째, ${noProject}`]],
        [
          [0, p2 ? `둘째, ${p2.org}의 '${p2.name}'에서 ${p2.role}을(를) 맡아 ${sentence(p2.process)}` : "둘째, 〔두 번째 경험이나 역량〕"],
          [1, p2 ? `그 결과 ${res(p2)}(이)라는 성과를 만들었습니다.` : ""], [3, p2?.qualitative[0] ? `아울러 ${p2.qualitative[0]}까지 이뤄 냈습니다.` : ""], [2, kpi], [4, resp2], [5, certs],
          [0, `${co.name}에 입사한 뒤에도 정확한 근거로 방향을 제시하고, 함께 협력하며 공동의 목표에 이바지하는 실무자가 되겠습니다.`],
        ],
      ];
      break;
    case "achievement":
      secs = [
        p ? [[0, `'${p.name}'을(를) 성취 경험으로 꼽고 싶습니다.`], [3, `이 프로젝트는 ${p.purpose}을(를) 목표로 했습니다.`], [0, `당시에는 ${problemOf(p.problem)}가 있었고, 저는 ${p.role}을(를) 맡아 ${sentence(p.process)}`], [0, `그 결과 ${res(p)}(이)라는 성과를 만들었습니다.`], [2, p.qualitative[0] ? `특히 ${p.qualitative[0]}까지 이뤄 내며 좋은 평가를 받았습니다.` : ""], [4, p.tools.length ? `이 과정에서 ${tools(p)}을(를) 활용해 근거를 정리했습니다.` : ""], [3, p2 ? `또한 '${p2.name}'에서도 ${res(p2)}(이)라는 성과를 거두었습니다.` : ""]] : [[0, noProject]],
        [[0, fill("failure", "실패했던 경험: 무엇이 잘 안 됐는지", (x) => `반면 실패 경험으로는, '${x}' 사례가 있습니다.`, "반면 실패 경험도 있습니다.")], [0, fill("lesson", "거기서 배운 점", (x) => `이 경험을 통해 '${x}'을(를) 배웠습니다.`, "이 경험에서 배운 점이 있습니다.")]],
        [[1, "실패는 누구에게나 찾아오지만, 그 뒤에 무엇을 바꾸느냐가 결과를 가른다고 생각합니다."], [3, `${jobTitle} 업무에서도 성과와 아쉬움을 모두 기록하며 더 나은 방법을 찾겠습니다.`], [0, `성취는 다음 목표의 원동력으로, 실패는 성장의 발판으로 삼아 ${co.name}에서도 꾸준히 발전하겠습니다.`]],
      ];
      break;
    case "hardship":
      secs = p
        ? [
            [[0, `가장 어려웠던 일은 ${p.org}에서 '${p.name}'을(를) 진행할 때였습니다.`], [0, `당시에는 ${problemOf(p.problem)}가 있었습니다.`], [2, `${p.purpose}을(를) 해내야 하는 상황이라 쉽게 물러설 수 없었습니다.`]],
            [[0, `저는 ${p.role}을(를) 맡아 ${sentence(p.process)}`], [3, p.tools.length ? `이 과정에서 ${tools(p)}을(를) 활용해 근거를 정리했습니다.` : ""]],
            [[0, `그 결과 ${res(p)}(이)라는 성과를 만들었습니다.`], [1, p.qualitative[0] ? `무엇보다 ${p.qualitative[0]}까지 이뤄 내며 문제를 구조로 푸는 법을 배웠습니다.` : ""], [3, p.qualitative[1] ? `또한 ${p.qualitative[1]}라는 의미도 있었습니다.` : ""]],
            [[2, "어려움은 피할 대상이 아니라 일하는 방식을 다듬을 기회라고 생각합니다."], [3, role?.responsibilities[0] ? `${jobTitle} 업무에서도 ${role.responsibilities[0].text} 과정에서 비슷한 어려움을 만날 수 있다고 생각합니다.` : ""], [4, "문제가 클수록 원인을 잘게 나누고 하나씩 확인하는 것이 가장 빠른 길이라고 믿습니다."], [5, years], [0, `${co.name}에서도 어려운 문제를 만나면 ${strength}(으)로 끝까지 풀어 가겠습니다.`]],
          ]
        : [[[0, "〔가장 어려웠던 상황〕"]], [[0, "〔그 상황을 어떻게 극복했는지〕"]], [[0, `${co.name}에서도 어려운 문제를 만나면 ${strength}(으)로 끝까지 풀어 가겠습니다.`]]];
      break;
    case "personality":
      secs = [
        [[0, `저의 장점은 ${strength}입니다.`], [0, p ? `${p.org}에서 '${p.name}'을(를) 진행하며 ${p.role}을(를) 맡아 ${res(p)}(이)라는 성과를 낸 것이 그 예입니다.` : "〔장점이 드러난 사례〕"], [2, p ? `당시 ${sentence(p.process)}` : ""], [3, p2 ? `'${p2.name}'에서도 ${res(p2)}(이)라는 성과로 같은 강점을 보여 주었습니다.` : ""], [4, years]],
        [[0, fill("weakness", "아직 극복 중인 단점", (x) => `반면 저의 단점은 '${x}'입니다.`, "반면 저에게는 아직 극복 중인 단점이 있습니다.")], [0, "아직 완전히 고쳤다고 말하기는 어렵습니다."]],
        [[0, fill("effort", "고치려고 하는 노력", (x) => `그래서 지금은 '${x}'(으)로 조금씩 고쳐 가고 있습니다.`, "그래서 지금은 이렇게 고쳐 가고 있습니다.")], [2, "스스로의 부족함을 아는 것이 성장의 시작이라고 생각합니다."], [3, "단점을 숨기기보다 드러내고 고쳐 가는 편이 더 빨리 성장하는 길이라고 믿습니다."], [0, `${co.name}에서도 장점은 살리고 단점은 꾸준히 줄여 가겠습니다.`]],
      ];
      break;
    case "growth":
      secs = [
        [[0, fill("background", "자란 환경", (x) => `저는 '${x}' 환경에서 자랐습니다.`, "저의 성장 과정을 먼저 말씀드리겠습니다.")]],
        [[0, fill("event", "가장 큰 영향을 준 사건·인물", (x) => `지금의 저에게 가장 큰 영향을 준 것은 ${x}입니다.`, "지금의 저에게 가장 큰 영향을 준 일이 있습니다.")], [0, fill("change", "그 뒤 달라진 점", (x) => `그 뒤 달라진 점은 '${x}'입니다.`)]],
        [[0, `이 경험은 지금 제가 가장 자신 있는 ${strength}의 바탕이 되었습니다.`], [1, prof?.currentRole ? `${prof.currentRole}(으)로 일하는 지금도 그 태도는 그대로입니다.` : ""], [0, `${co.name}에서도 이 태도로 동료와 함께 성장하겠습니다.`]],
      ];
      break;
    case "book":
      secs = [
        [[0, fill("title", "책 제목·저자", (x) => `제 삶에 가장 큰 영향을 준 책은 ${x}입니다.`)]],
        [[0, fill("point", "기억에 남는 내용", (x) => `가장 기억에 남는 내용은 '${x}'입니다.`, "가장 기억에 남는 내용은 이렇습니다.")]],
        [[0, fill("change", "나에게 준 변화", (x) => `이 책을 읽은 뒤 달라진 점은 '${x}'입니다.`, "이 책을 읽은 뒤 저는 달라졌습니다.")], [1, `이 태도는 ${strength}을(를) 기르는 데에도 큰 힘이 되었습니다.`], [0, `${co.name} ${jobTitle} 업무에서도 이 태도를 이어 가겠습니다.`]],
      ];
      break;
    case "issue":
      secs = [
        [[0, fill("issue", "고른 사회 이슈", (x) => `최근 사회 이슈 중 가장 중요하다고 생각하는 것은 ${x}입니다.`)]],
        [[0, fill("view", "나의 견해", (x) => `저는 이 문제에 대해 '${x}'라고 생각합니다.`, "이 문제에 대한 저의 견해는 이렇습니다.")], [0, fill("reason", "그렇게 생각하는 이유", (x) => `그 이유는 '${x}'이기 때문입니다.`)]],
        [[0, co.known && t0 ? `이 문제는 ${co.name}이(가) 집중하는 ${t0.change}과도 맞닿아 있다고 봅니다.` : `이 문제는 ${jobTitle} 직무와도 맞닿아 있다고 봅니다.`], [0, `${jobTitle} 직무에서도 이 관점을 잊지 않겠습니다.`]],
      ];
      break;
    default: // competency, general (합격 자소서 3번처럼: 대표 경험을 깊게 → 두 번째 근거 → 직무 이해 → 성장·다짐)
      secs = [
        p ? [[0, `${p.org}에서 ${p.role}을(를) 맡아 '${p.name}'을(를) 수행한 경험이 있습니다.`], [0, `당시에는 ${problemOf(p.problem)}가 있었고, 저는 ${sentence(p.process)}`], [0, `그 결과 ${res(p)}(이)라는 성과를 만들었습니다.`], [2, `${p.purpose}(이)라는 목적이 분명했던 만큼, 기획부터 성과 확인까지 전 과정을 책임지는 계기가 되었습니다.`], [3, p.qualitative[0] ? `무엇보다 ${p.qualitative[0]}까지 이뤄 냈다는 점에서 의미가 컸습니다.` : ""], [4, p.tools.length ? `이 과정에서 ${tools(p)}을(를) 직접 다루며 실무 감각을 쌓았습니다.` : ""]] : [[0, noProject]],
        p2 ? [[2, `또한 ${p2.org}의 '${p2.name}'에서 ${p2.role}을(를) 맡아 ${sentence(p2.process)}`], [3, `그 결과 ${res(p2)}(이)라는 성과를 냈습니다.`]] : [],
        [[3, `${need} 역량은 결국 근거로 상대를 설득하는 힘에서 나온다고 생각합니다.`], [0, `이러한 경험을 바탕으로 ${jobTitle} 직무에 필요한 ${need} 역량을 갖추었다고 자신합니다.`], [2, resp], [3, kpi], [4, resp2]],
        [[2, years], [1, certs], [3, skills], [4, "주어진 자리에서 더 큰 가치를 내기 위해 노력해 온 시간이 저의 성장 가능성을 보여 준다고 믿습니다."], [0, `지금까지 그래왔듯이 입사한 뒤에도 주어진 업무에서 성과를 내고, 안주하지 않고 성장하는 ${co.name}의 일원이 되겠습니다.`]],
      ];
  }
  // 소제목을 넣으면 문단마다 20자 남짓이 더 들어가니 그만큼 남겨 둔다
  const reserve = args.headlines ? (single ? 1 : Math.ceil(limit / 350) + 1) * 22 : 0;
  const paragraphs = fillSections(secs.filter((s) => s.length), limit - reserve, basis);
  return finish(paragraphs, { limit, basis, tone, headlines: args.headlines, seed: args.seed, single, keep: kind === "contribution" });
}

/** 경험의 '문제' 메모를 '~ 문제' 앞에 자연스럽게 붙는 꼴로: '반복됨'→'반복되는 문제', '72%'→'72%라는 문제' */
export function problemOf(raw: string): string {
  const t = raw.trim().replace(/[.。]$/, "");
  const ends: [RegExp, string][] = [[/됨$/, "되는"], [/함$/, "하는"], [/움$/, "운"], [/침$/, "치는"], [/림$/, "린"], [/음$/, "은"]];
  for (const [re, to] of ends) if (re.test(t)) return `${t.replace(re, to)} 문제`;
  if (/[0-9%]$|건$|소요$|명$/.test(t)) return `${t}(이)라는 문제`;
  return `${t} 문제`;
}

/* ── 조사 바로잡기: '을(를)' '은(는)' 같은 표시를 앞 글자 받침에 맞춰 하나로 ── */
const DIGIT_BATCHIM = "0136780"; // 영 일 삼 육 칠 팔 (0=영)
/** 받침이 있으면 true, ㄹ 받침이면 'ㄹ', 알 수 없으면 null */
function batchimOf(ch: string): boolean | "ㄹ" | null {
  const c = ch.charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) { const jong = (c - 0xac00) % 28; return jong === 0 ? false : jong === 8 ? "ㄹ" : true; }
  if (/[0-9]/.test(ch)) return ch === "1" || ch === "7" || ch === "8" ? "ㄹ" : DIGIT_BATCHIM.includes(ch);
  if (/[lL]/.test(ch)) return "ㄹ";
  if (/[mnMN]/.test(ch)) return true;
  if (/[A-Za-z%]/.test(ch)) return false;
  return null;
}
const JOSA: Record<string, [string, string, string?]> = { "을(를)": ["을", "를"], "은(는)": ["은", "는"], "이(가)": ["이", "가"], "과(와)": ["과", "와"], "(으)로": ["으로", "로", "로"], "(이)라는": ["이라는", "라는"], "(이)라고": ["이라고", "라고"] };
export function fixJosa(text: string): string {
  return text.replace(/(을\(를\)|은\(는\)|이\(가\)|과\(와\)|\(으\)로|\(이\)라는|\(이\)라고)/g, (m, _g, off: number) => {
    // 따옴표·괄호·공백은 건너뛰고 앞 글자를 본다
    let i = off - 1;
    while (i >= 0 && /['’"”』」〕)\]\s]/.test(text[i])) i--;
    const b = i >= 0 ? batchimOf(text[i]) : null;
    if (b === null) return m;
    const [yes, no, rieul] = JOSA[m];
    return b === "ㄹ" ? (rieul ?? yes) : b ? yes : no;
  });
}

/** 문체 → 중복 문장 빼기 → 글자 수에 맞추기 → 문단 나누기 → (원하면) 문단마다 소제목, 그래도 넘치면 다시 맞추기 */
function finish(paragraphs: string[], o: { limit: number; basis: Basis; tone: Tone; headlines?: boolean; seed?: number; single?: boolean; keep?: boolean }) {
  const toned = fixJosa(changeTone(paragraphs.join("\n\n"), o.tone));
  const clean = removeSentences(toned, reviewCoverLetter(toned, []).duplicates);
  const fitted = fitLength(clean, o.limit, o.basis);
  const ps = paragraphsOf(fitted);
  const body = o.single ? ps.join(" ") : o.keep ? ps.join("\n\n") : regroup(ps, o.limit);
  return o.headlines ? setParagraphHeadlines(body, true, { limit: o.limit, basis: o.basis, seed: o.seed }) : body;
}

/** 소제목 기본 조건: 문단 내용으로 소재를 고르고, 진중하고 은유적인 문구 */
export const HEADLINE_DEFAULTS = { exclude: [] as string[], mood: "담백하고 단단한", lang: "ko" as const, useQuote: false, styles: ["진중함", "은유적"] as ("진중함" | "은유적")[] };

/**
 * 문단마다 소제목을 넣거나(on) 모두 뺀다(off). 넣을 때는 소제목이 없는 문단에만 추천 문구를 넣고,
 * 소제목 줄까지 세어 글자 수를 넘으면 본문 문장을 줄인다.
 */
export function setParagraphHeadlines(text: string, on: boolean, o: { limit: number; basis?: Basis; seed?: number }) {
  if (!on) return joinParagraphs(splitParagraphs(text).map((x) => ({ ...x, headline: "" })));
  const cands = paragraphHeadlines(text, { ...HEADLINE_DEFAULTS, seed: o.seed ?? 1 });
  let out = text;
  splitParagraphs(text).forEach((x, i) => { if (!x.headline && cands[i]?.[0]) out = applyHeadlineAt(out, i, cands[i][0].text); });
  return fitLength(out, o.limit, o.basis);
}

/**
 * 짧은 덩어리를 합쳐 문단을 정한다(앞에서부터 차례로). 기준 길이는 글자 수 한도에 따라 달라진다.
 * - 지금 문단이 기준보다 짧거나, 다음 덩어리가 아주 짧으면(한 줄짜리 문단 방지) 이어 붙이고, 아니면 새 문단.
 * - 마지막 덩어리(마무리·다짐)는 따로 둔다. 그래서 최소 2문단.
 */
function regroup(ps: string[], limit: number): string {
  if (ps.length < 3) return ps.join("\n\n");
  const min = Math.min(350, Math.max(150, Math.round(limit * 0.3)));
  const small = Math.min(120, Math.max(60, Math.round(limit * 0.12)));
  const last = ps[ps.length - 1];
  const out: string[] = [];
  for (const unit of ps.slice(0, -1)) {
    const cur = out[out.length - 1];
    if (cur !== undefined && (cur.length < min || unit.length < small)) out[out.length - 1] = `${cur} ${unit}`;
    else out.push(unit);
  }
  return [...out, last].join("\n\n");
}

const SENT_SPLIT = /(?<=[.!?다])\s+/;
/** 문단(빈 줄로 나눈 덩어리) 목록 */
export function paragraphsOf(text: string) {
  return text.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
}

/** 글자 수에 맞게 문장을 뺀다. 문단 나눔과 문단 맨 위 [소제목] 줄은 그대로 둔다 */
export function fitLength(text: string, limit: number, basis: Basis = "withSpace") {
  if (lengthOf(text, basis) <= limit) return text;
  const paras = paragraphsOf(text).map((para) => {
    const head = para.match(/^\[[^\]\n]{1,80}\]\n/)?.[0] ?? "";
    return { head, sents: para.slice(head.length).split(SENT_SPLIT).filter(Boolean) };
  });
  const render = (ps: typeof paras) => ps.filter((x) => x.sents.length).map((x) => x.head + x.sents.join(" ")).join("\n\n");
  // 빼는 순서: 가운데 문단(문장이 많은 문단의 마지막 문장) → 첫 문단 → 마지막 문단은 마무리 문장을 남기고 앞 문장부터.
  // 문단마다 한 문장은 남긴다. 그래도 넘으면 뒤 문단부터 통째로 뺀다.
  while (lengthOf(render(paras), basis) > limit) {
    const n = paras.length;
    const middle = paras.slice(1, -1).reduce<(typeof paras)[number] | undefined>((a, x) => (x.sents.length > 1 && (!a || x.sents.length >= a.sents.length) ? x : a), undefined);
    if (middle) { middle.sents.pop(); continue; }
    if (n > 1 && paras[0].sents.length > 1) { paras[0].sents.pop(); continue; }
    // 소제목 줄만 있는 문단을 빼고 본문이 한 문단이면 뒤 문장부터 뺀다
    const headOnly = n > 1 && paras.slice(0, -1).every((x) => x.sents.length === 1 && /^\[[^\]]+\]$/.test(x.sents[0]));
    if (paras[n - 1].sents.length > 1) { if (headOnly) paras[n - 1].sents.pop(); else paras[n - 1].sents.shift(); continue; }
    const last = [...paras].reverse().find((x) => x.sents.length);
    if (!last) break;
    last.sents.pop();
  }
  return render(paras) || text.slice(0, limit);
}

/** 중복 문장을 지우고, 문단 나눔은 남긴다 */
export function removeSentences(text: string, sentences: string[]) {
  let t = text;
  sentences.forEach((s) => (t = t.replace(s, "")));
  return paragraphsOf(t.replace(/[ \t]{2,}/g, " ").split("\n").map((l) => l.trim()).join("\n")).join("\n\n");
}

export function reviewCoverLetter(text: string, keywords: string[]) {
  const sents = text.split(SENT_SPLIT).filter(Boolean);
  const dup: string[] = [];
  // 거의 같은 문장만 중복으로 본다: 공백을 뺀 문장의 앞 60%(최소 20자)가 다른 문장에 그대로 들어 있을 때
  sents.forEach((s, i) => sents.slice(i + 1).forEach((t) => { const k = s.replace(/\s/g, ""); const a = k.slice(0, Math.max(20, Math.round(k.length * 0.6))); if (k.length >= 20 && t.replace(/\s/g, "").includes(a)) dup.push(s); }));
  const leaps = sents.filter((s) => /(따라서|그러므로|결국|당연히)/.test(s) && !/(결과|때문|근거|수치|%)/.test(s));
  const hype = findHype(text);
  const hits = keywords.filter((k) => text.includes(k));
  return {
    duplicates: [...new Set(dup)],
    leaps,
    hype,
    relevance: { hits, missing: keywords.filter((k) => !hits.includes(k)), score: keywords.length ? Math.round((hits.length / keywords.length) * 100) : 0 },
  };
}

export function changeTone(text: string, tone: Tone) {
  if (tone === "간결한") return text.replace(/무엇보다 /g, "").replace(/\s*(\(이\)|이)?라는 성과를 만들었습니다/g, "의 성과를 냈습니다").replace(/늘 기다려 왔습니다/g, "준비했습니다");
  if (tone === "논리적인") return text.replace(/소중히 여겨 온 것은/g, "핵심 원칙은").replace(/의미가 컸습니다/g, "재현 가능한 방법을 남겼습니다");
  if (tone === "열정적인") return text.replace(/기여하겠습니다/g, "가장 먼저 움직이며 기여하겠습니다");
  return text;
}
