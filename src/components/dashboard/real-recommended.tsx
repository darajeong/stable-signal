"use client";
/** 로그인한 사람의 홈 › 맞춤 추천 공고. 회사들이 공개한 실제 공고에서 내 프로필의 희망 조건에 맞는 것만 고른다 */
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bookmark, BookmarkCheck, Loader2, X } from "lucide-react";
import { useAnalyzeReal, useSaveReal } from "@/components/jobs/real-actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, CompanyMark, Skeleton } from "@/components/ui/primitives";
import { REAL_JOBS } from "@/features/real-jobs/client";
import { NO_PLACE } from "@/features/real-jobs/places";
import { recommendReal } from "@/features/real-jobs/recommend";
import { jobTitleOf } from "@/features/real-jobs/record";
import { cn, fromNow } from "@/lib/utils";
import { useData, useUserData } from "@/stores/data";

const SHOW = 4;

export function RealRecommended() {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const { data, isLoading, isError, refetch } = useQuery(REAL_JOBS);
  const save = useSaveReal(), { analyze, opening } = useAnalyzeReal();
  const ready = d.profile.desiredRoles.length > 0;
  const rows = ready && data ? recommendReal(d.profile, data.jobs, d.excludedRecommendationJobs) : [];
  const hide = (id: string) => update((dd) => ({ excludedRecommendationJobs: [...new Set([...(dd.excludedRecommendationJobs ?? []), id])] }));
  const note = (text: string, action: React.ReactNode) => <div className="px-5 pb-5"><p className="text-[13px] leading-relaxed text-fg-2">{text}</p><div className="mt-3">{action}</div></div>;
  return (
    <Card className="min-w-0">
      <section id="recommended-jobs" aria-label="맞춤 추천 공고" className="scroll-mt-24">
        <CardHeader className="pb-1 pt-4" title="맞춤 추천 공고" action={<Link href="/jobs" className="text-[13px] text-primary hover:underline">전체 보기</Link>} />
        {!ready ? note("희망 직무를 적으면 지금 열려 있는 공고에서 맞는 것을 골라 드려요.", <Link href="/career/profile#prefs" className={buttonVariants({ size: "sm", variant: "secondary" })}>희망 직무 적기</Link>)
          : isLoading ? <div className="space-y-2 px-5 pb-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
          : isError ? note("공고를 불러오지 못했어요.", <Button size="sm" variant="secondary" onClick={() => void refetch()}>다시 불러오기</Button>)
          : !rows.length ? note("지금은 희망 조건에 맞는 공고가 없어요. 조건을 넓히면 더 찾아 드려요.", <Link href="/career/profile#prefs" className={buttonVariants({ size: "sm", variant: "secondary" })}>희망 조건 고치기</Link>)
          : <ul className="divide-y divide-border px-5 pb-2">
            {rows.slice(0, SHOW).map(({ job, exact, role, interest }) => {
              const title = `${job.company} · ${jobTitleOf(job)}`, saved = save.isSaved(job);
              return (
                <li key={job.id} className="flex items-center gap-1 py-2">
                  <button type="button" onClick={() => void analyze(job)} disabled={!!opening} title={title} className="group flex min-w-0 flex-1 items-center gap-3 text-left">
                    <CompanyMark name={job.company} color={job.color} size={30} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium group-hover:text-primary">{title}</span>
                      <span className="block truncate text-[12px] text-muted">{opening === job.id ? "공고를 가져오는 중이에요…" : [interest ? "관심 기업" : exact ? role : `비슷한 분야 (${role})`, job.entry ? "신입" : job.years ? `경력 ${job.years}년+` : "", job.place === NO_PLACE ? "" : job.place, fromNow(job.on)].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                  <button type="button" onClick={() => void save.toggle(job)} disabled={save.busy === job.id} aria-pressed={saved} aria-label={`${title} ${saved ? "저장 해제" : "저장하기"}`} title={saved ? "저장됨" : "관심 공고에 저장"} className={cn("shrink-0 rounded-[8px] p-1.5 hover:bg-surface-2", saved ? "text-primary" : "text-muted")}>
                    {save.busy === job.id ? <Loader2 className="size-4 animate-spin" /> : saved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
                  </button>
                  <button type="button" onClick={() => hide(job.id)} aria-label={`${title} 추천에서 빼기`} title="추천에서 빼기" className="shrink-0 rounded-[8px] p-1.5 text-muted hover:bg-surface-2"><X className="size-4" /></button>
                </li>
              );
            })}
          </ul>}
      </section>
    </Card>
  );
}
