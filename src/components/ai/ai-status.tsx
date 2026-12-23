"use client";
/** AI가 쓰는 중인지, 연결하지 못해 기본 내용을 보여 주는지 알리는 한 줄. 잘 되면 아무것도 보여 주지 않는다 */
import { LoaderCircle, RotateCw, TriangleAlert } from "lucide-react";
import type { SiteAi } from "@/features/site-ai/use-site-ai";
import { cn } from "@/lib/utils";

export function AiStatus({ ai, doing, fallback, wait = "10~30초쯤 걸려요.", className }: { ai: Pick<SiteAi<unknown>, "state" | "retry">; doing: string; fallback: string; /** 얼마나 걸리는지 */ wait?: string; className?: string }) {
  const { state, retry } = ai;
  const box = cn("flex items-start gap-2 rounded-[12px] px-4 py-3 text-[13px] leading-relaxed [&>svg]:mt-[3px]", className);
  if (state.status === "loading") return (
    <div role="status" className={cn(box, "bg-primary-surface text-fg")}>
      <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
      <span className="min-w-0 flex-1"><b className="font-semibold">{doing}</b> {state.waking ? "서버를 깨우는 중이라 1분쯤 걸려요." : wait}</span>
    </div>
  );
  if (state.status === "off") return (
    <div role="status" className={cn(box, "bg-warning-surface/60")}>
      <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden />
      <span className="min-w-0 flex-1">{state.message} {fallback}</span>
      <button type="button" onClick={retry} className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline"><RotateCw className="size-3.5" aria-hidden />다시 시도</button>
    </div>
  );
  return null;
}
