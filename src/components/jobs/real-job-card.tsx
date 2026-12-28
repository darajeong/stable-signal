"use client";
/** 실제 공고 한 장. 공고 검색(real-jobs.tsx)과 기능 안내의 그림(tour/pictures.tsx)이 같이 쓴다 */
import { Bell, BellRing, Bookmark, BookmarkCheck, Check, Clock, ExternalLink, GitCompareArrows, Loader2, MapPin } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge, Card, CompanyMark } from "@/components/ui/primitives";
import type { RealJob } from "@/features/real-jobs/boards";
import { NO_PLACE } from "@/features/real-jobs/places";
import { cn, fromNow } from "@/lib/utils";
import { ROLES } from "@/mocks/roles";

interface Props {
  job: RealJob;
  /** 내 추천 직무의 공고인지 */ reco: boolean; saved: boolean; compared: boolean; /** 변경 알림을 켰는지 */ watched: boolean;
  /** 이 공고를 가져오는 중 */ opening?: boolean; /** 다른 공고를 가져오는 중이라 누를 수 없다 */ locked?: boolean; saving?: boolean; watching?: boolean;
  onAnalyze?: () => void; onSave?: () => void; onCompare?: () => void; onWatch?: () => void;
}

export function RealJobCard({ job, reco, saved, compared, watched, opening, locked, saving, watching, onAnalyze, onSave, onCompare, onWatch }: Props) {
  return (
    <Card className={cn("group flex flex-col p-5 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]", compared && "border-primary ring-2 ring-[var(--ring)]")}>
      <div className="flex items-start gap-3">
        <CompanyMark name={job.company} color={job.color} size={40} />
        <div className="min-w-0 flex-1"><div className="text-[13px] text-muted">{job.company} · {job.industry}</div><button type="button" onClick={onAnalyze} className="mt-0.5 block text-left text-[16px] leading-snug font-semibold [overflow-wrap:anywhere] group-hover:text-primary">{job.title}</button></div>
        <button type="button" onClick={onSave} disabled={saving} className="rounded-[8px] p-1 text-muted hover:bg-surface-2" aria-pressed={saved} aria-label={saved ? "저장 해제" : "저장하기"} title={saved ? "저장됨 · 직무 탐색 › 관심 공고에서 볼 수 있어요" : "저장하기"}>{saving ? <Loader2 className="size-[18px] animate-spin" /> : saved ? <BookmarkCheck className="size-[18px] text-primary" /> : <Bookmark className="size-[18px]" />}</button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5 text-[12px]">
        {(job.entry || job.years) && <Badge size="sm" tone="outline">{job.type === "인턴" ? "인턴" : job.entry ? "신입" : `경력 ${job.years}년+`}</Badge>}
        {job.place !== NO_PLACE && <Badge size="sm" tone="outline"><MapPin />{job.place}</Badge>}
        {job.remote && <Badge size="sm" tone="outline">{job.remote}</Badge>}
        {job.type && job.type !== "인턴" && <Badge size="sm" tone="outline">{job.type}</Badge>}
        <Badge size="sm" tone="neutral" title="공고가 올라온 때"><Clock />{fromNow(job.on)}</Badge>
      </div>
      {job.summary && <p className="mt-3 line-clamp-2 text-[13px] text-fg-2">{job.summary}</p>}
      {job.role && <div className="mt-3 rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-fg-2">{reco && <><b className="text-primary">내 추천 직무</b> · </>}{ROLES[job.role].name}</div>}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
        <Button size="xs" className="flex-1" disabled={locked} onClick={onAnalyze}>{opening ? "공고 가져오는 중…" : "공고 분석"}</Button>
        <a href={job.url} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "xs", variant: "secondary" }), "flex-1")}><ExternalLink />원문 보기</a>
        <Button size="xs" variant={compared ? "soft" : "secondary"} onClick={onCompare} aria-pressed={compared} aria-label={compared ? "비교함에서 빼기" : "비교함에 담기"} title={compared ? "비교함에 담김 · 누르면 빠져요" : "비교함에 담기 · 2개부터 비교할 수 있어요"}>{compared ? <Check /> : <GitCompareArrows />}</Button>
        <Button size="xs" variant={watched ? "soft" : "secondary"} disabled={watching} onClick={onWatch} aria-pressed={watched} aria-label={watched ? "변경 알림 끄기" : "변경 알림 켜기"} title={watched ? "변경 알림 켜짐 · 누르면 꺼요" : "변경 알림 켜기 · 공고가 바뀌거나 마감되면 알려드려요"}>{watching ? <Loader2 className="animate-spin" /> : watched ? <BellRing /> : <Bell />}</Button>
      </div>
      <div className="mt-2 text-[11px] text-muted">출처 · {job.company} 채용 페이지 ({job.source})</div>
    </Card>
  );
}
