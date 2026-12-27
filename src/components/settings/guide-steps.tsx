/** 다른 서비스에서 연결을 만들 때 따라 하는 순서 (내 슬랙, 내 노션) */
import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-surface text-[12px] font-semibold text-primary">{n}</span>
      <div className="min-w-0 flex-1"><div className="text-[14px] font-medium">{title}</div><div className="mt-1 space-y-2 text-[13px] leading-relaxed text-fg-2">{children}</div></div>
    </li>
  );
}

/** 그 화면에서 누를 것을 순서대로. go는 눈에 띄는 단추(tone은 그 단추의 색), 나머지는 메뉴나 목록이다 */
export function Press({ items, tone = "bg-[#007a5a]" }: { items: { name: string; go?: boolean; note?: string }[]; tone?: string }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2" aria-label="차례로 누를 것">
      {items.map(({ name, go, note }, i) => (
        <li key={name} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted" aria-hidden />}
          {note && <span className="text-[12px] text-muted">{note}</span>}
          <span className={cn("rounded-[6px] border px-2 py-0.5 text-[12px] font-semibold", go ? cn("border-transparent text-white", tone) : "border-border bg-surface-2 text-fg")}>{name}</span>
        </li>
      ))}
    </ol>
  );
}
