import type { JobPosting } from "@/types";

export interface WatchRules {
  disclosures: boolean;
  applicationUpdates: boolean;
  deadlineDays: 0 | 1 | 3 | 7;
  excludedCompanies: string[];
}

export const defaultWatchRules: WatchRules = {
  disclosures: true,
  applicationUpdates: true,
  deadlineDays: 3,
  excludedCompanies: [],
};

export function isWatchExcluded(rules: WatchRules | undefined, companyId: string) {
  return rules?.excludedCompanies.includes(companyId) ?? false;
}

export function watchesDeadline(
  job: JobPosting,
  watchedJobs: readonly string[],
  interestCompanies: readonly string[],
  hasOpenApplication: boolean,
) {
  return hasOpenApplication || watchedJobs.includes(job.id) || interestCompanies.includes(job.companyId);
}
