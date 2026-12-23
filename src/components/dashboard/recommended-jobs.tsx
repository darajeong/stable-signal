"use client";

import Link from "next/link";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, CardHeader, CompanyMark, Empty, MockBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { recommendJobs, requirementGap } from "@/features/job-recommendations";
import { co, job as lookupJob } from "@/lib/lookup";
import { dday, fmtDateTime } from "@/lib/utils";
import type { MatchResult, Project } from "@/types";

export function RecommendedJobs({ now }: { now: number }) {
  const { d } = useUserData();
  const update = useData(s => s.update);
  const recommendations = recommendJobs(d, now);
  const excluded = d.excludedRecommendationJobs ?? [];
  const toggleFavorite = (id: string) => update(current => ({
    favoriteJobs: current.favoriteJobs.includes(id)
      ? current.favoriteJobs.filter(item => item !== id) : [...current.favoriteJobs, id],
  }));
  const setExcluded = (id: string, hide: boolean) => update(current => {
    const ids = current.excludedRecommendationJobs ?? [];
    return { excludedRecommendationJobs: hide ? [...new Set([...ids, id])] : ids.filter(item => item !== id) };
  });

  return (
    <Card className="min-w-0">
      <section id="recommended-jobs" aria-label="맞춤 추천 공고" className="scroll-mt-24">
        <CardHeader title="맞춤 추천 공고" desc="현재 열려 있는 공고에서 내 경험이 연결되는 요건과 보완할 근거를 보여줘요." action={<MockBadge label="예제 공고" />} />
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-5 pb-3 text-sm">
          <Link href="/jobs" className="text-primary hover:underline">공고 검색</Link>
          <Link href="/jobs/history" className="text-primary hover:underline">관심 공고</Link>
        </div>
        {recommendations.length === 0 ? <Empty title="지금 추천할 공고가 없어요." desc="희망 조건과 추천에서 제외한 공고를 확인해 보세요." /> : (
          <ul className="grid items-start gap-3 px-5 pb-5 lg:grid-cols-2">
            {recommendations.map(({ job, version, match, preference }) => {
              const company = co(job.companyId);
              const favorite = d.favoriteJobs.includes(job.id);
              const title = `${company.name} · ${version.title}`;
              const confirmed = match.required.filter(row => !requirementGap(row, d.projects)).length;
              const deadlineLabel = dday(version.deadline, new Date(now));
              return (
                <li key={job.id} className="min-w-0 space-y-3 rounded-[14px] border border-border p-4">
                  <div className="flex items-start gap-3">
                    <CompanyMark name={company.name} color={company.color} size={36} />
                    <div className="min-w-0 flex-1">
                      <Link href={`/jobs/${job.id}?tab=match&instant=1&from=recommendations`} className="break-keep font-semibold hover:text-primary">{title}</Link>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <Badge size="sm" tone="outline">{deadlineLabel}</Badge>
                        <span>{fmtDateTime(version.deadline)} 마감 · 공고 v{version.version}</span>
                      </div>
                    </div>
                    <button type="button" aria-pressed={favorite} aria-label={`${title} 즐겨찾기`} onClick={() => toggleFavorite(job.id)}
                      className="shrink-0 rounded-lg p-2 text-muted hover:bg-surface-2">
                      {favorite ? <BookmarkCheck className="size-[18px] text-primary" /> : <Bookmark className="size-[18px]" />}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <p className="text-sm text-fg-2">필수요건 {match.requiredTotal}개 중 근거 확인 <b>{confirmed}개</b> · 보완·확인 필요 <b>{match.requiredTotal - confirmed}개</b></p>
                    <Button size="xs" variant="ghost" className="-mr-2 text-muted" aria-label={`${title} 추천 제외`} onClick={() => setExcluded(job.id, true)}>추천 제외</Button>
                  </div>
                  {preference.decision === "확인 필요" && <p className="text-xs text-warning">{preference.detail}</p>}
                  <details className="rounded-lg border border-border bg-surface-2/40 p-3">
                    <summary className="cursor-pointer text-sm font-medium">요건별 내 경험과 부족한 근거</summary>
                    <div className="mt-3 space-y-3">
                      <Requirements title="필수요건" rows={match.required} projects={d.projects} />
                      <Requirements title="우대요건" rows={match.preferred} projects={d.projects} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
        {excluded.length > 0 && <details className="border-t border-border px-5 py-3">
          <summary className="cursor-pointer text-sm">추천에서 제외한 공고 {excluded.length}건</summary>
          <ul className="mt-2 space-y-2">{excluded.map(id => {
            const posting = lookupJob(id);
            const label = posting ? `${co(posting.companyId).name} · ${posting.title}` : id;
            return <li key={id} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 break-words">{label}</span>
              <Button size="xs" variant="secondary" className="shrink-0" aria-label={`${label} 추천에 다시 포함`} onClick={() => setExcluded(id, false)}>제외 해제</Button>
            </li>;
          })}</ul>
        </details>}
      </section>
    </Card>
  );
}

/** 넓은 홈 화면의 짧은 추천 목록. 자세한 근거와 추천 제외는 '자세히 보기'로 펼치는 RecommendedJobs에 있다 */
export function RecommendedShort({ now, open, onOpen }: { now: number; open: boolean; onOpen: () => void }) {
  const { d } = useUserData();
  const rows = recommendJobs(d, now).slice(0, 3);
  return (
    <Card className="hidden min-w-0 xl:block">
      <CardHeader className="pb-1 pt-4" title="맞춤 추천 공고" action={<button type="button" aria-expanded={open} onClick={onOpen} className="text-[13px] text-primary hover:underline">{open ? "접기" : "자세히 보기"}</button>} />
      {rows.length === 0 ? <p className="px-5 pb-4 text-[13px] text-muted">지금 추천할 공고가 없어요.</p> : (
        <ul className="divide-y divide-border px-5 pb-2">
          {rows.map(({ job, version, match }) => {
            const company = co(job.companyId);
            const confirmed = match.required.filter(row => !requirementGap(row, d.projects)).length;
            return (
              <li key={job.id}>
                <Link href={`/jobs/${job.id}?tab=match&instant=1&from=recommendations`} className="group flex items-center gap-3 py-2">
                  <CompanyMark name={company.name} color={company.color} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium group-hover:text-primary">{company.name} · {version.title}</span>
                    <span className="block truncate text-[12px] text-muted"><b className="font-semibold text-fg-2">{dday(version.deadline, new Date(now))}</b> · 필수요건 {match.requiredTotal}개 중 {confirmed}개 확인</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Requirements({ title, rows, projects }: { title: string; rows: MatchResult["required"]; projects: Project[] }) {
  if (!rows.length) return null;
  return (
    <section>
      <h4 className="text-xs font-semibold text-muted">{title}</h4>
      <ul className="mt-1 divide-y divide-border">
        {rows.map(row => {
          const gap = requirementGap(row, projects);
          return <li key={row.req.id} className="space-y-1 py-2 text-[13px]">
            <p className="break-words font-medium">{row.req.text}</p>
            {row.evidence.map(evidence => {
              const project = projects.find(item => item.id === evidence.projectId);
              return project && <p key={project.id} className="break-words text-fg-2">
                <Link className="font-medium text-primary hover:underline" href={`/career/experience?open=${encodeURIComponent(project.id)}`}>{project.name}</Link> · {evidence.why}
              </p>;
            })}
            {gap && <p className="text-warning">{gap}</p>}
          </li>;
        })}
      </ul>
    </section>
  );
}
