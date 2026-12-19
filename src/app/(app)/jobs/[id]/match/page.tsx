"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { useUserData } from "@/stores/data";
import { job as getJob } from "@/lib/lookup";
import { latestVersion } from "@/features/agent/engine";
import { matchJob } from "@/features/analysis";
import { JobHeader } from "@/components/jobs/job-header";
import { MatchPanel } from "@/components/jobs/analysis";
import { Empty } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";
import { BackendResultCard } from "@/components/agents/backend-result-card";
import { JobNextStep } from "@/components/journey/journey";
import { co } from "@/lib/lookup";

export default function MatchPage() {
  const { id } = useParams<{ id: string }>();
  const { d } = useUserData();
  const job = getJob(id);
  if (!job) return <Empty icon={<Sig mood="concerned" size={56} />} title="공고를 찾을 수 없어요." />;
  const v = latestVersion(d, id);
  const m = matchJob({ jobId: id, userId: d.userId, roleKey: job.roleKey, version: v, projects: d.projects, profile: d.profile });
  const app = d.applications.find((a) => a.jobId === id);
  return (
    <div>
      <JobHeader job={job} v={v} />
      <BackendResultCard view="match" className="mt-5 p-5" />
      {d.projects.length === 0 ? <Empty icon={<Sig mood="thinking" size={56} />} title="비교할 프로젝트가 없어요." desc="프로젝트 보관함에 경험을 등록하면 적합도를 계산할 수 있어요." /> : <MatchPanel m={m} jobId={id} companyId={job.companyId} applicationHref={app ? `/applications/${app.id}?tab=resume` : undefined} />}
      <JobNextStep className="mt-10" jobId={id} companyName={co(job.companyId).name} />
    </div>
  );
}
