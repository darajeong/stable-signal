"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, BellOff, Bookmark, BookmarkCheck, Clock, MapPin, Wallet } from "lucide-react";
import type { JobPosting, JobVersion } from "@/types";
import { Badge, CompanyMark, MockBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useData, useUserData } from "@/stores/data";
import { co } from "@/lib/lookup";
import { ROLES } from "@/mocks/roles";
import { cn, dday, fmtDate } from "@/lib/utils";
import { toast } from "sonner";
import { matchJob } from "@/features/analysis";
import { recordId, upsertRecord } from "@/features/job-history";

export function JobHeader({ job, v }: { job: JobPosting; v: JobVersion }) {
  const c = co(job.companyId);
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const path = usePathname();
  const fav = d.favoriteJobs.includes(job.id);
  const mon = d.monitoredJobs.includes(job.id);
  const tabs = [["입사 후 미리보기", `/jobs/${job.id}/preview`], ["나와의 적합도", `/jobs/${job.id}/match`], ["전체 분석", `/jobs/analyze?job=${job.id}`]];
  // 공고 검색에서 연 공고도 분석 기록에 남긴다 (공고가 바뀔 때만)
  React.useEffect(() => {
    const m = matchJob({ jobId: job.id, userId: d.userId, roleKey: job.roleKey, version: v, projects: d.projects, profile: d.profile });
    update((dd) => ({ jobHistory: upsertRecord(dd.jobHistory, { id: recordId({ jobId: job.id }), kind: "catalog", jobId: job.id, companyName: c.name, title: v.title, roleKey: job.roleKey, segment: job.segment === "신입" ? "신입" : "경력", at: new Date().toISOString(), requiredMet: m.requiredMet, requiredTotal: m.requiredTotal }) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);
  return (
    <div className="mb-6">
      <div className="flex flex-col gap-5 md:flex-row md:items-start">
        <CompanyMark name={c.name} color={c.color} size={56} className="rounded-[14px]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted"><Link href={`/companies/${c.id}`} className="font-medium text-fg-2 hover:text-primary">{c.name}</Link><span>·</span><span>{job.department}</span><MockBadge label="가상 공고" /><Badge tone="outline" size="sm">v{v.version}</Badge>{v.changeNote && <Badge tone="warning" size="sm">최근 변경</Badge>}</div>
          <h1 className="mt-1.5 text-[26px] font-bold tracking-[-0.03em] md:text-[30px]">{v.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-fg-2">
            <span>{ROLES[job.roleKey].name}</span>
            <span>{job.segment} · {job.careerMin}년 이상</span>
            <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{job.location} · {job.remote}</span>
            {job.salaryMin && <span className="inline-flex items-center gap-1"><Wallet className="size-3.5" />{job.salaryMin.toLocaleString()}~{job.salaryMax?.toLocaleString()}만원 (가상)</span>}
            <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{fmtDate(v.deadline)} 마감 <b className="text-error">{dday(v.deadline)}</b></span>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => { update((dd) => ({ monitoredJobs: mon ? dd.monitoredJobs.filter((x) => x !== job.id) : [...dd.monitoredJobs, job.id] })); toast(mon ? "모니터링을 껐어요." : "이 공고의 변경을 모니터링할게요.", { description: mon ? undefined : "변경이 감지되면 필요한 경우에만 알려드려요." }); }}>{mon ? <><BellOff />모니터링 중</> : <><Bell />변경 모니터링</>}</Button>
          <Button variant={fav ? "soft" : "secondary"} size="sm" aria-pressed={fav} onClick={() => { update((dd) => ({ favoriteJobs: fav ? dd.favoriteJobs.filter((x) => x !== job.id) : [...dd.favoriteJobs, job.id] })); toast(fav ? "저장을 해제했어요." : "관심 공고에 저장했어요.", { description: fav ? undefined : "직무 탐색 > 직무 탐색 › 관심 공고에서 다시 열 수 있어요." }); }}>{fav ? <BookmarkCheck /> : <Bookmark />}{fav ? "저장됨" : "저장하기"}</Button>
        </div>
      </div>
      {v.changeNote && <div className="mt-4 rounded-[12px] bg-warning-surface px-4 py-3 text-[13px] text-warning"><b>공고 변경</b> <span className="text-fg-2">· {v.changeNote}</span></div>}
      <div className="mt-5 flex gap-1 border-b border-border">
        {tabs.map(([l, h]) => <Link key={h} href={h} className={cn("-mb-px border-b-2 px-3 py-2.5 text-[14px] font-medium", path === h ? "border-fg text-fg" : "border-transparent text-muted hover:text-fg")}>{l}</Link>)}
      </div>
    </div>
  );
}
