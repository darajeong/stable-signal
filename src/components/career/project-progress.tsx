"use client";
/** 내 프로젝트 제목 아래: 프로젝트가 다 나온 것인지, 더 기다려야 하는지 알려 준다. 자료를 넣은 적이 없으면 보이지 않는다 */
import Link from "next/link";
import { CircleCheck, Clock3, Loader2, TriangleAlert } from "lucide-react";
import { useIngest } from "@/components/career/use-ingest";
import { Progress } from "@/components/ui/primitives";
import { readingOf } from "@/features/ingest";
import { linkName } from "@/features/read-link";
import { cn } from "@/lib/utils";
import { useUserData } from "@/stores/data";
import type { CareerDocument } from "@/types";

const nameOf = (doc: CareerDocument) => doc.title ?? (doc.url ? linkName(doc.url) : doc.name);
const names = (docs: CareerDocument[]) => `‘${nameOf(docs[0])}’${docs.length > 1 ? ` 외 ${docs.length - 1}개` : ""}`;

export function ProjectProgress({ count }: { count: number }) {
  const { d } = useUserData();
  const { run, busy } = useIngest();
  const { all, read, soon, stuck } = readingOf(d.documents);
  if (!all.length) return null;
  const now = d.documents.find((x) => x.id === busy[0]), left = soon[0] ?? stuck[0];
  const pct = run ? Math.round(((run.done + run.part) / run.total) * 100) : 0;
  const [icon, title, desc] = run
    ? [<Loader2 key="i" className="animate-spin text-primary" />, `프로젝트를 찾고 있어요 · ${pct}%`, `${now ? `지금 ‘${nameOf(now)}’ 자료를 읽어요. ` : ""}자료 ${run.total}개 가운데 ${run.done}개를 마쳤어요. 끝날 때까지 프로젝트가 더 늘어날 수 있어요.`]
    : soon.length
      ? [<Clock3 key="i" className="text-warning" />, `지금까지 찾은 프로젝트예요. 자료 ${soon.length}개는 아직 다 읽지 못했어요`, `${names(soon)} 자료는 잠깐 막혀 있어요. 이 화면을 열어 두면 저절로 이어서 읽고, 프로젝트가 더 늘어날 수 있어요.`]
      : stuck.length
        ? [<TriangleAlert key="i" className="text-warning" />, `자료 ${stuck.length}개는 읽지 못했어요. 기다려도 저절로 되지 않을 수 있어요`, `${names(stuck)} 자료를 확인해 주세요. 나머지 자료에서 찾은 프로젝트는 모두 나왔어요.`]
        : [<CircleCheck key="i" className="text-success" />, "자료를 모두 읽었어요. 더 기다리지 않아도 돼요", `넣은 자료 ${read.length}개에서 찾은 프로젝트가 모두 나왔어요.`];
  return (
    <div role="status" className={cn("mt-4 flex items-start gap-3 rounded-[12px] border border-border px-4 py-3.5", run ? "bg-primary-surface/40" : "bg-surface")}>
      <span className="mt-0.5 shrink-0 [&_svg]:size-[18px]" aria-hidden>{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold">{title}</div>
        <p className="mt-0.5 text-[12.5px] text-fg-2 [overflow-wrap:anywhere]">{desc}</p>
        {run && <Progress value={pct} label="프로젝트 찾기 진행률" className="mt-2.5" />}
        {!run && <p className="mt-0.5 text-[12px] text-muted">프로젝트 {count}개는 ‘분석 완료’와 ‘일부만 읽음’ 자료, 직접 추가한 것을 합한 수예요.</p>}
      </div>
      {!run && left && <Link href={`/career/experience?doc=${encodeURIComponent(left.id)}#career-materials`} className="shrink-0 text-[13px] font-medium text-primary hover:underline">자료 보기</Link>}
    </div>
  );
}
