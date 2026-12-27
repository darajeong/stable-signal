"use client";
/** AI로 다듬기 창. 다듬을 프로젝트를 고르고, 다듬는 동안과 다듬은 뒤에 전후를 나란히 보여 준다. 다듬은 글은 바로 문서에 들어가고, 프로젝트마다 다듬은 글과 전 글 가운데 하나를 고른다 */
import * as React from "react";
import { Check, ChevronDown, CircleDashed, Loader2, PencilLine, RotateCcw, Sparkles, TriangleAlert } from "lucide-react";
import type { Project } from "@/types";
import { Badge, Input, Label, NativeSelect, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { watchWork, type CareerSheet } from "@/components/studio/use-career-sheet";
import { isOn, questionsOf, setOn, sheetText, type SheetTarget } from "@/features/career-sheet";
import { linesOf, type SheetText } from "@/features/project-format";
import { changesOf, figuresIn, lostFigures, markNew } from "@/features/sheet-diff";
import { cn } from "@/lib/utils";

/** ids가 있으면 그 프로젝트만 비교한다. 없으면 다듬은 것을 모두 본다 */
export interface RefineAsk { view: "pick" | "result"; ids?: string[] }
interface Props { ask: RefineAsk | null; onAsk: (ask: RefineAsk | null) => void; /** 정한 순서대로 모두 */ projects: Project[]; sheet: CareerSheet; target?: SheetTarget; /** 문서의 그 자리로 가기 */ onShow: (id: string) => void }

export function RefineDialog(props: Props) {
  const { ask, onAsk, sheet, target } = props;
  const open = !!ask;
  React.useEffect(() => { watchWork(open); return () => watchWork(false); }, [open]);
  const waiting = !!target?.posting && !sheet.plan.match && !sheet.noMatch;
  return (
    <Dialog open={open} onOpenChange={(on) => { if (!on) onAsk(null); }}>
      {ask && (waiting || sheet.matching ? <Reading label={target?.label} onClose={() => onAsk(null)} />
        : ask.view === "pick" && !sheet.here ? <Pick key={sheet.plan.match?.at} {...props} />
        : <Result key={ask.ids?.join()} {...props} ask={ask} />)}
    </Dialog>
  );
}

function Reading({ label, onClose }: { label?: string; onClose: () => void }) {
  return (
    <DialogContent size="xl" title="공고에 맞는 프로젝트를 고르고 있어요" desc={label} footer={<Button size="sm" variant="ghost" onClick={onClose}>닫기</Button>}>
      <div className="flex min-h-[36vh] flex-col items-center justify-center gap-3 text-center" aria-live="polite"><Loader2 className="size-7 animate-spin text-primary" /><p className="text-[14px] text-fg-2">공고가 찾는 것을 읽고, 내 프로젝트를 모두 비교하고 있어요. 10초쯤 걸려요.</p></div>
    </DialogContent>
  );
}

/* ── 다듬을 프로젝트 고르기 ── */
function Pick({ onAsk, projects, sheet, target }: Props) {
  const { plan, items } = sheet, posting = !!target?.posting;
  const on = projects.filter((p) => isOn(plan, p.id)), off = projects.filter((p) => !isOn(plan, p.id));
  // 공고에 맞는 것을 찾지 못했을 때는 모두 켜 두지 않고 직접 고르게 한다
  const lost = posting && !plan.match?.picks.length;
  const [chosen, setChosen] = React.useState<string[]>(() => (lost ? [] : on.filter((p) => !plan.items[p.id]).map((p) => p.id)));
  const [rest, setRest] = React.useState(false);
  const every = on.length > 0 && on.every((p) => chosen.includes(p.id));
  const flip = (id: string) => setChosen((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const go = () => {
    const ids = [...on, ...off].map((p) => p.id).filter((id) => chosen.includes(id));
    setPlanOn(ids);
    onAsk({ view: "result", ids });
    void sheet.write(ids);
  };
  const setPlanOn = (ids: string[]) => { if (ids.some((id) => off.some((p) => p.id === id))) sheet.setPlan((p) => setOn(p, ids, true)); };
  const row = (p: Project) => {
    const item = plan.items[p.id], text = sheetText(p, items[p.id]), why = plan.match?.picks.find((x) => x.id === p.id)?.why, count = figuresIn(text.outcome).length;
    return (
      <li key={p.id}><label className="flex cursor-pointer items-start gap-3 px-1 py-3 hover:bg-surface-2/60">
        <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--primary)]" checked={chosen.includes(p.id)} onChange={() => flip(p.id)} />
        <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium [overflow-wrap:anywhere]">{text.name}</span>{posting && why && <span className="mt-0.5 block text-[13px] text-fg-2">{why}</span>}</span>
        <span className="flex shrink-0 flex-col items-end gap-1"><Badge size="sm" tone={item ? "info" : "neutral"}>{item?.edited ? "직접 고침" : item ? "다듬었음" : "적은 그대로"}</Badge><span className="text-[12px] text-muted">성과 속 숫자 {count || "없음"}{count > 0 && "개"}</span></span>
      </label></li>
    );
  };
  return (
    <DialogContent size="xl" title={posting ? "이 공고에 맞춰 다듬기" : "AI로 다듬기"} desc={posting ? target!.label : "핵심성과와 담당 역할을 회사에 낼 문장으로 바꿔요. 내 자료에 있는 사실과 숫자만 써요."}
      footer={<><span className="min-w-0 flex-1 text-[13px] text-fg-2">{sheet.run ? "다른 공고의 글을 다듬는 중이에요. 끝나면 시작할 수 있어요." : chosen.length ? `${chosen.length}개를 골랐어요. ${chosen.length > 12 ? `${Math.ceil(chosen.length / 15)}~${Math.ceil(chosen.length / 15) + 1}분쯤 뒤에` : "1분쯤 뒤에"} 끝나요.` : "다듬을 프로젝트를 골라 주세요."}</span><Button size="sm" variant="ghost" onClick={() => onAsk(null)}>취소</Button><Button size="sm" disabled={!chosen.length || !!sheet.run} onClick={go}><Sparkles />{chosen.length ? `${chosen.length}개 다듬기` : "다듬기"}</Button></>}>
      {lost ? <p className="mb-2 rounded-[10px] bg-warning-surface/60 px-3.5 py-2.5 text-[13.5px]">{sheet.noMatch ?? "이 공고에 꼭 맞는 프로젝트를 찾지 못했어요."} 다듬을 프로젝트를 직접 골라 주세요. <button type="button" className="font-medium text-primary hover:underline" onClick={() => void sheet.match(true)}>다시 골라 보기</button></p>
        : posting && <p className="mb-2 text-[13.5px] text-fg-2">프로젝트 {projects.length}개 가운데 이 공고에 맞는 <b className="font-semibold text-fg">{on.length}개</b>를 골랐어요. 빼거나 더할 것이 있으면 바꿔 주세요.</p>}
      {on.length > 0 && <label className="flex cursor-pointer items-center gap-3 border-b border-border px-1 pb-3 text-[13px] text-fg-2"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={every} onChange={() => setChosen((list) => (every ? list.filter((id) => !on.some((p) => p.id === id)) : [...new Set([...list, ...on.map((p) => p.id)])]))} />모두 고르기</label>}
      <ul className="divide-y divide-border">{on.map(row)}</ul>
      {off.length > 0 && <>
        <button type="button" aria-expanded={rest} onClick={() => setRest((v) => !v)} className="mt-2 inline-flex items-center gap-1 py-2 text-[13px] font-medium text-fg-2 hover:text-fg">문서에 넣지 않은 프로젝트 {off.length}개<ChevronDown className={cn("size-4 transition", rest && "rotate-180")} /></button>
        {rest && <ul className="divide-y divide-border border-t border-border">{off.map(row)}</ul>}
      </>}
    </DialogContent>
  );
}

/* ── 다듬기 전후 비교 ── */
type State = "wait" | "busy" | "failed" | "back" | "done" | "new";
const STATE: Record<State, string> = { wait: "기다리는 중", busy: "다듬는 중", failed: "다듬지 못했어요", back: "다듬기 전 글을 써요", done: "다듬은 글을 써요", new: "읽어 볼 것" };

function Result({ ask, onAsk, projects, sheet, target, onShow }: Props & { ask: RefineAsk }) {
  const { plan } = sheet, run = sheet.here ? sheet.run : null;
  /** 지금 문서에 들어 있는 것이 다듬은 글인지 */
  const madeOf = (id: string) => { const now = plan.items[id], change = sheet.changeOf(id); return change ? { item: now?.madeAt === change.made.madeAt ? now : change.made, back: now?.madeAt !== change.made.madeAt } : now?.madeAt ? { item: now, back: false } : null; };
  const stateOf = (id: string): State => { const made = madeOf(id); return sheet.isBusy(id) ? "busy" : sheet.inRun(id) ? "wait" : sheet.failedOf(id) ? "failed" : made?.back ? "back" : made?.item.checkedAt ? "done" : "new"; };
  const list = projects.filter((p) => (ask.ids ? ask.ids.includes(p.id) : sheet.inRun(p.id) || madeOf(p.id) || sheet.failedOf(p.id))), one = ask.ids?.length === 1;
  const [sel, setSel] = React.useState(one ? ask.ids![0] : "");
  const ready = run ? list.find((p) => run.over.includes(p.id)) : list.find((p) => ["new", "failed"].includes(stateOf(p.id))) ?? list[0];
  if (!list.some((p) => p.id === sel) && ready) setSel(ready.id); // 먼저 끝난 것부터 보여 준다
  const cur = list.find((p) => p.id === sel);
  const unread = list.filter((p) => stateOf(p.id) === "new"), fresh = projects.some((p) => isOn(plan, p.id) && !plan.items[p.id]);
  const next = (id: string) => { const at = list.findIndex((p) => p.id === id), more = [...list.slice(at + 1), ...list.slice(0, at)].find((p) => stateOf(p.id) === "new"); if (more) setSel(more.id); };
  /** 문서에 쓸 글을 고르고, 아직 읽지 않은 다음 것으로 간다 */
  const choose = (id: string, polished: boolean) => {
    const made = madeOf(id);
    if (!made) return;
    if (polished) sheet.setItem(id, { ...made.item, checkedAt: new Date().toISOString() });
    else if (!made.back) sheet.swap(id);
    next(id);
  };
  const icon = (id: string) => ({ wait: <CircleDashed className="text-muted" />, busy: <Loader2 className="animate-spin text-primary" />, failed: <TriangleAlert className="text-warning" />, back: <Check className="text-muted" />, done: <Check className="text-success" />, new: <Sparkles className="text-primary" /> })[stateOf(id)];
  const nameOf = (p: Project) => sheetText(p, sheet.items[p.id]).name;
  const mine = run && list.some((p) => sheet.inRun(p.id));

  return (
    <DialogContent size="xl" className="h-[88vh]" title={mine ? "다듬고 있어요" : "다듬기 전후 비교"} desc={target ? target.label : "색이 칠해진 곳이 새로 들어가거나 달라진 말이에요."}
      footer={<>
        <div className={cn("min-w-0 flex-1 basis-[220px] text-[13px] text-fg-2", !mine && "max-sm:hidden")} aria-live="polite">{mine ? <><span>{run.total}개 가운데 {run.done}개를 다듬었어요. 창을 닫아도 계속돼요.</span><Progress value={(run.done / run.total) * 100} label="다듬기 진행률" className="mt-1.5 max-w-[320px]" /></> : unread.length ? "프로젝트마다 문서에 쓸 글을 골라 주세요. 고르지 않으면 다듬은 글이 들어가요." : "고른 글이 문서에 들어가 있어요."}</div>
        {!one && !run && <Button size="sm" variant="ghost" onClick={() => onAsk({ view: "pick" })}>{fresh ? "다른 프로젝트 다듬기" : "다시 다듬기"}</Button>}
        <Button size="sm" variant={run ? "secondary" : "primary"} onClick={() => onAsk(null)}>닫기</Button>
      </>}>
      <div className={cn(!one && "lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start lg:gap-6")}>
        {!one && <>
          <ul className="scroll-thin sticky top-0 max-h-[calc(88vh-190px)] space-y-0.5 overflow-y-auto max-lg:hidden">
            {list.map((p) => (
              <li key={p.id}><button type="button" aria-current={p.id === sel || undefined} onClick={() => setSel(p.id)} className={cn("flex w-full items-start gap-2 rounded-[9px] px-2.5 py-2 text-left hover:bg-surface-2 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0", p.id === sel && "bg-surface-2")}>
                {icon(p.id)}<span className="min-w-0"><span className="line-clamp-2 text-[13px] leading-snug font-medium">{nameOf(p)}</span><span className="mt-0.5 block text-[12px] text-muted">{STATE[stateOf(p.id)]}</span></span>
              </button></li>
            ))}
          </ul>
          <NativeSelect aria-label="볼 프로젝트" className="mb-4 lg:hidden" value={sel} onChange={(e) => setSel(e.target.value)}>{!cur && <option value="">다듬는 중</option>}{list.map((p) => <option key={p.id} value={p.id}>{nameOf(p)} · {STATE[stateOf(p.id)]}</option>)}</NativeSelect>
        </>}
        <div className="min-w-0">
          {!cur || ["wait", "busy"].includes(stateOf(cur.id)) ? <div className="flex min-h-[36vh] flex-col items-center justify-center gap-3 text-center text-[14px] text-fg-2" aria-live="polite"><Loader2 className="size-7 animate-spin text-primary" />{cur && stateOf(cur.id) === "wait" ? "앞의 것을 다듬고 나서 시작해요." : "자료를 읽고 다듬고 있어요. 하나에 10~25초쯤 걸려요."}</div>
            : <Compare key={cur.id} project={cur} sheet={sheet} made={madeOf(cur.id)} failed={sheet.failedOf(cur.id)} onChoose={(polished) => choose(cur.id, polished)} onShow={() => { onAsk(null); onShow(cur.id); }} />}
        </div>
      </div>
    </DialogContent>
  );
}

function Compare({ project: p, sheet, made, failed, onChoose, onShow }: { project: Project; sheet: CareerSheet; made: { item: NonNullable<CareerSheet["plan"]["items"][string]>; back: boolean } | null; failed?: string; onChoose: (polished: boolean) => void; onShow: () => void }) {
  const change = sheet.changeOf(p.id), before = sheetText(p, change ? change.before : sheet.baseOf(p.id)), stop = !!sheet.run;
  if (!made) return <div className="py-10 text-center"><p role="alert" className="text-[14px] text-fg-2">{failed ?? "아직 다듬지 않은 프로젝트예요."}</p><Button size="sm" className="mt-4" disabled={stop} onClick={() => void sheet.write([p.id])}><RotateCcw />다시 하기</Button></div>;
  const { item, back } = made, after = sheetText(p, item), changes = changesOf(before, after);
  const old = [before.name, before.outcome, ...before.roles.map((r) => r.text), ...before.tools, ...before.knowledge, "기술·도구 업무 지식"].join("\n");
  const lost = back ? [] : lostFigures(before, after);
  const rows: { name: string; of: (s: SheetText) => string[] }[] = [
    { name: "프로젝트명", of: (s) => [s.name] },
    { name: "핵심성과", of: (s) => linesOf(s.outcome) },
    { name: "담당 역할", of: (s) => s.roles.map((r) => r.text) },
    { name: "기술", of: (s) => [s.tools.length && `기술·도구: ${s.tools.join(", ")}`, s.knowledge.length && `업무 지식: ${s.knowledge.join(", ")}`].filter((x): x is string => !!x) },
  ];
  return (
    <div className="space-y-4">
      {failed && <p role="alert" className="text-[13px] text-error">{failed} 아래는 전에 다듬은 글이에요.</p>}
      <div className="flex flex-wrap items-center gap-1.5">{changes.map((x) => <Badge key={x} tone="primary">{x}</Badge>)}<Button size="sm" variant="ghost" className="ml-auto" onClick={onShow}><PencilLine />직접 고치기</Button></div>
      {lost.length > 0 && <p className="flex gap-2 rounded-[10px] bg-warning-surface/60 px-3.5 py-2.5 text-[13px]"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" /><span>다듬으면서 성과에서 빠진 숫자가 있어요: <b className="font-semibold">{lost.join(", ")}</b>. 필요하면 ‘직접 고치기’에서 넣어 주세요.</span></p>}
      <div className="overflow-hidden rounded-[12px] border border-border">
        <div className="grid grid-cols-2 border-b border-border bg-surface-2 text-[12.5px] font-semibold text-fg-2 max-sm:hidden"><div className="px-4 py-2">다듬기 전</div><div className="border-l border-border px-4 py-2">다듬은 후</div></div>
        {rows.map(({ name, of }) => {
          const a = of(before), b = of(after), same = a.join("\n") === b.join("\n");
          if (!a.length && !b.length) return null;
          return (
            <section key={name} className="relative border-b border-border last:border-b-0 sm:before:absolute sm:before:inset-y-0 sm:before:left-1/2 sm:before:border-l sm:before:border-border">
              <h3 className="px-4 pt-3 text-[12.5px] font-semibold text-muted">{name}{same && <span className="font-normal"> · 그대로예요</span>}</h3>
              <div className="grid sm:grid-cols-2">
                <Lines className={cn(!back && "text-muted")} tag="다듬기 전" lines={a} />
                <Lines className={cn(back && "opacity-60")} tag="다듬은 후" lines={b} old={old} />
              </div>
            </section>
          );
        })}
      </div>
      {!!item.doubt.length && <p className="flex gap-2 rounded-[10px] bg-warning-surface/60 px-3.5 py-2.5 text-[13px]"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" /><span>내 자료에서 확인하지 못한 말이 있어요: <b className="font-semibold">{item.doubt.join(", ")}</b>. 사실이 아니면 ‘직접 고치기’에서 고쳐 주세요.</span></p>}
      {!back && !figuresIn(after.outcome).length && <NumberAsk project={p} sheet={sheet} busy={stop} />}
      {/* 위의 두 칸 바로 아래에 하나씩 둔다. 고른 것에는 체크가 붙는다 */}
      <div role="group" aria-label="문서에 쓸 글 고르기" className="grid grid-cols-2 gap-3 sm:sticky sm:-bottom-5 sm:-mb-5 sm:bg-surface sm:py-3">
        <Choice on={back} disabled={stop} onClick={() => onChoose(false)}>다듬기 전 글 쓰기</Choice>
        <Choice on={!back && !!item.checkedAt} first={!back && !item.checkedAt} disabled={stop} onClick={() => onChoose(true)}>다듬은 글 쓰기</Choice>
      </div>
    </div>
  );
}
/** on: 지금 고른 글. first: 아직 고르지 않았을 때 권하는 글 */
function Choice({ on, first, disabled, onClick, children }: { on: boolean; first?: boolean; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return <Button size="sm" variant={first ? "primary" : "secondary"} aria-pressed={on} disabled={disabled} onClick={on ? undefined : onClick} className={cn(on && "border-primary bg-primary-surface text-primary hover:bg-primary-surface")}>{on && <Check />}{children}</Button>;
}
const FIGURE = /(\d[\d,.]*\s?(?:%p|%|배|[만천백억]*\s?[원건명개곳회위]))/;
function Lines({ lines, old, tag, className }: { lines: string[]; old?: string; tag: string; className?: string }) {
  const show = (text: string) => text.split(FIGURE).map((x, i) => (i % 2 ? <b key={i} className="font-semibold">{x}</b> : x));
  return (
    <div className={cn("px-4 pt-1 pb-3 text-[13.5px] leading-relaxed", className)}>
      <span className="mb-0.5 block text-[12px] font-medium text-muted sm:hidden">{tag}</span>
      {lines.length ? <ul className={cn("space-y-1.5", lines.length > 1 && "list-disc pl-4")}>{lines.map((line, i) => <li key={i} className="[overflow-wrap:anywhere]">{old === undefined ? line : markNew(line, old).map((x, n) => (x.fresh ? <mark key={n} className="rounded-[3px] bg-primary-surface box-decoration-clone text-fg">{show(x.text)}</mark> : <React.Fragment key={n}>{show(x.text)}</React.Fragment>))}</li>)}</ul> : <p>비어 있었어요</p>}
    </div>
  );
}

/** 성과에 숫자가 없을 때. 아는 숫자를 적으면 내 경험에 남기고 다시 쓴다 */
function NumberAsk({ project: p, sheet, busy }: { project: Project; sheet: CareerSheet; busy: boolean }) {
  const [text, setText] = React.useState("");
  const known = p.notes?.find((n) => n.about === "지표")?.answer; // 전에 적은 숫자를 잃지 않게 이어 적는다
  const asked = questionsOf(p, sheet.plan.items[p.id]).find((q) => q.about === "지표") ?? { about: "지표", question: "이 프로젝트에서 숫자로 말할 수 있는 것이 있나요?" };
  return (
    <form className="rounded-[12px] bg-surface-2 p-4" onSubmit={(e) => { e.preventDefault(); if (!text.trim() || busy) return; sheet.answer(p.id, [{ about: asked.about, question: asked.question, answer: known ? `${known}\n${text}` : text }]); void sheet.write([p.id]); }}>
      <Label htmlFor={`number-${p.id}`} className="mb-0.5 text-fg">자료에서 성과로 쓸 숫자를 찾지 못했어요. {asked.question}</Label>
      <p className="mb-2 text-[12.5px] text-muted">건수, 금액, 비율, 시간, 인원 가운데 아는 것만 적으면 돼요. 없으면 그대로 두세요.</p>
      <div className="flex gap-2"><Input id={`number-${p.id}`} className="h-10" value={text} maxLength={300} disabled={busy} onChange={(e) => setText(e.target.value)} placeholder="예: 문의 처리 시간이 3일에서 1일로 줄었어요" autoComplete="off" /><Button type="submit" size="sm" className="h-10" disabled={busy || !text.trim()}>넣고 다시 쓰기</Button></div>
    </form>
  );
}
