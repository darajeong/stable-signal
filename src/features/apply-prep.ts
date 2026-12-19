/**
 * STEP 5 지원 관리 ↔ 준비 흐름(공고 분석 → 기업 분석 → 지원서 → 면접) 연결.
 * 공고 하나에 대해 "어디까지 준비했는지"를 저장된 실제 기록으로만 계산한다.
 * - 공고 분석: 분석 기록(jobHistory), 관심 공고 저장, 이 공고를 준비 흐름·작업 공간에서 열어 본 기록
 * - 기업 분석: 이 공고 기준으로 기업 화면을 본 기록, 관심 기업, 승인한 공시 포인트
 * - 지원서: 이 기업 자기소개서(내용 있는 문항) + 이 공고 경력기술서
 * - 면접: 이 공고·이 기업으로 한 모의 면접
 * 지원 단계는 절대 자동으로 바꾸지 않는다. 바꿀 만한 때를 '제안'만 한다.
 */
import type { AppStage, Application, JobPosting } from "@/types";
import type { UserData } from "@/stores/data";
import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { latestVersion } from "@/features/agent/engine";

export type PrepKey = "job" | "company" | "docs" | "interview";
export type PrepState = "done" | "partial" | "todo";

export interface PrepStep {
  key: PrepKey;
  title: string;
  state: PrepState;
  /** 한 줄 현황 (실제 값) */
  detail: string;
  /** 주의할 점 (예: 공고가 바뀜) */
  warn?: string;
  href: string;
}

export type PrepSuggestion =
  | { kind: "stage"; to: AppStage; text: string }
  | { kind: "link"; text: string; label: string; href: string };

export interface Prep {
  job: JobPosting;
  app?: Application;
  steps: PrepStep[];
  doneCount: number;
  /** 아직 끝나지 않은 첫 단계 */
  next?: PrepStep;
  suggestion?: PrepSuggestion;
}

export const PREP_TITLES: Record<PrepKey, string> = { job: "공고 분석", company: "기업 분석", docs: "지원서 작성", interview: "AI 면접" };

/** 준비 흐름에서 본 화면 기록 키 */
export const seenKey = (stage: PrepKey, jobId: string) => `${stage}:${jobId}`;

const CLOSED: AppStage[] = ["불합격", "지원 철회"];
const AFTER_SUBMIT: AppStage[] = ["지원 완료", "서류 합격", "면접 진행", "최종 합격", "처우 협의", "입사 확정"];

export function prepHref(job: JobPosting, k: PrepKey) {
  const q = `job=${job.id}`;
  return k === "job" ? `/jobs/${job.id}/preview` : k === "company" ? `/companies/${job.companyId}?${q}` : k === "docs" ? `/studio?${q}` : `/interview/practice?company=${job.companyId}&${q}`;
}

/** 이 공고의 지원 건 (닫힌 건보다 진행 중인 건을 먼저) */
export function applicationFor(d: UserData, jobId: string): Application | undefined {
  const list = d.applications.filter((a) => a.jobId === jobId);
  return list.find((a) => !CLOSED.includes(a.stage)) ?? list[0];
}

export function prepFor(d: UserData, jobId: string): Prep | undefined {
  const job = JOBS.find((j) => j.id === jobId);
  if (!job) return undefined;
  const company = COMPANIES.find((c) => c.id === job.companyId);
  if (!company) return undefined;
  const app = applicationFor(d, jobId);
  const seen = d.prepSeen ?? {};
  const v = latestVersion(d, jobId);

  const versionChanged = !!app && app.jobVersion < v.version;
  // 이미 제출한 지원 건(지금 또는 이력상 '지원 완료' 이후)이면 공고 분석·지원서는 끝난 것으로 본다 (사용자가 바꾼 단계가 근거)
  const submitted = !!app && (AFTER_SUBMIT.includes(app.stage) || app.history.some((h) => AFTER_SUBMIT.includes(h.to)));

  // 1. 공고 분석
  const recorded = (d.jobHistory ?? []).some((r) => r.jobId === jobId);
  const favoriteJob = (d.favoriteJobs ?? []).includes(jobId);
  const analyzed = recorded || favoriteJob || submitted || !!seen[seenKey("job", jobId)];

  const jobStep: PrepStep = {
    key: "job", title: PREP_TITLES.job, href: prepHref(job, "job"),
    state: analyzed ? (versionChanged ? "partial" : "done") : "todo",
    detail: !analyzed ? "아직 공고 분석 전" : recorded || seen[seenKey("job", jobId)] ? `v${v.version} 공고 분석함${favoriteJob ? " · 관심 공고" : ""}` : favoriteJob ? "관심 공고로 저장함" : `v${app!.jobVersion} 공고로 지원함`,
    warn: versionChanged ? `공고가 v${app!.jobVersion} → v${v.version}로 바뀌었어요` : undefined,
  };

  // 2. 기업 분석
  const insights = app?.insights?.length ?? 0;
  const companySeen = !!seen[seenKey("company", jobId)];
  const favorite = (d.favoriteCompanies ?? []).includes(company.id);
  const companyStep: PrepStep = {
    key: "company", title: PREP_TITLES.company, href: prepHref(job, "company"),
    state: companySeen || insights ? "done" : favorite ? "partial" : "todo",
    detail: insights ? `공시 포인트 ${insights}개 저장` : companySeen ? "이 공고 기준으로 봤어요" : favorite ? "관심 기업에만 저장됨" : "아직 기업 분석 전",
  };

  // 3. 지원서
  const letters = d.coverLetters.filter((c) => c.companyId === company.id && c.text.trim());
  const resume = d.resumes.find((r) => r.jobId === jobId || (app && r.applicationId === app.id));
  const docsStep: PrepStep = {
    key: "docs", title: PREP_TITLES.docs, href: prepHref(job, "docs"),
    state: (letters.length && resume) || submitted ? "done" : letters.length || resume ? "partial" : "todo",
    detail: submitted && !(letters.length && resume) ? `제출함${letters.length || resume ? ` · ${[letters.length ? `자기소개서 ${letters.length}문항` : "", resume ? "경력기술서" : ""].filter(Boolean).join(" · ")} 저장됨` : ""}`
      : letters.length || resume
      ? [letters.length ? `자기소개서 ${letters.length}문항` : "자기소개서 없음", resume ? "경력기술서 있음" : "경력기술서 없음"].join(" · ")
      : "아직 지원서 작성 전",
  };

  // 4. 면접
  const sessions = d.practice.filter((s) => s.jobId === jobId || (!s.jobId && s.companyId === company.id));
  const latest = [...sessions].sort((a, b) => b.at.localeCompare(a.at))[0];
  const interviewStep: PrepStep = {
    key: "interview", title: PREP_TITLES.interview, href: prepHref(job, "interview"),
    state: sessions.length ? "done" : "todo",
    detail: sessions.length ? `모의 면접 ${sessions.length}회 · 최근 ${latest.total}점` : "아직 모의 면접 전",
  };

  const steps = [jobStep, companyStep, docsStep, interviewStep];
  const doneCount = steps.filter((s) => s.state === "done").length;
  const next = steps.find((s) => s.state !== "done");

  let suggestion: PrepSuggestion | undefined;
  if (app && !CLOSED.includes(app.stage)) {
    const docsDone = docsStep.state === "done";
    if (versionChanged && !AFTER_SUBMIT.includes(app.stage)) {
      suggestion = { kind: "link", text: `공고가 v${v.version}로 바뀌었어요. 제출 전에 바뀐 요건을 지원서에 반영하세요.`, label: "바뀐 공고 보기", href: `/applications/${app.id}?tab=posting` };
    } else if (docsDone && (app.stage === "관심 기업" || app.stage === "지원 준비")) {
      suggestion = { kind: "stage", to: "지원 완료", text: "자기소개서와 경력기술서가 모두 있어요. 기업 채용 사이트에 제출했다면 '지원 완료'로 바꿔 주세요." };
    } else if (app.stage === "관심 기업" && docsStep.state !== "todo") {
      suggestion = { kind: "stage", to: "지원 준비", text: "지원서를 쓰기 시작했어요. 단계를 '지원 준비'로 바꿀까요?" };
    } else if ((app.stage === "서류 합격" || app.stage === "면접 진행") && !sessions.length) {
      suggestion = { kind: "link", text: "면접 단계인데 아직 이 공고로 연습한 기록이 없어요. 공고·지원서로 만든 맞춤 질문으로 연습해 보세요.", label: "맞춤 모의 면접", href: interviewStep.href };
    }
  }
  return { job, app, steps, doneCount, next, suggestion };
}

/** 새 지원 건. 지원서를 이미 쓰기 시작했으면 '지원 준비', 아니면 '관심 기업'으로 시작한다 */
export function newApplication(d: UserData, jobId: string, note?: string): Application | undefined {
  const job = JOBS.find((j) => j.id === jobId);
  if (!job) return undefined;
  const now = new Date().toISOString();
  const started = d.coverLetters.some((c) => c.companyId === job.companyId && c.text.trim()) || d.resumes.some((r) => r.jobId === jobId);
  const stage: AppStage = started ? "지원 준비" : "관심 기업";
  const v = latestVersion(d, jobId);
  return {
    id: `app-${d.userId}-${job.id}`, userId: d.userId, jobId: job.id, companyId: job.companyId, stage,
    jobVersion: v.version, createdAt: now, updatedAt: now, deadline: v.deadline ?? job.deadline, starred: false, notes: "",
    history: [{ at: now, to: stage, note }], aiStatus: "최신", hrMails: [],
  };
}
