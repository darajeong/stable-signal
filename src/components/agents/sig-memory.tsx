"use client";
/**
 * 시그의 기억 (backend/app/store.py memories).
 * - RejectBox: 거절할 때 이유를 고르거나 적으면 시그가 기억했다가 다음 글에 반영한다. '그만 알려 주세요'는 그 공고의 새 소식을 멈춘다.
 * - MemoryList: 지금 기억하는 것. 사용자가 직접 더하고 지운다.
 */
import * as React from "react";
import { Brain, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { addMemory, forgetMemory, type BackendMemory, type Rejection, type SessionKind } from "@/features/backend/client";
import { cn } from "@/lib/utils";

export const WISHES = ["더 짧게 써 주세요", "숫자로 된 성과를 앞에 써 주세요", "말투를 더 부드럽게 써 주세요"];
const MAX = 200;
const input = "h-9 min-w-0 flex-1 rounded-[9px] border border-border bg-surface px-3 text-[13px] outline-none focus-visible:border-primary";

export function RejectBox({ busy, onReject, onCancel }: { busy: boolean; onReject: (r: Rejection) => void; onCancel: () => void }) {
  const [picked, setPicked] = React.useState<string[]>([]);
  const [text, setText] = React.useState("");
  const [mute, setMute] = React.useState(false);
  const feedback = [...picked, text.trim()].filter(Boolean).join(". ").slice(0, MAX);
  const chip = (on: boolean) => cn("h-8 rounded-full border px-3 text-[13px] transition", on ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg-2 hover:border-primary hover:text-primary");
  return (
    <div className="space-y-3 rounded-[12px] border border-primary/40 bg-primary-surface/40 p-4" role="group" aria-label="거절하는 이유">
      <p className="text-[13px] font-semibold">어떤 점이 아쉬웠나요? <span className="font-normal text-fg-2">시그가 기억했다가 다음부터 반영해요.</span></p>
      <div className="flex flex-wrap gap-1.5">
        {WISHES.map((wish) => (
          <button key={wish} type="button" aria-pressed={picked.includes(wish)} className={chip(picked.includes(wish))}
            onClick={() => setPicked((list) => (list.includes(wish) ? list.filter((w) => w !== wish) : [...list, wish]))}>{wish}</button>
        ))}
        <button type="button" aria-pressed={mute} className={chip(mute)} onClick={() => setMute((on) => !on)}>이 공고는 그만 알려 주세요</button>
      </div>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder="직접 적기 (예: 영어 경험을 꼭 넣어 주세요)" aria-label="아쉬운 점 직접 적기" className={cn(input, "w-full")} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} loading={busy} onClick={() => onReject({ feedback, mute })}>{feedback || mute ? "기억하고 거절하기" : "이유 없이 거절하기"}</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>돌아가기</Button>
      </div>
    </div>
  );
}

export function MemoryList({ userId, memories, session, onChange }: { userId: string; memories: BackendMemory[]; session?: SessionKind; onChange: () => Promise<unknown> }) {
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await work(); await onChange(); toast.success(done); return true; }
    catch (e) { toast.error("저장하지 못했어요.", { description: e instanceof Error ? e.message : String(e) }); return false; }
    finally { setBusy(false); }
  };
  return (
    <section className="rounded-[12px] border border-border bg-surface-2/50 p-3.5" aria-label="시그가 기억하는 것">
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold"><Brain className="size-4 text-primary" />시그가 기억하는 것</h3>
      {memories.length ? (
        <ul className="mt-2 space-y-1.5">
          {memories.map((m) => (
            <li key={m.id} className="flex items-start gap-1.5 rounded-[8px] bg-surface px-2.5 py-1.5 text-[12.5px] leading-relaxed">
              <span className="min-w-0 flex-1 break-words">{m.text}</span>
              <button type="button" disabled={busy} aria-label={`기억 지우기: ${m.text}`} className="shrink-0 rounded-[6px] p-1 text-muted hover:bg-surface-2 hover:text-fg"
                onClick={() => run(() => forgetMemory(userId, m.id, session), "기억에서 지웠어요.")}><X className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-1.5 text-[12px] leading-relaxed text-muted">아직 없어요. 결과물을 거절하며 이유를 남기거나 아래에 적으면, 다음 결과물부터 반영해요.</p>}
      <form className="mt-2.5 flex gap-1.5" onSubmit={async (e) => { e.preventDefault(); if (text.trim().length > 1 && await run(() => addMemory(userId, text.trim(), session), "기억했어요. 다음 결과물부터 반영할게요.")) setText(""); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX} placeholder="시그에게 부탁하기" aria-label="시그에게 부탁하기" className={input} />
        <Button type="submit" size="sm" variant="secondary" disabled={busy || text.trim().length < 2} aria-label="기억에 더하기"><Plus /></Button>
      </form>
    </section>
  );
}
