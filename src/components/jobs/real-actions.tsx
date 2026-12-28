"use client";
/** 실제 공고 카드의 저장·변경 알림·비교. 예시 공고 카드와 같은 일을 한다 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ANALYZE_KEY } from "@/components/dashboard/analyze-input";
import { CompareDialog } from "@/components/jobs/compare";
import { readState, wakeBackend, type RealPosting } from "@/features/backend/client";
import { samePosting, unwatchReal, watchReal } from "@/features/backend/real-postings";
import { useAccountId } from "@/features/backend/use-backend";
import { setSaved, upsertRecord } from "@/features/job-history";
import type { RealJob } from "@/features/real-jobs/boards";
import { importRealJob } from "@/features/real-jobs/client";
import { jobGroupOf } from "@/features/real-jobs/groups";
import { jobTitleOf, judgeText, realRecord, savedRecord } from "@/features/real-jobs/record";
import { entryLink } from "@/lib/entry-navigation";
import { fromNow } from "@/lib/utils";
import { useData, useUserData } from "@/stores/data";

const why = (error: unknown) => (error instanceof Error ? error.message : "잠시 후 다시 눌러 주세요.");
const text = (job: RealJob) => ({ queryKey: ["real-job-text", job.id], queryFn: () => importRealJob(job), staleTime: 10 * 60_000, retry: 1 });

/** 관심 공고에 저장. 공고가 내려가도 볼 수 있게 본문까지 저장한다 */
export function useSaveReal() {
  const { d } = useUserData();
  const update = useData((s) => s.update), client = useQueryClient();
  const [busy, setBusy] = React.useState("");
  const toggle = async (job: RealJob) => {
    const old = savedRecord(d.jobHistory, job);
    if (old) {
      update((dd) => ({ jobHistory: setSaved(dd.jobHistory, old.id, false) }));
      toast("저장을 해제했어요.");
      return;
    }
    if (busy) return;
    setBusy(job.id);
    try {
      const record = realRecord(d, job, await client.fetchQuery(text(job)));
      // 전에 분석한 공고면 그 기록은 그대로 두고 저장만 한다
      update((dd) => ({ jobHistory: dd.jobHistory?.some((r) => r.id === record.id) ? setSaved(dd.jobHistory, record.id, true) : upsertRecord(dd.jobHistory, { ...record, saved: true }) }));
      toast("관심 공고에 저장했어요.", { description: "직무 탐색 › 관심 공고에서 언제든 다시 열 수 있어요." });
    } catch (error) { toast.error("저장하지 못했어요.", { description: why(error) }); } finally { setBusy(""); }
  };
  return { isSaved: (job: RealJob) => !!savedRecord(d.jobHistory, job), busy, toggle };
}

/** 공고 본문을 가져와 '공고 직접 분석'으로 넘긴다. 공고 검색과 홈의 추천 공고가 같이 쓴다 */
export function useAnalyzeReal() {
  const { d } = useUserData();
  const router = useRouter();
  const [opening, setOpening] = React.useState<string | null>(null);
  const analyze = async (job: RealJob) => {
    if (opening) return;
    setOpening(job.id);
    try {
      const posting = await importRealJob(job);
      sessionStorage.setItem(ANALYZE_KEY, JSON.stringify({
        text: posting.text, segment: job.entry ? "신입" : job.years ? "경력" : d.profile.segment || "경력",
        source: { source: posting.source, url: job.url, company: posting.company },
      }));
      router.push(`/jobs/analyze?t=${Date.now()}`); // 같은 화면이 열려 있어도 새 분석이 시작되게 때를 붙인다
    } catch (error) {
      toast.error((error as Error).message, { action: { label: "원문 보기", onClick: () => window.open(job.url, "_blank", "noopener,noreferrer") } });
    } finally { setOpening(null); }
  };
  return { analyze, opening };
}

/** 변경 알림. 켜면 서버가 매일 아침 그 공고를 다시 읽는다 (backend/app/recheck.py) */
export function useWatchReal() {
  const accountId = useAccountId(), router = useRouter(), client = useQueryClient();
  const queryKey = ["real-watched", accountId];
  const { data } = useQuery({ queryKey, enabled: !!accountId, staleTime: 60_000, retry: 1, queryFn: async () => { await wakeBackend(); return (await readState(accountId!)).real_postings ?? []; } });
  const [busy, setBusy] = React.useState("");
  const of = (job: RealJob) => data?.find((p) => p.url === job.url || samePosting(p.url, job.importUrl));
  const put = (fn: (list: RealPosting[]) => RealPosting[]) => client.setQueryData<RealPosting[]>(queryKey, (list) => fn(list ?? []));
  const toggle = async (job: RealJob) => {
    if (!accountId) {
      toast("로그인하면 변경 알림을 켤 수 있어요.", { description: "매일 아침 공고를 다시 읽고 바뀐 점을 알려 드리려면 계정이 필요해요.", action: { label: "로그인", onClick: () => router.push(entryLink("/login", "/jobs?tab=real")) } });
      return;
    }
    if (busy) return;
    setBusy(job.id);
    const now = of(job);
    try {
      await wakeBackend();
      if (now) {
        await unwatchReal(now.job_id);
        put((list) => list.filter((p) => p.job_id !== now.job_id));
        toast("변경 알림을 껐어요.");
      } else {
        const made = await watchReal(accountId, job.importUrl);
        put((list) => [...list.filter((p) => p.job_id !== made.job_id), made]);
        toast("변경 알림을 켰어요.", { description: "매일 아침 공고를 다시 읽고, 바뀌거나 마감되면 홈에서 알려 드려요. 내 슬랙으로 알림을 받고 있으면 슬랙으로도 보내요." });
      }
    } catch (error) { toast.error(now ? "변경 알림을 끄지 못했어요." : "변경 알림을 켜지 못했어요.", { description: why(error) }); } finally { setBusy(""); }
  };
  return { on: (job: RealJob) => !!of(job), count: data?.length ?? 0, signedIn: !!accountId, busy, toggle };
}

const NONE = <span className="text-muted">찾지 못했어요</span>;
/** 공고에 적힌 것과, 본문을 읽어 내 경력과 맞춰 본 것을 나란히 */
export function RealCompare({ jobs, open, onOpenChange, onClear }: { jobs: RealJob[]; open: boolean; onOpenChange: (v: boolean) => void; onClear: () => void }) {
  const { d } = useUserData();
  const texts = useQueries({ queries: jobs.map((job) => ({ ...text(job), enabled: open })) });
  const judged = jobs.map((job, i) => { const posting = texts[i]?.data; return posting ? judgeText(d, { company: job.company, title: jobTitleOf(job), text: posting.text }).match : undefined; });
  const read = (fn: (m: NonNullable<(typeof judged)[number]>) => React.ReactNode) => judged.map((m, i) => (m ? fn(m) : <span key={jobs[i].id} className="text-muted">{texts[i]?.isError ? "본문을 읽지 못했어요" : "읽는 중…"}</span>));
  return (
    <CompareDialog open={open} onOpenChange={onOpenChange} onClear={onClear} desc="공고에 적힌 조건과 내 경력에서 찾은 근거를 나란히 비교해요." rows={[
      ["기업 · 직무", jobs.map((j) => <div key={j.id}><div className="font-semibold">{j.company}</div><a href={j.url} target="_blank" rel="noreferrer" className="text-fg-2 underline-offset-2 hover:text-primary hover:underline">{jobTitleOf(j)}</a></div>)],
      ["산업", jobs.map((j) => j.industry)],
      ["직무 분류", jobs.map((j) => jobGroupOf(j.title))],
      ["요구 경력", jobs.map((j) => (j.type === "인턴" ? "인턴" : j.entry ? "신입" : j.years ? `${j.years}년 이상` : NONE))],
      ["고용 형태", jobs.map((j) => j.type ?? NONE)],
      ["근무 형태", jobs.map((j) => [j.place, j.remote].filter(Boolean).join(" · "))],
      ["올라온 때", jobs.map((j) => fromNow(j.on))],
      ["하는 일", jobs.map((j) => j.summary ?? NONE)],
      ["필수요건 근거", read((m) => (m.requiredTotal ? <b key={m.jobId} className="num text-primary">{m.requiredMet}/{m.requiredTotal}</b> : NONE))],
      ["확인 필요", read((m) => `${m.toConfirm.length + m.gaps.length}건`)],
      ["대표 프로젝트", read((m) => m.topProjects[0]?.project.name ?? "-")],
    ]} />
  );
}
