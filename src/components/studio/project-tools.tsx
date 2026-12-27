"use client";
/** 문서에서 누른 프로젝트 바로 아래에 펼쳐지는 칸: AI로 쓰기, AI에게 부탁하기, 모자란 것 답하기, 보탤 점. 글은 문서에서 바로 고친다. 여기 나오는 말은 문서에 들어가지 않는다 */
import * as React from "react";
import { Check, Sparkles, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import type { Project } from "@/types";
import { Input, Label } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { PeriodInputs } from "@/components/career/project-form";
import type { CareerSheet } from "@/components/studio/use-career-sheet";
import { checksOf, missingOf, questionsOf, setOn, sheetText, sourceOf, type SheetItem } from "@/features/career-sheet";
import { fixJosa } from "@/lib/josa";

const ASKS = ["더 짧게 줄여 줘", "담당 역할을 더 자세히 써 줘", "성과가 먼저 보이게 써 줘", "쉬운 말로 바꿔 줘"];

/** onWrite: AI에게 쓰게 하고 다듬기 전후를 비교하는 창을 연다. onCompare: 방금 다듬은 것을 다시 비교한다 */
export function ProjectTools({ project: p, sheet, hasPosting, onWrite, onCompare, onClose }: { project: Project; sheet: CareerSheet; hasPosting: boolean; onWrite: (ask?: { text: string; mine: boolean }) => void; onCompare: () => void; onClose: () => void }) {
  const written = sheet.plan.items[p.id], item = sheet.items[p.id];
  const [ask, setAsk] = React.useState("");
  const missing = missingOf(p, sheetText(p, item)), busy = sheet.isBusy(p.id), stop = busy || !!sheet.run, failed = sheet.failedOf(p.id);
  const stale = !!item?.madeAt && !item.edited && item.from !== sourceOf(p);
  const why = sheet.plan.match?.picks.find((x) => x.id === p.id)?.why;
  const tips = [...(item?.tips.map((t) => t.text) ?? []), ...checksOf(p, item)];
  const send = (text: string, mine: boolean) => { if (!text.trim() || stop) return; setAsk(""); onWrite({ text: text.trim(), mine }); };
  return (
    <div className="mt-3 space-y-4 border-t border-border pt-4 text-[13.5px]">
      {hasPosting && why && <p className="text-fg-2"><b className="font-semibold text-fg">이 공고에 맞는 까닭</b> {why}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={written ? "secondary" : "primary"} loading={busy} disabled={stop} onClick={() => onWrite()}>{!busy && <Sparkles />}{busy ? "쓰는 중" : written?.madeAt ? "AI로 다시 쓰기" : hasPosting ? "이 공고에 맞춰 쓰기" : "AI로 다듬기"}</Button>
        {written?.madeAt && <Button size="sm" variant="ghost" disabled={busy} onClick={onCompare}>다듬기 전후 비교</Button>}
        {item && <Button size="sm" variant={item.checkedAt ? "ghost" : "secondary"} disabled={busy || missing.length > 0} title={missing.length ? fixJosa(`${missing.join(", ")}을(를) 채우면 확인할 수 있어요.`) : undefined} onClick={() => sheet.setItem(p.id, { ...item, checkedAt: item.checkedAt ? undefined : new Date().toISOString() })}>{!item.checkedAt && <Check />}{item.checkedAt ? "확인 취소" : "읽어 봤고 맞아요"}</Button>}
        <Button size="sm" variant="ghost" className="ml-auto" disabled={busy} onClick={() => sheet.setPlan((plan) => setOn(plan, [p.id], false))}>문서에서 빼기</Button>
        <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="접기" title="접기"><X /></Button>
      </div>
      {!!item?.doubt.length && <p className="flex gap-2 rounded-[10px] bg-warning-surface/60 px-3.5 py-2.5 text-[13px]"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" /><span>내 자료에서 확인하지 못한 말이 있어요: <b className="font-semibold">{item.doubt.join(", ")}</b>. 사실이 아니면 고쳐 주세요.</span></p>}
      {failed && !busy && <p role="alert" className="text-[13px] text-error">{failed}</p>}
      {stale && !busy && <p className="text-[13px] text-fg-2">이 글을 쓴 뒤 내 경험의 내용이 바뀌었어요. ‘AI로 다시 쓰기’를 누르면 새 내용으로 써요.</p>}

      <form onSubmit={(e) => { e.preventDefault(); send(ask, true); }}>
        <Label htmlFor={`ask-${p.id}`}>AI에게 부탁하기</Label>
        <div className="flex gap-2"><Input id={`ask-${p.id}`} className="h-10" value={ask} maxLength={300} disabled={busy} onChange={(e) => setAsk(e.target.value)} placeholder="예: 디자이너와 같이 한 일을 앞에 써 줘" autoComplete="off" /><Button type="submit" size="sm" className="h-10" disabled={stop || !ask.trim()}>부탁하기</Button></div>
        <div className="mt-2 flex flex-wrap gap-1.5">{ASKS.map((x) => <button key={x} type="button" disabled={stop} onClick={() => send(x, false)} className="rounded-full border border-border px-2.5 py-1 text-[12.5px] text-fg-2 hover:border-primary hover:text-primary disabled:opacity-50">{x}</button>)}</div>
      </form>

      <Ask key={`${questionsOf(p, item).map((q) => q.question).join()}${p.period.start}${p.period.end}`} project={p} item={item} sheet={sheet} busy={stop} onWrite={() => onWrite()} />
      {tips.length > 0 && <div><div className="font-semibold">보태면 좋은 점</div><ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-fg-2">{tips.map((t) => <li key={t}>{t}</li>)}</ul></div>}

    </div>
  );
}

/** 모자란 것 묻기. 답은 내 경험에 저장해서 다른 직무로 쓸 때 다시 묻지 않는다 */
function Ask({ project: p, item, sheet, busy, onWrite }: { project: Project; item?: SheetItem; sheet: CareerSheet; busy: boolean; onWrite: () => void }) {
  const questions = questionsOf(p, item), needPeriod = !(p.period.start && p.period.end);
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [period, setPeriod] = React.useState(p.period);
  const id = React.useId();
  if (!questions.length && !needPeriod) return null;
  const typed = questions.filter((q) => answers[q.about]?.trim()), changed = period.start !== p.period.start || period.end !== p.period.end;
  const save = () => {
    if (changed) sheet.setProject(p.id, { period });
    if (typed.length) { sheet.answer(p.id, typed.map((q) => ({ about: q.about, question: q.question, answer: answers[q.about] }))); onWrite(); }
    else toast.success("기간을 저장했어요.");
  };
  return (
    <form className="rounded-[12px] bg-surface-2 p-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="text-[13.5px] font-semibold">이것만 더 알려 주세요</div>
      <p className="mt-0.5 text-[12px] text-muted">아는 것만 답하면 돼요. 답은 내 경험에 저장해서 다시 묻지 않아요.</p>
      <div className="mt-3 space-y-3">
        {needPeriod && <div><Label>이 프로젝트를 한 기간</Label><PeriodInputs value={period} onChange={setPeriod} /></div>}
        {questions.map((q) => (
          <div key={q.about}><Label htmlFor={`${id}-${q.about}`}>{q.question}</Label><Input id={`${id}-${q.about}`} value={answers[q.about] ?? ""} onChange={(e) => setAnswers((a) => ({ ...a, [q.about]: e.target.value }))} maxLength={1500} disabled={busy} autoComplete="off" /></div>
        ))}
      </div>
      <Button type="submit" size="sm" className="mt-3" disabled={busy || (!typed.length && !changed)}>{typed.length ? "답을 넣고 다시 쓰기" : "저장"}</Button>
    </form>
  );
}
