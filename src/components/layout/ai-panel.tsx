"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUp, ExternalLink, FileInput, Trash2, X } from "lucide-react";
import { useUI } from "@/stores/ui";
import { useData, useMe, type ChatMessage } from "@/stores/data";
import { contextFromPath, respond, suggestions } from "@/features/ai-chat";
import { Sig } from "@/components/brand/sig";
import { Badge, SimBadge } from "@/components/ui/primitives";
import { cn, uid } from "@/lib/utils";
import { toast } from "sonner";

export const APPLY_EVENT = "ss:apply-to-doc";

export function AIChat({ compact }: { compact?: boolean }) {
  const path = usePathname();
  const { data, user } = useMe();
  const update = useData((s) => s.update);
  const ctx = contextFromPath(path, data);
  const [input, setInput] = React.useState("");
  const [typing, setTyping] = React.useState(false);
  const listRef = React.useRef<HTMLDivElement>(null);
  const draft = useUI((s) => s.aiDraft);
  const consume = useUI((s) => s.consumeDraft);
  const chat = data?.chat ?? [];

  const send = React.useCallback((text: string) => {
    if (!text.trim() || !data) return;
    const u: ChatMessage = { id: uid("msg"), role: "user", text, at: new Date().toISOString(), context: ctx.label };
    update((d) => ({ chat: [...d.chat, u].slice(-60) }));
    setInput("");
    setTyping(true);
    setTimeout(() => {
      const d = useData.getState().byUser[useData.getState().currentUserId];
      const a = respond(text, ctx, d, user.name);
      update((dd) => ({ chat: [...dd.chat, { ...a, context: ctx.label }].slice(-60) }));
      setTyping(false);
    }, 650 + Math.random() * 500);
  }, [ctx, data, update, user.name]);

  React.useEffect(() => { if (draft) { const d = consume(); if (d) send(d); } }, [draft, consume, send]);
  React.useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [chat.length, typing]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <span className="text-[11px] text-muted">현재 맥락</span>
        <Badge tone="primary" size="sm" className="max-w-[220px] truncate">{ctx.label}</Badge>
        <span className="ml-auto text-[11px] text-muted">말투 · {ctx.tone}</span>
      </div>
      <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 scroll-thin">
        {chat.length === 0 && (
          <div className="flex flex-col items-center pt-6 text-center">
            <Sig size={72} mood="happy" animate />
            <div className="mt-3 text-[15px] font-semibold">안녕하세요, {user.name.slice(1)}님. 시그예요.</div>
            <p className="mt-1 max-w-[280px] text-[13px] text-muted">지금 보고 있는 화면의 기업·직무·문서를 이해하고 도와드릴게요.</p>
          </div>
        )}
        {chat.map((m) => (
          <div key={m.id} className={cn("flex gap-2.5", m.role === "user" && "flex-row-reverse")}>
            {m.role === "assistant" && <Sig size={28} mood="calm" className="mt-0.5 shrink-0" />}
            <div className={cn("max-w-[85%] rounded-[14px] px-3.5 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap", m.role === "user" ? "bg-fg text-bg" : "border border-border bg-surface-2 text-fg")}>
              {m.text}
              {(m.actions?.length || m.evidence?.length) ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {m.actions?.map((a) => (
                    <button key={a.label} onClick={() => { window.dispatchEvent(new CustomEvent(APPLY_EVENT, { detail: a.payload })); toast.success("현재 문서에 반영했어요.", { description: "경력기술서 편집 화면에서 확인할 수 있어요." }); }} className="inline-flex h-7 items-center gap-1 rounded-[7px] bg-primary px-2.5 text-[12px] font-medium text-primary-fg"><FileInput className="size-3.5" />{a.label}</button>
                  ))}
                  {m.evidence?.map((e) => (
                    <Link key={e.href} href={e.href} className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-border bg-surface px-2.5 text-[12px] text-fg-2 hover:text-fg"><ExternalLink className="size-3" />{e.label}</Link>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ))}
        {typing && (
          <div className="flex items-center gap-2.5">
            <Sig size={28} mood="working" />
            <div className="flex gap-1 rounded-[14px] border border-border bg-surface-2 px-3.5 py-3">
              {[0, 1, 2].map((i) => <span key={i} className="size-1.5 rounded-full bg-muted animate-pulse-dot" style={{ animationDelay: `${i * 0.18}s` }} />)}
            </div>
          </div>
        )}
      </div>
      <div className="border-t border-border p-3">
        <div className="mb-2 flex gap-1.5 overflow-x-auto scroll-thin">
          {suggestions(ctx).map((s) => (
            <button key={s} onClick={() => send(s)} className="h-7 shrink-0 rounded-full border border-border bg-surface px-2.5 text-[12px] text-fg-2 hover:border-primary hover:text-primary">{s}</button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2 rounded-[12px] border border-border bg-surface p-1.5 focus-within:border-primary focus-within:ring-4 focus-within:ring-[var(--ring)]">
          <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); } }} rows={compact ? 1 : 2} placeholder="시그에게 물어보세요" className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-[14px] outline-none placeholder:text-muted" aria-label="메시지 입력" />
          <button type="submit" disabled={!input.trim()} className="inline-flex size-8 items-center justify-center rounded-[9px] bg-primary text-primary-fg disabled:opacity-40" aria-label="보내기"><ArrowUp className="size-4" /></button>
        </form>
        <div className="mt-2 flex items-center justify-between">
          <SimBadge label="Mock 응답 · LLM 미연결" />
          {chat.length > 0 && <button onClick={() => update(() => ({ chat: [] }))} className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-fg"><Trash2 className="size-3" />대화 지우기</button>}
        </div>
      </div>
    </div>
  );
}

/** AI 매니저: 오른쪽 아래 '?' 버튼을 누르면 채팅 창이 뜬다 (휴대폰은 하단 메뉴의 AI 매니저 버튼, 창은 전체 화면) */
export function AIPanel() {
  const { aiPanelOpen, setAiPanel } = useUI();
  React.useEffect(() => {
    if (!aiPanelOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setAiPanel(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [aiPanelOpen, setAiPanel]);
  return (
    <>
      <button
        type="button"
        onClick={() => setAiPanel(!aiPanelOpen)}
        aria-expanded={aiPanelOpen}
        aria-controls="ai-manager"
        aria-label={aiPanelOpen ? "AI 매니저 닫기" : "AI 매니저에게 물어보기"}
        title={aiPanelOpen ? "닫기" : "AI 매니저에게 물어보기"}
        className="fixed right-6 bottom-6 z-[61] hidden size-14 items-center justify-center rounded-full bg-fg text-bg shadow-pop transition hover:scale-105 active:scale-95 lg:inline-flex"
      >
        {aiPanelOpen ? <X className="size-6" /> : <span className="text-[24px] leading-none font-bold">?</span>}
      </button>
      {aiPanelOpen && (
        <section
          id="ai-manager"
          role="dialog"
          aria-label="AI 매니저"
          className="fixed inset-0 z-[60] flex animate-slide-up flex-col overflow-hidden bg-surface shadow-pop sm:inset-auto sm:right-6 sm:bottom-24 sm:h-[min(640px,calc(100dvh-140px))] sm:w-[400px] sm:rounded-[20px] sm:border sm:border-border max-lg:sm:bottom-[88px]"
        >
          <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
            <Sig size={30} mood="happy" />
            <div className="flex-1">
              <div className="text-[14px] font-semibold">AI 커리어 매니저 시그</div>
              <div className="text-[11px] text-muted">궁금한 걸 물어보세요 · 이전 대화가 유지돼요</div>
            </div>
            <button onClick={() => setAiPanel(false)} className="rounded-[8px] p-1.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label="닫기"><X className="size-4" /></button>
          </div>
          <div className="min-h-0 flex-1"><AIChat /></div>
        </section>
      )}
    </>
  );
}
