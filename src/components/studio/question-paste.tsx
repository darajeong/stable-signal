"use client";
/**
 * 받은 자기소개서 문항을 한꺼번에 붙여넣는 칸.
 * 붙여넣으면 바로 문항으로 나눠 보여 주고(종류·글자 수 포함), 확인 후 추가한다.
 */
import * as React from "react";
import { ListPlus, X } from "lucide-react";
import { Badge, Input, Label, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { QUESTION_KINDS, classifyQuestion, splitQuestions } from "@/features/cover-letter-questions";

export interface NewQuestion { question: string; limit: number }

export function QuestionPaste({ onAdd, autoFocus }: { onAdd: (qs: NewQuestion[]) => void; autoFocus?: boolean }) {
  const [raw, setRaw] = React.useState("");
  const [fallback, setFallback] = React.useState(800);
  const [removed, setRemoved] = React.useState<number[]>([]);
  const parsed = splitQuestions(raw);
  const list = parsed.map((q, i) => ({ ...q, i })).filter((q) => !removed.includes(q.i));
  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor="q-paste">받은 문항을 그대로 붙여넣으세요</Label>
        <Textarea id="q-paste" autoFocus={autoFocus} rows={5} value={raw} onChange={(e) => { setRaw(e.target.value); setRemoved([]); }} placeholder={"예:\n1. 지원한 이유와 입사 후 이루고 싶은 꿈을 기술하십시오. (800자)\n2. 본인의 성격상 장단점을 서술하여 주십시오."} />
        <p className="mt-1 text-[12px] text-muted">줄바꿈이 없어도 &lsquo;~십시오.&rsquo; &lsquo;~바랍니다.&rsquo; 같은 끝말로 나눠요. 글자 수가 적혀 있으면 함께 가져와요.</p>
      </div>
      {list.length > 0 && (
        <>
          <ol className="space-y-1.5" aria-label="나눈 문항">
            {list.map((q, n) => {
              const kind = QUESTION_KINDS[classifyQuestion(q.question)];
              return (
                <li key={q.i} className="flex items-start gap-2 rounded-[10px] border border-border px-3 py-2 text-[13px]">
                  <span className="num mt-0.5 w-5 shrink-0 font-semibold text-muted">{n + 1}</span>
                  <span className="min-w-0 flex-1 leading-relaxed">{q.question}</span>
                  <Badge size="sm" tone="outline" className="mt-0.5">{kind.label}</Badge>
                  <span className="num mt-0.5 shrink-0 text-[12px] text-muted">{(q.limit ?? fallback).toLocaleString()}자</span>
                  <button type="button" onClick={() => setRemoved([...removed, q.i])} className="rounded-[6px] p-0.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label={`${n + 1}번 문항 빼기`}><X className="size-3.5" /></button>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[12px] text-muted">글자 수가 없는 문항은<Input type="number" value={fallback} onChange={(e) => setFallback(Number(e.target.value) || 0)} className="h-8 w-20 text-[13px]" />자</label>
            <Button size="sm" className="ml-auto" onClick={() => { onAdd(list.map((q) => ({ question: q.question, limit: q.limit ?? fallback }))); setRaw(""); setRemoved([]); }}><ListPlus />문항 {list.length}개 추가</Button>
          </div>
        </>
      )}
    </div>
  );
}
