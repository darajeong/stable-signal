"use client";
/** 관심 공고 카드와 '다시 열기' — 공고 직접 분석 화면 아래 줄과 관심 공고 화면이 같이 쓴다 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Building2, BookmarkCheck, Compass, X } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { ANALYZE_KEY } from "@/components/dashboard/analyze-input";
import { Badge, Card, CompanyMark } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { COMPANIES } from "@/mocks/companies";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { matchJob } from "@/features/analysis";
import { recordId, removeRecord, setSaved, type JobRecord } from "@/features/job-history";
import { cn, fromNow } from "@/lib/utils";
import { toast } from "sonner";

const stamp = () => Date.now();

/** 기록 열기: 공고 검색의 공고는 공고 분석 화면(/jobs/공고id)으로, JD 직접 입력은 같은 본문으로 다시 분석(실행 화면 없이 바로 결과) */
export function useOpenRecord() {
  const router = useRouter();
  return React.useCallback((r: JobRecord, to: "day" | "match" = "day") => {
    if (r.kind === "catalog" && r.jobId) { router.push(`/jobs/${r.jobId}${to === "match" ? "?tab=match" : ""}`); return; }
    sessionStorage.setItem(ANALYZE_KEY, JSON.stringify({ text: r.text, segment: r.segment, source: r.source, filename: r.filename }));
    router.push(`/jobs/analyze?tab=${to}&instant=1&t=${stamp()}`);
  }, [router]);
}

/** 어디서 분석한 공고인지: 기록에 남긴 곳(via)이 있으면 그걸로, 없으면 공고 검색 공고는 search */
export const recordVia = (r: Pick<JobRecord, "kind" | "via">) => r.via ?? (r.kind === "catalog" ? "search" : "direct");

/** 저장 여부: 공고 검색의 공고는 관심 공고, JD 직접 입력은 기록의 saved */
export function useRecordSave() {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const isSaved = (r: Pick<JobRecord, "kind" | "jobId" | "id" | "saved">) => (r.kind === "catalog" && r.jobId ? d.favoriteJobs.includes(r.jobId) : r.saved);
  const toggle = (r: Pick<JobRecord, "kind" | "jobId" | "id" | "saved">) => {
    const on = !isSaved(r);
    update((dd) => r.kind === "catalog" && r.jobId
      ? { favoriteJobs: on ? [...dd.favoriteJobs, r.jobId] : dd.favoriteJobs.filter((x) => x !== r.jobId) }
      : { jobHistory: setSaved(dd.jobHistory, r.id, on) });
    toast(on ? "관심 공고에 저장했어요." : "저장을 해제했어요.", { description: on ? "직무 탐색 › 관심 공고에서 언제든 다시 열 수 있어요." : undefined });
  };
  return { isSaved, toggle };
}

/** 저장만 했고 한 번도 열지 않은 공고 검색 공고도 '저장한 분석'에 보이도록 기록 모양으로 만든다 */
export function useAllRecords() {
  const { d } = useUserData();
  return React.useMemo(() => {
    const list: JobRecord[] = (d.jobHistory ?? []).filter((r) => !r.brief).map((r) => { // 공고 글이 없는 기록은 분석을 열 수 없다
      if (r.kind !== "catalog" || !r.jobId) return r;
      const j = JOBS.find((x) => x.id === r.jobId);
      if (!j) return r;
      const m = matchJob({ jobId: j.id, userId: d.userId, roleKey: j.roleKey, version: currentVersion(j), projects: d.projects, profile: d.profile });
      return { ...r, requiredMet: m.requiredMet, requiredTotal: m.requiredTotal };
    });
    for (const id of d.favoriteJobs) {
      if (list.some((r) => r.jobId === id)) continue;
      const j = JOBS.find((x) => x.id === id);
      if (!j) continue;
      const v = currentVersion(j);
      const m = matchJob({ jobId: j.id, userId: d.userId, roleKey: j.roleKey, version: v, projects: d.projects, profile: d.profile });
      list.push({ id: recordId({ jobId: id }), kind: "catalog", jobId: id, companyName: COMPANIES.find((c) => c.id === j.companyId)?.name ?? "", title: v.title, roleKey: j.roleKey, segment: j.segment === "신입" ? "신입" : "경력", at: "", saved: true, requiredMet: m.requiredMet, requiredTotal: m.requiredTotal });
    }
    return list;
  }, [d.jobHistory, d.favoriteJobs, d.projects, d.profile, d.userId]);
}

export function RecordCard({ r, compact }: { r: JobRecord; compact?: boolean }) {
  const open = useOpenRecord();
  const { isSaved, toggle } = useRecordSave();
  const update = useData((s) => s.update);
  const saved = isSaved(r);
  const company = r.kind === "catalog" && r.jobId ? COMPANIES.find((c) => c.id === JOBS.find((j) => j.id === r.jobId)?.companyId) : COMPANIES.find((c) => c.name === r.companyName);
  return (
    <Card className={cn("group flex flex-col p-4 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]", compact && "p-3.5")}>
      <div className="flex items-start gap-3">
        <CompanyMark name={r.companyName || "?"} color={company?.color ?? "#71717a"} size={compact ? 32 : 40} />
        <button type="button" onClick={() => open(r, "day")} className="min-w-0 flex-1 text-left" aria-label={`${r.companyName} ${r.title} 공고 분석 열기`}>
          <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
            <span className="truncate">{r.companyName}</span>
            <Badge size="sm" tone={r.kind === "catalog" ? "outline" : "info"}>{recordVia(r) === "search" ? "검색한 공고" : "직접 분석"}</Badge>
          </div>
          <div className={cn("mt-0.5 leading-snug font-semibold group-hover:text-primary", compact ? "line-clamp-1 text-[14px]" : "line-clamp-2 text-[15px]")}>{r.title}</div>
        </button>
        <button type="button" onClick={() => toggle(r)} className="rounded-[8px] p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-pressed={saved} aria-label={saved ? "저장 해제" : "저장하기"}>
          {saved ? <BookmarkCheck className="size-[18px] text-primary" /> : <Bookmark className="size-[18px]" />}
        </button>
        {!saved && !compact && (
          <button type="button" onClick={() => { update((dd) => ({ jobHistory: removeRecord(dd.jobHistory, r.id) })); toast("기록에서 지웠어요."); }} className="rounded-[8px] p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="기록에서 지우기"><X className="size-[18px]" /></button>
        )}
      </div>
      {!compact && (
        <div className="mt-3 rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-fg-2">
          필수요건 {r.requiredTotal}개 중 <b className="num text-primary">{r.requiredMet}개</b> 근거 확인{/* 저장만 한 공고의 직무는 짐작이라 적지 않는다 */ r.at && ` · ${ROLES[r.roleKey]?.name ?? "직무"}`}
        </div>
      )}
      <div className={cn("mt-auto flex items-center gap-1.5", compact ? "pt-3" : "pt-4")}>
        {company && r.at
          ? <Link href={`/companies/${company.id}${r.kind === "catalog" && r.jobId ? `?job=${r.jobId}` : ""}`} className="flex-1"><Button size="xs" className="w-full"><Building2 />기업 분석</Button></Link>
          : <Button size="xs" className="flex-1" onClick={() => open(r, "day")}><Compass />{r.at ? "다시 분석" : "공고 분석"}</Button>}
      </div>
      {!compact && <div className="mt-2 text-[11px] text-muted">{r.at ? `${fromNow(r.at)} 분석` : "저장한 공고"}{r.source?.source ? ` · 출처 ${r.source.source}` : ""}</div>}
    </Card>
  );
}
