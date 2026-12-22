"use client";
/** 공고 상세의 긴 한 페이지를 이루는 공용 조각: 항목 제목(AI 분석·공고 원문 표시)과 상단 바로가기 */
import * as React from "react";
import { FileText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export type SecDef = { id: string; label: string; kind?: "src" | "ai" | "wait" | "guide" | "mine"; desc?: string };

/** 'AI' 항목의 표시: AI가 실제로 썼을 때만 'AI 분석', 쓰는 중이면 '분석 중', 못 썼으면 미리 준비한 '기본 안내' */
export const aiSec = (s: SecDef, ai: { data: unknown; loading: boolean }): SecDef => ({ ...s, kind: ai.data ? "ai" : ai.loading ? "wait" : "guide" });

/** AI가 만든 내용 표시: 반짝이 + 'AI 분석' */
export function AiBadge({ label = "AI 분석" }: { label?: string }) {
  return <Badge tone="primary" size="sm" title="공고를 바탕으로 AI가 해석·추론한 내용이에요"><Sparkles />{label}</Badge>;
}
export function SrcBadge() {
  return <Badge tone="outline" size="sm" title="공고에 적힌 내용을 그대로 정리했어요"><FileText />공고 원문</Badge>;
}

export function Sec({ s, children }: { s: SecDef; children: React.ReactNode }) {
  return (
    <section id={`sec-${s.id}`} aria-labelledby={`sec-${s.id}-h`} className="scroll-mt-[calc(var(--app-header)+69px)]">
      <div className="mb-3">
        <h2 id={`sec-${s.id}-h`} className="flex items-center gap-2 text-[18px] font-semibold tracking-tight md:text-[20px]">{s.label}{s.kind === "ai" ? <AiBadge /> : s.kind === "src" ? <SrcBadge /> : s.kind === "wait" ? <Badge tone="outline" size="sm">AI 분석 중</Badge> : s.kind === "guide" ? <Badge tone="outline" size="sm" title="AI가 쓴 글이 아니라 직무별로 미리 준비한 글이에요">기본 안내</Badge> : null}</h2>
        {s.desc && <p className="mt-0.5 text-[13px] text-muted">{s.desc}</p>}
      </div>
      {children}
    </section>
  );
}

/** 긴 한 페이지에서 길 잃지 않게: 상단에 붙는 항목 바로가기 (지금 보는 항목 강조) */
export function JumpBar({ items }: { items: SecDef[] }) {
  const [active, setActive] = React.useState(items[0].id);
  React.useEffect(() => {
    const els = items.map((x) => document.getElementById(`sec-${x.id}`)).filter((x): x is HTMLElement => !!x);
    const target = els.find((element) => `#${element.id}` === window.location.hash);
    const restore = target ? requestAnimationFrame(() => target.scrollIntoView({ block: "start" })) : 0;
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActive(vis.target.id.slice(4));
    }, { rootMargin: "-136px 0px -55% 0px" });
    els.forEach((el) => io.observe(el));
    return () => { cancelAnimationFrame(restore); io.disconnect(); };
  }, [items]);
  return (
    <nav aria-label="항목 바로가기" className="sticky top-[var(--app-header)] z-20 -mx-1 border-b border-border bg-bg/90 px-1 py-2.5 backdrop-blur-md">
      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
        {items.map((x) => (
          <button key={x.id} type="button" aria-current={active === x.id ? "true" : undefined}
            onClick={() => { setActive(x.id); window.history.replaceState(null, "", `#sec-${x.id}`); document.getElementById(`sec-${x.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
            className={cn("shrink-0 rounded-full px-3 py-1.5 text-[13px] transition", active === x.id ? "bg-fg font-medium text-bg" : "text-fg-2 hover:bg-surface-2")}>
            {x.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
