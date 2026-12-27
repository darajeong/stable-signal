/** 경력기술서를 맞출 공고 하나. job:공고id(예시 공고) 또는 record:기록id(내가 직접 넣은 공고) */
import { latestVersion } from "@/features/agent/engine";
import type { JobRecord } from "@/features/job-history";
import { companyNameOf, customPosting } from "@/features/resume-focus";
import { postingOf, type AiPosting } from "@/features/site-ai/client";
import { currentVersion, JOBS } from "@/mocks/jobs";
import type { Application, JobVersion, Resume } from "@/types";

export interface PostingSource { applications: Pick<Application, "jobId">[]; jobHistory?: JobRecord[]; jobVersions: Record<string, JobVersion[]>; knownVersions: Record<string, number> }

export function careerPosting(d: PostingSource, key: string): { label: string; posting: AiPosting; jobId?: string; custom?: Resume["custom"]; record?: JobRecord } | null {
  if (key.startsWith("job:")) {
    const job = JOBS.find((j) => j.id === key.slice(4));
    if (!job) return null;
    const companyName = companyNameOf(job);
    return { label: `${companyName} · ${job.title}`, jobId: job.id, posting: postingOf({ companyName, title: job.title, companyId: job.companyId, version: latestVersion(d, job.id) ?? currentVersion(job) }) };
  }
  const rec = d.jobHistory?.find((r) => `record:${r.id}` === key);
  if (!rec) return null;
  const custom = { companyName: rec.companyName, jobTitle: rec.title, jdText: rec.text };
  return { label: [rec.companyName, rec.title].filter(Boolean).join(" · "), custom, record: rec, posting: postingOf({ companyName: rec.companyName, title: rec.title, version: customPosting(custom).versions[0], text: rec.text }) };
}
