"use client";
/** 공고 상세와 기업 분석의 긴 한 페이지를 이루는 공용 조각: 항목 제목(AI 분석·공고 원문 표시)과 상단 바로가기 */
import * as React from "react";
import { FileText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export type SecDef = { id: string; label: string; kind?: "src" | "ai" | "wait" | "guide" | "mine"; desc?: string; /** 공고가 아닌 화면(기업 분석)의 표시 */ badge?: React.ReactNode };

/** 'AI' 항목의 표시: AI가 실제로 썼을 때만 'AI 분석', 쓰는 중이면 '분석 중', 못 썼으면 미리 준비한 '기본 안내' */
export const aiSec = (s: SecDef, ai: { data: unknown; loading: boolean }): SecDef => ({ ...s, kind: ai.data ? "ai" : ai.loading ? "wait" : "guide" });

/** AI가 만든 내용 표시: 반짝이 + 'AI 분석' */
export function AiBadge({ label = "AI 분석", title = "공고를 바탕으로 AI가 해석·추론한 내용이에요" }: { label?: string; title?: string }) {
  return <Badge tone="primary" size="sm" title={title}><Sparkles />{label}</Badge>;
}
export function SrcBadge({ label = "공고 원문", title = "공고에 적힌 내용을 그대로 정리했어요" }: { label?: string; title?: string }) {
  return <Badge tone="outline" size="sm" title={title}><FileText />{label}</Badge>;
}

export function Sec({ s, children }: { s: SecDef; children: React.ReactNode }) {
  return (
    <section id={`sec-${s.id}`} aria-labelledby={`sec-${s.id}-h`} className="scroll-mt-[calc(var(--app-header)+69px)]">
      <div className="mb-3">
        <h2 id={`sec-${s.id}-h`} className="flex items-center gap-2 text-[18px] font-semibold tracking-tight md:text-[20px]">{s.label}{s.badge ?? (s.kind === "ai" ? <AiBadge /> : s.kind === "src" ? <SrcBadge /> : s.kind === "wait" ? <Badge tone="outline" size="sm">AI 분석 중</Badge> : s.kind === "guide" ? <Badge tone="outline" size="sm" title="AI가 쓴 글이 아니라 직무별로 미리 준비한 글이에요">기본 안내</Badge> : null)}</h2>
        {s.desc && <p className="mt-0.5 text-[13px] text-muted">{s.desc}</p>}
      </div>
      {children}
    </section>
  );
}

/** 긴 한 페이지에서 길 잃지 않게: 상단에 붙는 항목 바로가기 (지금 보는 항목 강조). start: 처음 열 때 보여 줄 항목 */
export function JumpBar({ items, start, className }: { items: SecDef[]; start?: string | null; className?: string }) {
  const [active, setActive] = React.useState(items[0].id);
  const nav = React.useRef<HTMLElement>(null);
  const row = React.useRef<HTMLDivElement>(null);
  const picked = React.useRef(false); // 눌러서 고른 항목은 직접 스크롤하기 전까지 그대로 둔다
  const ids = items.map((x) => x.id).join(" ");
  React.useEffect(() => {
    const els = ids.split(" ").map((id) => document.getElementById(`sec-${id}`)).filter((x): x is HTMLElement => !!x);
    const target = els.find((el) => `#${el.id}` === window.location.hash) ?? (window.location.hash ? undefined : els.slice(1).find((el) => el.id === `sec-${start}`));
    let frame = 0;
    const restore = target ? requestAnimationFrame(() => { picked.current = true; setActive(target.id.slice(4)); target.scrollIntoView({ block: "start" }); }) : 0;
    const read = () => {
      frame = 0;
      if (picked.current || !nav.current) return;
      const line = nav.current.getBoundingClientRect().bottom + 60;
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const now = end ? els.at(-1) : els.filter((el) => el.getBoundingClientRect().top <= line).at(-1) ?? els[0];
      if (now) setActive(now.id.slice(4));
    };
    const onScroll = () => { frame ||= requestAnimationFrame(read); };
    const release = () => { picked.current = false; };
    const by = ["wheel", "touchmove", "keydown", "mousedown"] as const;
    window.addEventListener("scroll", onScroll, { passive: true });
    by.forEach((name) => window.addEventListener(name, release, { passive: true }));
    return () => {
      cancelAnimationFrame(restore); cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      by.forEach((name) => window.removeEventListener(name, release));
    };
  }, [ids, start]);
  // 휴대폰처럼 막대가 화면보다 길 때: 지금 보는 항목이 막대 안에 보이게 옆으로 민다
  React.useEffect(() => {
    const box = row.current, on = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && on && box.scrollWidth > box.clientWidth) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [active]);
  return (
    <nav ref={nav} aria-label="항목 바로가기" className={cn("sticky top-[var(--app-header)] z-20 -mx-1 border-b border-border bg-bg/90 px-1 py-2.5 backdrop-blur-md", className)}>
      <div ref={row} className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
        {items.map((x) => (
          <button key={x.id} type="button" aria-current={active === x.id ? "true" : undefined}
            onClick={() => { picked.current = true; setActive(x.id); window.history.replaceState(null, "", `#sec-${x.id}`); document.getElementById(`sec-${x.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
            className={cn("shrink-0 rounded-full px-3 py-1.5 text-[13px] transition", active === x.id ? "bg-fg font-medium text-bg" : "text-fg-2 hover:bg-surface-2")}>
            {x.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
