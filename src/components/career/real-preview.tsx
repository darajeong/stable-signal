"use client";
/** 내 프로필 › 희망 조건 미리보기 (로그인한 사람). 지금 열려 있는 실제 공고를 저장하기 전 값으로 바로 골라 본다 */
import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CompanyMark, Skeleton } from "@/components/ui/primitives";
import { REAL_JOBS } from "@/features/real-jobs/client";
import { judgeReal, recommendReal, type JobWish, type Miss } from "@/features/real-jobs/recommend";
import { jobTitleOf } from "@/features/real-jobs/record";

const WHY: [Miss, string][] = [["직무", "희망 직무와 달라요"], ["경력", "요구 경력이 맞지 않아요"], ["지역", "희망 지역이 아니에요"], ["근무 형태", "희망 근무 형태가 아니에요"]];

export function RealPreview({ wish }: { wish: JobWish }) {
  const { data, isLoading } = useQuery(REAL_JOBS);
  const fit = React.useMemo(() => (data ? recommendReal(wish, data.jobs) : []), [data, wish]);
  const left = React.useMemo(() => {
    const all = data ? judgeReal(wish, data.jobs) : [];
    return WHY.map(([miss, label]) => ({ label, n: all.filter((x) => x.miss === miss).length })).filter((x) => x.n);
  }, [data, wish]);
  if (isLoading) return <Skeleton className="h-40 sm:col-span-2" />;
  if (!data) return null;
  return (
    <div className="rounded-[14px] border border-primary/25 bg-primary-surface/30 p-4 sm:col-span-2" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-[14px] font-semibold">{wish.desiredRoles.length ? <>지금 열린 공고 <span className="num">{data.jobs.length.toLocaleString()}</span>개 중 <span className="num text-primary">{fit.length.toLocaleString()}</span>개가 맞아요</> : "희망 직무를 고르면 맞는 공고를 바로 보여 드려요"}</div>
        <span className="text-[11.5px] text-muted">저장하기 전 값으로 바로 계산해요</span>
      </div>
      {fit.length > 0 && <ul className="mt-3 space-y-1.5">{fit.slice(0, 4).map(({ job }) => (
        <li key={job.id} className="flex items-center gap-2 rounded-[8px] bg-surface px-2.5 py-1.5 text-[12.5px]">
          <CompanyMark name={job.company} color={job.color} size={20} className="rounded-[5px]" />
          <span className="min-w-0 flex-1 truncate"><b className="font-semibold">{job.company}</b> · {jobTitleOf(job)}</span>
          <span className="shrink-0 text-[11px] text-muted">{job.place}</span>
        </li>))}</ul>}
      {wish.desiredRoles.length > 0 && left.length > 0 && <p className="mt-3 text-[12px] text-fg-2">뺀 공고: {left.map((x) => `${x.label} ${x.n.toLocaleString()}개`).join(" · ")}</p>}
      <p className="mt-2 text-[11.5px] text-muted">관심 기업은 지역·근무 형태가 달라도 남겨요. 저장하면 <Link href="/dashboard" className="font-medium text-primary hover:underline">홈의 맞춤 추천 공고</Link>가 이 조건으로 바뀌어요.</p>
    </div>
  );
}
