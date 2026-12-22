import type { MatchResult, Project } from "@/types";
import { matchJob } from "@/features/analysis";
import { latestVersion, type EngineState } from "@/features/agent/engine";
import { isWatchExcluded } from "@/features/agent/watch-rules";
import { judgePosting } from "@/features/preferences";
import { JOBS } from "@/mocks/jobs";

type RecommendationState = Pick<EngineState, "userId" | "profile" | "projects" | "applications" | "jobVersions" | "knownVersions" | "monitoredJobs" | "watchRules"> & {
  excludedRecommendationJobs?: readonly string[];
};

export function recommendJobs(state: RecommendationState, now = Date.now(), limit = 4) {
  const excluded = new Set(state.excludedRecommendationJobs);
  const inProgressOrClosed = new Set(state.applications.filter(app => app.userId === state.userId && app.stage !== "관심 기업").map(app => app.jobId));
  const projects = state.projects.filter(project => project.userId === state.userId && !project.archived);

  return JOBS.flatMap(job => {
    if (excluded.has(job.id) || inProgressOrClosed.has(job.id) || isWatchExcluded(state.watchRules, job.companyId)) return [];
    const version = latestVersion(state, job.id);
    if (!version || !(Date.parse(version.deadline) > now)) return [];
    const preference = judgePosting(state.profile, job, { watchedJobIds: state.monitoredJobs });
    if (preference.decision === "조용히 제외") return [];
    const match = matchJob({ jobId: job.id, userId: state.userId, roleKey: job.roleKey, version, projects, profile: state.profile });
    const linked = match.required.filter(row => row.evidence.length > 0).length;
    const score = (match.requiredMet + linked * 0.25) / Math.max(1, match.requiredTotal)
      + (preference.interest ? 0.2 : 0) - (preference.decision === "확인 필요" ? 0.15 : 0);
    return [{ job, version, match, preference, score }];
  }).sort((a, b) => b.score - a.score || Date.parse(a.version.deadline) - Date.parse(b.version.deadline) || a.job.id.localeCompare(b.job.id))
    .slice(0, limit);
}

export function requirementGap(row: MatchResult["required"][number], projects: readonly Project[]) {
  if (/\d+\s*년\s*이상/.test(row.req.text)) return "이 요건에 해당하는 실무 기간을 별도로 확인해 주세요.";
  if (row.status === "충족") return undefined;
  const related = row.evidence.flatMap(link => projects.filter(project => project.id === link.projectId));
  if (!related.length) return "이 요건과 연결할 경험이 아직 등록되지 않았어요.";
  const first = related[0];
  const missing = [
    !first.role.trim() && "수행 역할",
    !first.quantitative.length && "성과 수치",
    !first.evidence.length && "증빙 자료",
  ].filter(Boolean);
  return missing.length ? `${missing.join("·")}를 보완해 주세요.` : "프로젝트에서 이 요건을 직접 수행한 범위를 더 구체적으로 적어 주세요.";
}
