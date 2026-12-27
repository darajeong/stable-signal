"use client";
/** 직접 넣은 공고로 준비할 때 지원서·면접 화면 위에 두는 줄. 예시 공고의 JourneyBar와 같은 모양이다 */
import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Compass, FileText, ListChecks, Mic, PenLine, X } from "lucide-react";
import { CompanyMark } from "@/components/ui/primitives";
import { useOpenRecord } from "@/components/jobs/job-records";
import { myPostingFor, withRecord, type MyPosting } from "@/features/my-posting";
import { COMPANIES } from "@/mocks/companies";
import { useUserData } from "@/stores/data";
import { cn } from "@/lib/utils";

/** 주소의 ?record= 로 어떤 공고로 준비 중인지 읽는다 */
export function useMyPosting(): MyPosting | undefined {
  const id = useSearchParams().get("record");
  const { d } = useUserData();
  return React.useMemo(() => myPostingFor(d, id), [d, id]);
}

const STAGES = [
  { key: "cover", icon: PenLine, t: "자기소개서", href: "/studio/cover-letter" },
  { key: "resume", icon: FileText, t: "경력기술서", href: "/studio/resume/write" },
  { key: "questions", icon: ListChecks, t: "예상 질문", href: "/interview/questions" },
  { key: "practice", icon: Mic, t: "모의 면접", href: "/interview/practice" },
] as const;
const PILL = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] transition";

/** 준비 단계로 가는 단추들 */
export function PostingStages({ my, current }: { my: MyPosting; current?: (typeof STAGES)[number]["key"] }) {
  const open = useOpenRecord();
  return (
    <ol className="no-scrollbar flex items-center gap-1 overflow-x-auto" aria-label="준비 단계">
      <li className="flex shrink-0 items-center gap-1"><button type="button" onClick={() => open(my.record)} className={cn(PILL, "text-fg-2 hover:bg-surface-2")}><Compass className="size-3.5" />공고 분석</button><span className="text-muted" aria-hidden>›</span></li>
      {STAGES.map((s, i) => (
        <li key={s.key} className="flex shrink-0 items-center gap-1">
          <Link href={withRecord(s.href, my.record.id)} aria-current={s.key === current ? "step" : undefined} className={cn(PILL, s.key === current ? "bg-fg font-semibold text-bg" : "text-fg-2 hover:bg-surface-2")}><s.icon className="size-3.5" />{s.t}</Link>
          {i < STAGES.length - 1 && <span className="text-muted" aria-hidden>›</span>}
        </li>
      ))}
    </ol>
  );
}

export function MyPostingBar({ my, current }: { my: MyPosting; current: (typeof STAGES)[number]["key"] }) {
  const path = usePathname();
  const sp = useSearchParams();
  const rest = new URLSearchParams(sp.toString());
  rest.delete("record");
  const clear = rest.size ? `${path}?${rest}` : path;
  return (
    <div className="mb-6 flex flex-col gap-3 rounded-[14px] border border-border bg-surface px-4 py-3 md:flex-row md:items-center">
      <div className="flex min-w-0 items-center gap-2.5">
        <CompanyMark name={my.record.companyName} color={COMPANIES.find((c) => c.id === my.companyId)?.color ?? "#71717a"} size={30} className="rounded-[8px]" />
        <div className="min-w-0"><div className="truncate text-[13.5px] font-semibold">{my.record.companyName} · {my.record.title}</div><div className="text-[11.5px] text-muted">이 공고로 준비 중</div></div>
        <Link href={clear} className="ml-1 rounded-[6px] p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label="공고 기준 해제" title="공고 기준 해제"><X className="size-3.5" /></Link>
      </div>
      <div className="min-w-0 md:ml-auto"><PostingStages my={my} current={current} /></div>
    </div>
  );
}
