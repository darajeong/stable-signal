"use client";
/** 경력기술서의 프로젝트 한 장: 정해 둔 형식의 글 + 모자란 것 묻기 + AI 쓰기·직접 수정·확인 */
import * as React from "react";
import { Check, PenLine, Sparkles, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import type { Project, RoleLine } from "@/types";
import { Badge, Card, Input, Label, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { TagInput } from "@/components/ui/tag-input";
import { PeriodInputs, RoleRows } from "@/components/career/project-form";
import { ProjectSheet } from "@/components/career/project-sheet";
import type { CareerSheet } from "@/components/studio/use-career-sheet";
import { missingOf, questionsOf, sheetText, sourceOf, statusOf, type SheetItem, type SheetStatus } from "@/features/career-sheet";
import { cleanRoles } from "@/features/project-format";
import { fixJosa } from "@/lib/josa";

export const STATUS_TONE: Record<SheetStatus, "neutral" | "warning" | "info" | "success"> = { "작성 전": "neutral", "추가 정보 필요": "warning", "확인 전": "info", "작성 완료": "success" };
const FIT_TONE = { 높음: "primary", 보통: "neutral", 낮음: "outline" } as const;

export function SheetCard({ project: p, sheet, hasTarget }: { project: Project; sheet: CareerSheet; hasTarget: boolean }) {
  const item = sheet.plan.items[p.id];
  const [edit, setEdit] = React.useState(false);
  const text = sheetText(p, item), missing = missingOf(p, text), status = statusOf(p, item), busy = sheet.isBusy(p.id), failed = sheet.failedOf(p.id);
  const stale = !!item?.madeAt && !item.edited && item.from !== sourceOf(p);
  const check = () => {
    if (!item) return;
    sheet.setItem(p.id, { ...item, checkedAt: item.checkedAt ? undefined : new Date().toISOString() });
  };
  return (
    <Card id={`sheet-${p.id}`} className="scroll-mt-24 p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-[260px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={STATUS_TONE[status]} size="sm">{status}</Badge>
            {hasTarget && item?.madeAt && <Badge tone={FIT_TONE[item.fit]} size="sm" title={item.fit_note || undefined}>직무 관련성 {item.fit}</Badge>}
            {item?.kpi && <Badge tone="outline" size="sm">KPI · {item.kpi}</Badge>}
          </div>
          <h3 className="mt-2 text-[17px] leading-snug font-semibold">{text.name}</h3>
          <p className="mt-0.5 text-[12px] text-muted">{[p.org, text.name !== p.name && `내 경험의 이름: ${p.name}`].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={item ? "secondary" : "primary"} loading={busy} disabled={busy || !!sheet.run} onClick={() => void sheet.write([p.id])}>{!busy && <Sparkles />}{busy ? "쓰는 중" : item?.madeAt ? "AI 재작성" : "AI 작성"}</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => setEdit(true)}><PenLine />직접 수정</Button>
        </div>
      </div>

      <ProjectSheet className="mt-4" sheet={text} how={item?.how} result={item?.result} empty="입력이 필요해요" />

      {!!item?.doubt.length && <p className="mt-4 flex gap-2 rounded-[10px] bg-warning-surface/60 px-3.5 py-2.5 text-[13px]"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" /><span>내 자료에서 확인하지 못한 말이 있어요: <b className="font-semibold">{item.doubt.join(", ")}</b>. 사실이 아니면 고쳐 주세요.</span></p>}
      {failed && !busy && <p role="alert" className="mt-4 text-[13px] text-error">{failed}</p>}
      {stale && !busy && <p className="mt-4 text-[13px] text-fg-2">이 글을 쓴 뒤 내 경험의 내용이 바뀌었어요. ‘AI 재작성’을 누르면 새 내용으로 다시 써요.</p>}

      <Ask key={`${questionsOf(p, item).map((q) => q.question).join()}${p.period.start}${p.period.end}`} project={p} item={item} sheet={sheet} busy={busy} />

      {item && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-[12.5px] text-muted">{item.checkedAt ? (item.edited ? "직접 고친 글이에요." : "직접 확인한 글이에요.") : "AI가 쓴 초안이에요. 사실과 맞는지 읽어 보세요."}{missing.length > 0 && fixJosa(` ${missing.join(", ")}을(를) 채우면 완료할 수 있어요.`)}</p>
          <Button size="sm" variant={item.checkedAt ? "ghost" : "primary"} disabled={busy || missing.length > 0} onClick={check}>{!item.checkedAt && <Check />}{item.checkedAt ? "확인 취소" : "확인했어요"}</Button>
        </div>
      )}

      <Dialog open={edit} onOpenChange={setEdit}>
        <DialogContent size="lg" title="직접 수정" desc="지금 고른 지원 직무의 경력기술서에만 적용돼요. 기간은 내 경험에도 저장돼요.">
          {edit && <EditForm project={p} item={item} onCancel={() => setEdit(false)} onSave={(next, period) => {
            if (period.start !== p.period.start || period.end !== p.period.end) sheet.setProject(p.id, { period });
            sheet.setItem(p.id, next); setEdit(false); toast.success("고친 글을 저장했어요.");
          }} />}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/** 모자란 것 묻기. 답은 내 경험에 저장해서 다른 직무로 쓸 때 다시 묻지 않는다 */
function Ask({ project: p, item, sheet, busy }: { project: Project; item?: SheetItem; sheet: CareerSheet; busy: boolean }) {
  const questions = questionsOf(p, item), needPeriod = !(p.period.start && p.period.end);
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [period, setPeriod] = React.useState(p.period);
  const id = React.useId();
  if (!questions.length && !needPeriod) return null;
  const typed = questions.filter((q) => answers[q.about]?.trim()), changed = period.start !== p.period.start || period.end !== p.period.end;
  const save = () => {
    if (changed) sheet.setProject(p.id, { period });
    if (typed.length) { sheet.answer(p.id, typed.map((q) => ({ about: q.about, question: q.question, answer: answers[q.about] }))); void sheet.write([p.id]); }
    else toast.success("기간을 저장했어요.");
  };
  return (
    <form className="mt-4 rounded-[12px] border border-border bg-surface-2/50 p-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="text-[13.5px] font-semibold">이것만 더 알려 주세요</div>
      <p className="mt-0.5 text-[12px] text-muted">아는 것만 답하면 돼요. 답은 내 경험에 저장해서 다시 묻지 않아요.</p>
      <div className="mt-3 space-y-3">
        {needPeriod && <div><Label>이 프로젝트를 한 기간</Label><PeriodInputs value={period} onChange={setPeriod} /></div>}
        {questions.map((q) => (
          <div key={q.about}><Label htmlFor={`${id}-${q.about}`}>{q.question}</Label><Input id={`${id}-${q.about}`} value={answers[q.about] ?? ""} onChange={(e) => setAnswers((a) => ({ ...a, [q.about]: e.target.value }))} maxLength={1500} disabled={busy} autoComplete="off" /></div>
        ))}
      </div>
      <Button type="submit" size="sm" className="mt-3" disabled={busy || !!sheet.run || (!typed.length && !changed)}>{typed.length ? "답을 넣고 다시 쓰기" : "저장"}</Button>
    </form>
  );
}

function EditForm({ project, item, onSave, onCancel }: { project: Project; item?: SheetItem; onSave: (item: SheetItem, period: Project["period"]) => void; onCancel: () => void }) {
  const start = sheetText(project, item);
  const [name, setName] = React.useState(start.name);
  const [period, setPeriod] = React.useState(project.period);
  const [outcome, setOutcome] = React.useState(start.outcome);
  const [roles, setRoles] = React.useState<RoleLine[]>(start.roles.map((r) => ({ kind: r.kind ?? "문제 해결", text: r.text })));
  const [tools, setTools] = React.useState(start.tools);
  const [knowledge, setKnowledge] = React.useState(start.knowledge);
  const save = () => {
    if (!name.trim()) { toast.error("프로젝트명을 입력해 주세요."); return; }
    const now = new Date().toISOString();
    onSave({
      kpi: "", fit: "보통", fit_note: "", questions: [], tips: [], how: "", result: "", from: sourceOf(project), ...item,
      name: name.trim(), outcome: outcome.trim(), roles: cleanRoles(roles), tools, knowledge, doubt: [], edited: true, checkedAt: now,
    }, period);
  };
  return (
    <div className="space-y-5">
      <div><Label>프로젝트명</Label><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></div>
      <div><Label>1. 기간</Label><PeriodInputs value={period} onChange={setPeriod} /></div>
      <div><Label>2. 성과 (HOW + RESULT, 한 문장)</Label><Textarea rows={2} value={outcome} onChange={(e) => setOutcome(e.target.value.replace(/\n/g, " "))} placeholder="예: VOC 데이터 분석과 상담 절차 개선을 통해 반복 문의 20% 감소" /></div>
      <div><Label>3. 역할 (3~5개)</Label><RoleRows value={roles} onChange={setRoles} /></div>
      <div><Label>4. 기술</Label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><div className="mb-1 text-[12px] text-muted">활용 기술·도구</div><TagInput value={tools} onChange={setTools} /></div>
          <div><div className="mb-1 text-[12px] text-muted">업무 지식·프로세스</div><TagInput value={knowledge} onChange={setKnowledge} /></div>
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="secondary" size="sm" onClick={onCancel}>취소</Button><Button size="sm" onClick={save}>저장</Button></div>
    </div>
  );
}
