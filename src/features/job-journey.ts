/**
 * 공고 하나로 이어지는 흐름 (공고 분석 → 기업 분석 → 지원서 작성 → AI 면접 → 지원 관리).
 * 화면을 옮겨 다녀도 같은 공고를 기억하도록 주소에 ?job=공고id 를 싣고, 이 파일이 그 공고로 필요한 맥락을 모은다.
 * 모든 문장은 공고·기업·공시·내 프로젝트·내 지원서에 실제로 있는 값으로만 만든다.
 */
import type { Company, Disclosure, InterviewQuestion, JobAnalysis, JobPosting, JobVersion, MatchResult, Project } from "@/types";
import type { UserData } from "@/stores/data";
import { COMPANIES } from "@/mocks/companies";
import { DISCLOSURES } from "@/mocks/disclosures";
import { currentVersion, JOBS } from "@/mocks/jobs";
import { latestVersion } from "@/features/agent/engine";
import { coverLetterForJob, coverLetterHref } from "@/features/cover-letter";
import { analyzeVersion, matchJob } from "@/features/analysis";

export interface Journey {
  job: JobPosting;
  version: JobVersion;
  company: Company;
  analysis: JobAnalysis;
  match: MatchResult;
  disclosure?: Disclosure;
  competitors: Company[];
  topProject?: Project;
  businessProject?: Project;
  projectDocument?: { id: string; name: string };
  coverLetter?: UserData["coverLetters"][number];
  resume?: UserData["resumes"][number];
  hasDocs: boolean;
}

/** 공고 id로 흐름 맥락을 모은다. 없는 공고면 undefined */
export function journeyFor(d: UserData, jobId: string | null | undefined): Journey | undefined {
  if (!jobId) return undefined;
  const job = JOBS.find((j) => j.id === jobId);
  if (!job) return undefined;
  const company = COMPANIES.find((c) => c.id === job.companyId);
  if (!company) return undefined;
  const version = latestVersion(d, job.id) ?? currentVersion(job);
  const analysis = analyzeVersion(job.roleKey, version, company.name, version.title);
  const match = matchJob({ jobId: job.id, userId: d.userId, roleKey: job.roleKey, version, projects: d.projects, profile: d.profile });
  const disclosure = DISCLOSURES.filter((x) => x.companyId === company.id).sort((a, b) => b.date.localeCompare(a.date))[0];
  const competitors = COMPANIES.filter((c) => company.competitors.includes(c.id));
  const coverLetter = coverLetterForJob(d.coverLetters, job);
  const resume = d.resumes.find((r) => r.jobId === job.id);
  const evidenceProject = (skill: string) => {
    const req = match.required.find((row) => row.req.competencies.some((key) => key === skill));
    return d.projects.find((p) => p.id === req?.evidence[0]?.projectId && p.userId === d.userId && !p.archived);
  };
  const featured = job.id === "lg-tvod" ? evidenceProject("sql") : job.id === "samsung-gbs" ? evidenceProject("research") : undefined;
  const topProject = featured ?? match.topProjects[0]?.project;
  const businessProject = job.id === "samsung-gbs" ? evidenceProject("finance") : topProject;
  const projectDocument = d.documents?.find((doc) => doc.userId === d.userId && doc.inUse && topProject?.evidence.includes(doc.id));
  return { job, version, company, analysis, match, disclosure, competitors, topProject, businessProject, projectDocument, coverLetter, resume, hasDocs: !!(coverLetter || resume) };
}

/** 이 공고에 맞는 공고 id: 주소 → 없으면 이 기업의 첫 공고 (기업 화면에서 기준 공고가 없을 때만 쓴다) */
export const jobQuery = (j: Pick<JobPosting, "id">) => `job=${encodeURIComponent(j.id)}`;

export interface CompanyUse { what: string; use: string; example: string; href: string }

/** 기업 분석 결과 → 지원에 쓰는 법 (기업 화면 표). 예시는 이 기업·이 공고·내 프로젝트의 실제 값 */
export function companyUses(j: Journey): CompanyUse[] {
  const { company: c, version: v, analysis: a, disclosure, competitors, topProject, job } = j;
  const q = jobQuery(job);
  const theme0 = c.hiringThemes[0];
  const theme1 = c.hiringThemes[1] ?? c.hiringThemes[0];
  return [
    {
      what: "최근 사업 전략", use: "지원동기 작성",
      example: theme0 ? `'${theme0.change}' 때문에 '${theme0.need}' 인력이 필요해졌어요. 지원동기를 이 변화에서 내가 할 수 있는 일로 시작해요.` : `${c.strategy[0] ?? "사업 방향"}을 지원동기의 출발점으로 써요.`,
      href: `/studio/cover-letter?company=${c.id}&${q}`,
    },
    {
      what: "신규 사업 진출", use: "입사 후 포부 작성",
      example: `${c.strategy.find((s) => /신규|확대|진출|전환/.test(s)) ?? theme1?.change ?? "새로 여는 사업"} — 입사 3년 차에 맡고 싶은 일로 연결해요.`,
      href: `/studio/cover-letter?company=${c.id}&${q}`,
    },
    {
      what: "최근 공시", use: "기업 관련 예상 면접 질문",
      example: disclosure ? `'${disclosure.title}'(${disclosure.date.slice(0, 10)}) — ${disclosure.interviewPoints[0] ?? disclosure.jobRelevance}` : "최근 공시가 없어요. 사업보고서의 사업 전략으로 대신 준비해요.",
      href: `/companies/${c.id}/disclosures?${q}`,
    },
    {
      what: "채용 직무의 요구 역량", use: "내 프로젝트 경험과 연결",
      example: `${a.competencies.slice(0, 2).map((x) => x.label).join("·")} 요건 → ${topProject ? `'${topProject.name}'` : "내 경험의 경험"}${j.match.requiredTotal ? ` (필수요건 ${j.match.requiredTotal}개 중 ${j.match.requiredMet}개 근거)` : ""}`,
      href: `/jobs/${job.id}?tab=match`,
    },
    {
      what: "경쟁사 분석", use: "산업 이해도와 면접 답변 준비",
      example: competitors.length ? `${competitors.slice(0, 2).map((x) => x.name).join("·")}와 비교해 ${c.name}의 ${v.title} 직무가 다른 점을 한 문장으로 정리해요.` : `같은 산업의 다른 기업과 ${c.name}의 차이를 한 문장으로 정리해요.`,
      href: `/companies/${c.id}?tab=comp&${q}`,
    },
  ];
}

export type QuestionSource = "공고 기반" | "기업 전략 기반" | "자기소개서 기반" | "프로젝트 기반" | "경력기술서 꼬리 질문";
export type TailoredQuestion = InterviewQuestion & { source: QuestionSource };

const firstSentence = (t: string) => t.replace(/^\s*\[[^\]]*\]\s*/, "").split(/(?<=[.!?다])\s+/)[0]?.trim() ?? "";

/** 이 공고·이 기업·내 지원서·내 프로젝트로 만든 맞춤 면접 질문 5개 */
export function tailoredQuestions(j: Journey): TailoredQuestion[] {
  const { company: c, version: v, analysis: a, topProject: p, coverLetter, disclosure } = j;
  const base = { interviewer: "20년 차 팀장" as const, companyId: c.id, roleKey: j.job.roleKey, avoid: ["근거 없는 수치", "회사 칭찬만 하기"], difficulty: 2 as const };
  const r0 = a.responsibilities[0];
  const theme = c.hiringThemes[0];
  // 자소서 첫 문장: 끝 문장부호는 떼고, 길면 잘라서 '…'를 붙인다
  const clFull = coverLetter ? firstSentence(coverLetter.text).replace(/[.!?。]+$/, "") : "";
  const cl = clFull.length > 60 ? `${clFull.slice(0, 60).trimEnd()}…` : clFull;
  const metric = p?.quantitative[0];
  const resumeHref = j.resume && withJob(`/studio/resume?doc=${encodeURIComponent(j.resume.id)}&mode=edit`, j.job.id);
  const statedInResume = !!(p && metric && j.resume?.html.includes(p.name) && j.resume.html.includes(metric));
  const projectHref = p && `/career/experience?open=${encodeURIComponent(p.id)}#project-archive`;
  const projectBasis = p ? [{ kind: "개인 경력기술서" as const, text: `내 경험 · ${p.name}`, href: projectHref },
    ...(j.projectDocument ? [{ kind: "개인 경력기술서" as const, text: j.projectDocument.name, href: `/career/experience?open=${encodeURIComponent(p.id)}&doc=${encodeURIComponent(j.projectDocument.id)}#career-materials` }] : [])] : [];
  return [
    {
      ...base, id: `tq-job-${j.job.id}`, source: "공고 기반", type: "직무",
      question: `'${r0?.text ?? v.title}' 업무를 맡으면 첫 3개월 동안 무엇부터 하시겠어요?`,
      intent: "직무 이해도와 실행 순서", basis: [{ kind: "채용공고", text: `${v.title} · 예시 공고 v${v.version} · ${r0?.text ?? "주요 업무"}`, href: `/jobs/${j.job.id}?instant=1&tab=tasks` }],
      followUps: ["그 순서를 정한 기준은 무엇인가요?", "성과는 어떤 지표로 확인하시겠어요?"],
      keywords: [r0?.text ?? "", ...a.competencies.slice(0, 2).map((x) => x.label)].filter(Boolean),
    },
    {
      ...base, id: `tq-co-${j.job.id}`, source: "기업 전략 기반", type: "기업 분석",
      question: theme ? `${c.name}가 '${theme.change}'에 집중하는 지금, ${v.title} 담당자는 어떤 역할을 해야 할까요?` : `${c.name}의 다음 성장 축은 무엇이고, 그 안에서 ${v.title}의 역할은 무엇일까요?`,
      intent: "기업 사업 방향 이해", basis: [{ kind: "기업 사업 방향", text: theme ? `${theme.change} → ${theme.need} (기업 분석 예시)` : c.strategy[0] ?? "", href: withJob(`/companies/${c.id}?tab=strategy`, j.job.id) }, ...(disclosure ? [{ kind: "기업 사업 방향" as const, text: `가상 공시 · ${disclosure.title} · ${disclosure.date.slice(0, 10)}`, href: withJob(`/companies/${c.id}/disclosures?id=${disclosure.id}`, j.job.id) }] : []), ...(j.businessProject ? [{ kind: "개인 경력기술서" as const, text: `답변에 활용할 경험 · ${j.businessProject.name}`, href: `/career/experience?open=${encodeURIComponent(j.businessProject.id)}#project-archive` }] : [])],
      projectId: j.businessProject?.id,
      followUps: [disclosure ? `최근 '${disclosure.title}'은 그 전략과 어떻게 이어진다고 보나요?` : "경쟁사와 비교하면 어떤 점이 다른가요?", "그 판단의 근거는 어디서 얻었나요?"],
      keywords: [theme?.change ?? "", theme?.need ?? "", c.name].filter(Boolean),
    },
    {
      ...base, id: `tq-cl-${j.job.id}`, source: "자기소개서 기반", type: "인성",
      question: cl ? `자기소개서에 '${cl}'라고 쓰셨는데, 그 생각을 하게 된 구체적인 순간을 말씀해 주세요.` : `${c.name}에 지원한 이유를 최근 회사의 변화와 연결해 1분 안에 말씀해 주세요.`,
      intent: cl ? "자기소개서 내용의 진정성" : "지원 동기의 구체성", basis: [{ kind: "개인 경력기술서", text: cl ? `작성한 자기소개서 · ${cl}` : "자기소개서 미작성 · 지원 동기 기본 질문", href: coverLetter ? coverLetterHref(coverLetter) : undefined }],
      followUps: ["그 경험이 이 직무에서 어떻게 쓰일까요?", "다시 한다면 무엇을 다르게 하시겠어요?"],
      keywords: ["지원", "경험", c.name],
    },
    {
      ...base, id: `tq-pj-${j.job.id}`, source: "프로젝트 기반", type: "경력", projectId: p?.id,
      question: p ? `'${p.name}'에서 본인이 맡은 역할과 결과를 숫자로 설명해 주세요.` : "가장 자신 있는 프로젝트에서 맡은 역할과 결과를 숫자로 설명해 주세요.",
      intent: "역할 명확성과 정량 성과", basis: projectBasis,
      followUps: ["가장 어려웠던 의사결정은 무엇이었나요?", "그 결과를 이 직무에 어떻게 옮길 수 있을까요?"],
      keywords: [...(p?.tools.slice(0, 2) ?? []), "역할", "결과"],
    },
    {
      ...base, id: `tq-rs-${j.job.id}`, source: "경력기술서 꼬리 질문", type: "압박", projectId: p?.id, difficulty: 3,
      question: metric ? `${statedInResume ? "경력기술서" : "내 경험"}에 기록된 '${metric}'는 본인 기여만으로 만든 결과라고 볼 수 있나요? 근거를 말씀해 주세요.` : "경력기술서의 대표 성과는 본인 기여라고 볼 수 있는 근거가 무엇인가요?",
      intent: "성과 기여도 검증", basis: [{ kind: "개인 경력기술서", text: metric ? `대표 성과 · ${metric}` : "대표 성과 자료 미등록", href: statedInResume ? resumeHref : projectHref }],
      followUps: ["팀의 기여와 본인의 기여를 나눠서 말해 주세요.", "그 수치는 어떻게 측정했나요?"],
      keywords: ["기여", "근거", "측정"],
    },
  ];
}

/** 주소의 공고 맥락을 다음 화면 주소에 그대로 싣는다 */
export function withJob(href: string, jobId?: string | null) {
  if (!jobId) return href;
  return href + (href.includes("?") ? "&" : "?") + `job=${encodeURIComponent(jobId)}`;
}
