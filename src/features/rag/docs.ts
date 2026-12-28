/**
 * 내 자료 RAG(backend/app/career_rag.py)에 보낼 글 만들기.
 * 프로젝트는 이 브라우저에만 있어서, 물어볼 때마다 필요한 글만 골라 서버로 보낸다. 서버는 저장하지 않는다.
 * 줄 하나가 문단 하나가 되고, 답의 출처도 줄 단위로 돌아온다.
 */
import type { CareerProfile, JobVersion, Project } from "@/types";
import type { UserData } from "@/stores/data";
import { knownYears } from "@/features/career-years";
import { linesOf } from "@/features/project-format";
import { withoutPersonal } from "@/features/career-intro";
import type { ChatContext } from "@/features/ai-chat";
import { COMPANIES } from "@/mocks/companies";
import { dartSummary, eokText, pctText, ratios } from "@/features/dart/data";
import { JOBS } from "@/mocks/jobs";
import { latestVersion } from "@/features/agent/engine";
import { dday } from "@/lib/utils";

export type DocKind = "경력" | "프로필" | "공고" | "기업" | "지원 현황" | "지원서";
export interface RagDoc { id: string; kind: DocKind; title: string; text: string; pin?: boolean }

/** 서버가 받는 글자 수(6만 자)보다 조금 적게 보낸다 */
const MAX_TEXT = 55_000;
/** 빈칸과 '-'만 적힌 칸은 자료가 아니다 */
const real = (text?: string | null): text is string => !!text && /[^\s\-.]/.test(text);
const line = (name: string, value?: string | string[] | null) => {
  const text = Array.isArray(value) ? value.filter(real).join(", ") : value;
  return real(text) ? `${name}: ${text.trim().replace(/\s*\n\s*/g, " ")}` : "";
};
const doc = (id: string, kind: DocKind, title: string, lines: string[], max = 1600): RagDoc => ({
  id: id.replace(/[^\w.:-]/g, "_").slice(0, 80), kind, title: title.slice(0, 200), text: lines.filter(Boolean).join("\n").slice(0, max),
});

export const projectDoc = (p: Project, max?: number): RagDoc => doc(p.id, "경력", p.name, [
  line("기간·소속", [[p.period.start, p.period.end].filter(Boolean).join(" ~ "), p.org].filter(Boolean).join(" · ")),
  line("배경", [p.purpose, p.problem].filter(real).join(". ")),
  line("한 일", p.process),
  line("핵심성과", [...linesOf(p.outcome), ...p.quantitative].filter(real).join(" / ")),
  line("담당 역할", p.roles?.length ? p.roles.map((r) => (r.kind ? `${r.text}(${r.kind})` : r.text)) : real(p.role) ? p.role : "적혀 있지 않음"),
  line("그 밖의 성과", p.qualitative),
  line("도구", p.tools),
  line("업무 지식", p.knowledge),
], max);
/** 여러 프로젝트를 한 번에. 서버가 한 번에 6만 자까지 받으므로 프로젝트가 적을수록 자세히 보낸다 */
export const projectDocs = (projects: Project[]): RagDoc[] => projects.map((p) => projectDoc(p, Math.min(3000, Math.floor(54_000 / projects.length))));

export const profileDoc = (p: CareerProfile): RagDoc => doc("profile", "프로필", "내 프로필", [
  line("총 경력", knownYears(p) === null ? "적혀 있지 않음" : `${knownYears(p)}년`),
  line("지금 하는 일", [p.currentCompany, p.currentRole].filter(Boolean).join(" · ")),
  line("희망 직무", p.desiredRoles),
  line("보유 기술", p.skills),
  line("자격증", p.certificates.length ? p.certificates : "등록한 자격증 없음"),
  line("어학", p.languages.length ? p.languages : "등록한 어학 성적 없음"),
  line("수상·교육", p.awards),
  line("학력", p.education),
  line("교육 과정", p.learned),
  line("다닌 회사", p.work),
  line("강점", p.strengths),
  line("활동", p.activities),
], 2600);

/** 적용한 프로젝트 + 프로필 */
export function careerDocs(projects: Project[], profile: CareerProfile): RagDoc[] {
  return [...projectDocs(projects.filter((p) => !p.archived).slice(0, 35)).filter((d) => d.text), profileDoc(profile)];
}

const companyName = (id?: string) => COMPANIES.find((c) => c.id === id)?.name ?? "";

export function jobDoc(jobId: string, data: Pick<UserData, "jobVersions" | "knownVersions">, pin = false): RagDoc | null {
  const job = JOBS.find((j) => j.id === jobId);
  if (!job) return null;
  const v: JobVersion = latestVersion(data, jobId) ?? job.versions[job.versions.length - 1];
  return { ...doc(`job:${jobId}`, "공고", `${companyName(job.companyId)} · ${v.title} (가상 공고)`, [
    line("마감", `${v.deadline.slice(0, 10)} (${dday(v.deadline)})`),
    line("근무", `${job.location} · ${job.remote} · ${job.segment}${job.careerMin ? ` ${job.careerMin}년 이상` : ""}`),
    ...v.responsibilities.map((t) => line("주요 업무", t)),
    ...v.required.map((r) => line("필수 요건", r.text)),
    ...v.preferred.map((r) => line("우대 사항", r.text)),
    line("제출 서류", v.documents ?? "공고에 표기 없음"),
    line(`바뀐 점(v${v.version})`, v.changeNote),
  ], 2400), pin };
}

export function companyDoc(companyId: string, pin = false): RagDoc | null {
  const co = COMPANIES.find((c) => c.id === companyId);
  if (!co) return null;
  const dart = dartSummary(co.id);
  const now = dart?.years.at(-1), r = now && ratios(now, dart?.years.at(-2));
  return { ...doc(`company:${co.id}`, "기업", `${co.name} (실적 DART · 해석 예시)`, [
    line("소개", dart?.summary || co.summary),
    line("제품·서비스", dart?.products ?? co.products),
    now && r ? line(`${now.year}년 실적(금융감독원 DART 연결 재무제표)`, `매출 ${eokText(now.revenue)}원, 전년 대비 ${pctText(r.growth, 1, true)}, 영업이익 ${eokText(now.operatingIncome)}원, 영업이익률 ${pctText(r.opMargin)}, 부채비율 ${pctText(r.debtRatio, 0)}`) : "",
    ...co.hiringThemes.map((h) => line("채용 배경(모의 데이터에서 추론)", `${h.change} → ${h.need}. 지원 전략: ${h.strategy} (${h.source})`)),
    line("강점(모의 데이터)", co.moat), line("위험(모의 데이터)", co.risks), line("전략(모의 데이터)", co.strategy),
  ], 3000), pin };
}

/** 지원 현황 · 일정 · 승인 대기. 화면에 저장된 것만 옮긴다. */
export function statusDoc(d: UserData): RagDoc {
  const jobName = (id: string) => { const j = JOBS.find((x) => x.id === id); return j ? `${companyName(j.companyId)} ${j.title}` : id; };
  return doc("status", "지원 현황", "내 지원 현황과 일정", [
    ...d.applications.slice(0, 15).map((a) => line("지원", `${a.posting ? `${a.posting.company} ${a.posting.title}` : jobName(a.jobId)} · ${a.stage}${a.deadline ? ` · 마감 ${a.deadline.slice(0, 10)}` : ""}${a.notes ? ` · 메모: ${a.notes}` : ""}`)),
    ...d.approvals.filter((a) => a.status === "대기").slice(0, 8).map((a) => line("승인 대기", `${a.title} — ${a.change}`)),
    ...d.calendar.slice().sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10).map((c) => line("일정", `${c.date.slice(0, 10)}${c.time ? ` ${c.time}` : ""} ${c.title}`)),
    line("관심 공고", d.favoriteJobs.map(jobName)),
  ], 3000);
}

const plain = (html: string) => html.replace(/<\/(p|li|h\d|div)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

/** 지금 화면에서 열어 둔 공고 */
function openJobId(ctx: ChatContext, path: string, query: string): string | undefined {
  const asked = new URLSearchParams(query).get("job");
  return (asked && JOBS.some((j) => j.id === asked) ? asked : undefined) ?? (path.startsWith("/studio") ? undefined : ctx.jobId);
}

/** 질문에 필요한 글 고르기: 내 경험 전부 + 지금 보는 화면의 공고·기업 + 질문에 나온 회사와 경력기술서. 경력 질문은 어느 화면에서나 답한다 */
export function askDocs(question: string, ctx: ChatContext, d: UserData, path: string, query = ""): RagDoc[] {
  const docs = new Map<string, RagDoc>();
  const add = (x: RagDoc | null) => { if (x?.text && !docs.has(x.id)) docs.set(x.id, x); };
  const q = question.toLowerCase().replace(/\s+/g, "");
  const named = COMPANIES.filter((c) => [c.name, c.nameEn, c.name.replace(/전자$|자동차$|하이닉스$|의민족$/, "")].some((n) => n.length >= 2 && q.includes(n.toLowerCase().replace(/\s+/g, ""))));

  const jobId = openJobId(ctx, path, query);
  if (jobId) add(jobDoc(jobId, d, true));
  if (path.startsWith("/jobs/analyze")) {
    const last = [...(d.jobHistory ?? [])].filter((r) => r.kind === "custom" && r.text && !r.brief).sort((a, b) => b.at.localeCompare(a.at))[0];
    if (last) add({ ...doc(`pasted:${last.id}`, "공고", `${last.companyName} · ${last.title} (직접 붙여 넣은 공고)`, [last.text!], 5000), pin: true });
  }
  if (ctx.companyId && !path.startsWith("/studio")) add(companyDoc(ctx.companyId, true));
  careerDocs(d.projects, d.profile).forEach(add);
  if (path.startsWith("/studio/resume") || ctx.kind === "document" || /경력\s?기술서|이력서|지원서/.test(question)) {
    const params = new URLSearchParams(query);
    const mine = d.resumes.filter((r) => r.kind === "경력기술서");
    const companyOf = (jobId?: string) => JOBS.find((j) => j.id === jobId)?.companyId;
    const open = mine.find((r) => r.id === params.get("doc")) ?? mine.find((r) => named.some((c) => c.id === companyOf(r.jobId))) ?? mine.find((r) => r.jobId) ?? mine[0];
    if (open) add({ ...doc("resume", "지원서", `지금 쓰는 지원서: ${open.title}`, plain(withoutPersonal(open.html)), 5000), pin: true });
  }
  for (const c of named.slice(0, 2)) {
    add(companyDoc(c.id));
    JOBS.filter((j) => j.companyId === c.id).slice(0, 5).forEach((j) => add(jobDoc(j.id, d, true))); // 이름을 댄 회사의 공고는 모두 보여 준다
  }
  if (/공고|요건|자격|우대|마감|지원|면접|서류|일정|합격/.test(question)) {
    add(statusDoc(d));
    if (!named.length) [...d.applications.map((a) => a.jobId), ...d.favoriteJobs].slice(0, 6).forEach((id) => add(jobDoc(id, d)));
  }
  return trim([...docs.values()]);
}

/** 너무 길면 뒤쪽(덜 중요한) 글부터 뺀다. 지금 보는 화면의 글은 남긴다. */
export function trim(docs: RagDoc[], max = MAX_TEXT): RagDoc[] {
  const kept = [...docs];
  let size = kept.reduce((n, d) => n + d.text.length, 0);
  for (let i = kept.length - 1; i >= 0 && size > max; i--) if (!kept[i].pin) { size -= kept[i].text.length; kept.splice(i, 1); }
  return kept;
}

/** 출처를 눌렀을 때 갈 화면 */
export function docHref(id: string, kind: DocKind): string {
  const key = id.slice(id.indexOf(":") + 1);
  switch (kind) {
    case "공고": return id.startsWith("job:") ? `/jobs/${key}` : "/jobs/history";
    case "기업": return `/companies/${key}`;
    case "프로필": return "/career/profile";
    case "지원 현황": return "/applications";
    case "지원서": return "/studio/resume";
    default: return "/career/experience";
  }
}
