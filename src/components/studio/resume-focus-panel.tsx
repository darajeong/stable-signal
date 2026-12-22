"use client";
/** 이 공고의 핵심: 공고가 중점으로 보는 역량마다 지금 문서에 근거가 있는지 보여 주고, 누르면 그 역량을 채우는 제안으로 간다 */
import * as React from "react";
import { ArrowRight, Check, ChevronDown, Minus, Sparkles, X } from "lucide-react";
import { Badge, Card } from "@/components/ui/primitives";
import { Skeleton } from "@/components/ui/primitives";
import { AiStatus } from "@/components/ai/ai-status";
import type { SiteAi } from "@/features/site-ai/use-site-ai";
import type { FocusPoint, FocusStatus } from "@/features/resume-focus";
import { cn } from "@/lib/utils";

const MARK: Record<FocusStatus, { icon: React.ReactNode; tone: "success" | "warning" | "error" }> = {
  있음: { icon: <Check />, tone: "success" }, 약함: { icon: <Minus />, tone: "warning" }, 없음: { icon: <X />, tone: "error" },
};
export const FOCUS_NO = ["①", "②", "③", "④", "⑤"];

export function ResumeFocusPanel({ ai, companyName, points, linked, unread, order, generic, onSuggestion, onFill }: {
  ai: SiteAi<unknown>; companyName: string; points: Omit<FocusPoint, "comp">[];
  /** 핵심마다 연결된 수정 제안 id (없으면 undefined) */
  linked: (string | undefined)[];
  /** 역량으로 나눌 수 없는 필수 요건 (예: 자격 면허) */
  unread: string[];
  order: { name: string; inDoc: boolean }[];
  /** JD 본문이 없어 직무 유형의 일반 요건으로 본 경우 */
  generic: boolean;
  onSuggestion: (id: string) => void; onFill: (p: Omit<FocusPoint, "comp">) => void;
}) {
  const [open, setOpen] = React.useState(true);
  const ok = points.filter((p) => p.status === "있음").length;
  return (
    <Card className="mb-5 overflow-hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 px-5 py-3.5 text-left hover:bg-surface-2/40">
        <Sparkles className="size-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 text-[15px] font-semibold">{ai.data ? "AI가 본 " : ""}{companyName} 공고의 핵심 <span className="ml-1 text-[13px] font-normal text-muted">{ai.loading ? "AI가 공고와 문서를 견줘 보고 있어요" : points.length ? `${points.length}개 중 ${ok}개는 지금 문서에 근거가 있어요` : "역량을 찾지 못했어요"}</span></span>
        <ChevronDown className={cn("size-4 text-muted transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-border px-5 py-4">
          <AiStatus ai={ai} doing="AI가 공고와 지금 문서, 내 경험을 함께 읽고 있어요." fallback="지금 보이는 건 낱말로 맞춰 본 기본 결과예요." className="mb-3" />
          {generic && <p className="mb-3 text-[12px] text-warning">공고 본문이 없어서 이 직무의 일반적인 요건으로 봤어요. 공고(JD)를 넣으면 더 정확해져요.</p>}
          {ai.loading && <Skeleton className="h-40" />}
          {!ai.loading && points.length === 0 && <p className="text-[13px] text-muted">공고에서 알아볼 수 있는 역량이 없어요. 자격 요건이 들어 있는 본문을 넣어 주세요.</p>}
          <ol className="divide-y divide-border/70">
            {points.map((p, i) => {
              const act = p.status === "있음" ? null : linked[i] ? { text: "수정 제안 보기", run: () => onSuggestion(linked[i]!) } : p.candidateIds.length ? { text: "이 경험 넣기", run: () => onFill(p) } : null;
              return (
                <li key={`${i}-${p.label}`} className="grid gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0 md:grid-cols-[210px_1fr_auto] md:items-center">
                  <div className="flex items-center gap-2"><span className="text-[14px] font-semibold text-primary">{FOCUS_NO[i]}</span><span className="text-[14px] font-semibold">{p.label}</span><Badge size="sm" tone={MARK[p.status].tone}>{MARK[p.status].icon}{p.status}</Badge></div>
                  <div className="min-w-0 text-[13px]"><div>{p.note}</div>{p.quote && <div className="truncate text-[12px] text-muted" title={p.quote}>{generic ? "일반 요건" : p.must ? "공고 필수" : "공고 우대"} · {p.quote}</div>}</div>
                  {act && <button type="button" onClick={act.run} className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">{act.text}<ArrowRight className="size-3.5" /></button>}
                </li>
              );
            })}
          </ol>
          {unread.length > 0 && <p className="mt-3 text-[12px] text-muted">직접 확인할 요건: {unread.join(" / ")}</p>}
          {order.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-3 text-[12px]">
              <span className="mr-1 font-semibold">추천 프로젝트 순서</span>
              {order.map((o, i) => <React.Fragment key={o.name}>{i > 0 && <span className="text-muted" aria-hidden>›</span>}<span className={cn("rounded-full border px-2.5 py-1", o.inDoc ? "border-border" : "border-dashed border-border text-muted")}>{i + 1}. {o.name}{!o.inDoc && " (문서에 없음)"}</span></React.Fragment>)}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
