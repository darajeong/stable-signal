"use client";
/** 경력기술서 맨 위: 어느 공고에 낼지 고르거나 새 공고를 넣고, 그 공고에 맞춰 쓴다. 공고가 없으면 어디에나 내는 기본 경력기술서를 쓴다 */
import * as React from "react";
import { Check, Loader2, Minus, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card, Input, Label, NativeSelect, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cleanJdTitle, JdDialog } from "@/components/studio/jd-dialog";
import type { CareerSheet } from "@/components/studio/use-career-sheet";
import { matchJob, parseJD } from "@/features/analysis";
import { NO_TARGET, type SheetTarget } from "@/features/career-sheet";
import { recordId, upsertRecord } from "@/features/job-history";
import { JOB_TEXT_LIMIT } from "@/features/job-import/input";
import { customPosting } from "@/features/resume-focus";
import { useData, useUserData } from "@/stores/data";

const LINK = "font-medium text-primary hover:underline";

/** left: 문서에 넣었지만 아직 쓰지 않은 프로젝트. onAdd: 새 공고를 넣었을 때 */
export function PostingBar({ targets, target, sheet, left, shown, onPick, onAdd }: { targets: SheetTarget[]; target?: SheetTarget; sheet: CareerSheet; left: string[]; shown: number; onPick: (key: string) => void; onAdd: (key: string) => void }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<{ text: string; company: string; title: string } | null>(null);
  const { run, matching, noMatch, plan } = sheet, posting = target?.posting, found = posting && plan.match;
  const picked = found ? found.picks.length : 0;

  const add = (text: string, company: string, title: string) => {
    const pj = parseJD(text), version = customPosting({ companyName: company, jobTitle: title, jdText: text }).versions[0];
    const m = matchJob({ jobId: "custom", userId: d.userId, roleKey: pj.roleKey, version, projects: d.projects, profile: d.profile }), id = recordId({ text });
    update((dd) => ({ jobHistory: upsertRecord(dd.jobHistory, { id, kind: "custom", via: "direct", companyName: company, title, roleKey: pj.roleKey, text: text.slice(0, JOB_TEXT_LIMIT), segment: dd.profile.segment || "경력", at: new Date().toISOString(), requiredMet: m.requiredMet, requiredTotal: m.requiredTotal }) }));
    setDraft(null);
    onAdd(`record:${id}`);
  };
  const read = (text: string) => {
    const pj = parseJD(text), company = pj.companyName?.trim() ?? "", title = cleanJdTitle(pj.title) ?? "";
    if (company && title) add(text, company, title); else setDraft({ text, company, title });
  };

  const state = matching ? { title: "공고를 읽고 맞는 프로젝트를 고르고 있어요", desc: "10초쯤 걸려요." }
    : run ? { title: `${run.total}개 가운데 ${run.done}개를 썼어요`, desc: "다른 메뉴를 봐도 계속돼요. 새로고침만 하지 말아 주세요." }
    : posting && noMatch && !found ? { title: "공고에 맞는 프로젝트를 고르지 못했어요", desc: noMatch }
    : found && !picked ? { title: "이 공고에 꼭 맞는 프로젝트를 찾지 못했어요", desc: "아래 목록에서 넣을 프로젝트를 직접 골라 주세요." }
    : left.length ? (posting ? { title: found ? `이 공고에 맞춰 쓸 프로젝트 ${left.length}개` : `아직 이 공고에 맞춰 쓰지 않은 프로젝트 ${left.length}개`, desc: "공고가 찾는 경험이 먼저 보이게 써요. 하지 않은 일은 넣지 않아요." }
      : { title: left.length < shown ? `프로젝트 ${shown}개 가운데 ${left.length}개는 아직 적은 그대로예요` : `프로젝트 ${shown}개가 아직 적은 그대로예요`, desc: "내 경험에 적은 글이 그대로 들어 있어요. AI가 핵심성과와 담당 역할을 회사에 낼 문장으로 다듬어요." })
    : { title: posting ? "이 공고에 맞춰 모두 썼어요" : "프로젝트를 모두 다듬었어요", desc: "읽어 보고, 고칠 글을 누르면 바로 고칠 수 있어요." };

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-end gap-2 p-5">
        <div className="min-w-0 flex-1 basis-[260px]">
          <Label htmlFor="sheet-target">지원할 공고</Label>
          <NativeSelect id="sheet-target" disabled={!!run} value={target?.key ?? NO_TARGET} onChange={(e) => onPick(e.target.value)}>
            <option value={NO_TARGET}>공고 없이 쓰기 · 기본 경력기술서</option>
            {(["내 공고", "희망 직무"] as const).map((g) => { const list = targets.filter((t) => t.group === g); return list.length ? <optgroup key={g} label={g === "내 공고" ? "내 공고" : "전에 직무로 써 둔 글"}>{list.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</optgroup> : null; })}
          </NativeSelect>
        </div>
        <Button variant="secondary" className="max-sm:w-full" disabled={!!run} onClick={() => setOpen(true)}><Plus />새 공고 넣기</Button>
      </div>
      {draft && (
        <form className="grid gap-3 border-t border-border px-5 py-4 sm:grid-cols-[1fr_1.4fr_auto_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); if (draft.company.trim() && draft.title.trim()) add(draft.text, draft.company.trim(), draft.title.trim()); else toast.error("회사와 직무 이름을 적어 주세요."); }}>
          <p className="text-[13px] text-fg-2 sm:col-span-4">공고에서 {[!draft.company && "회사 이름", !draft.title && "직무 이름"].filter(Boolean).join("과 ") || "이름"}을 찾지 못했어요. 적어 주시면 바로 시작할게요.</p>
          <div><Label htmlFor="new-company">회사</Label><Input id="new-company" value={draft.company} maxLength={60} onChange={(e) => setDraft({ ...draft, company: e.target.value })} autoFocus /></div>
          <div><Label htmlFor="new-title">직무</Label><Input id="new-title" value={draft.title} maxLength={80} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></div>
          <Button type="button" variant="ghost" onClick={() => setDraft(null)}>취소</Button>
          <Button type="submit">맞춰 쓰기</Button>
        </form>
      )}
      {found && found.points.length > 0 && (
        <div className="border-t border-border px-5 py-4">
          <h2 className="text-[13px] font-semibold">이 공고가 찾는 것</h2>
          <ul className="mt-2 grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {found.points.map((p) => (
              <li key={p.label} className="flex items-start gap-2 text-[13.5px] leading-snug">
                {p.projects.length ? <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <Minus className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />}
                <span className="min-w-0"><span className="font-medium">{p.label}</span> <span className="text-[12.5px] text-muted">{p.projects.length ? `프로젝트 ${p.projects.length}개에 있어요` : "내 경험에서 찾지 못했어요"}</span>{p.quote && <span className="block text-[12.5px] text-fg-2">공고: {p.quote}</span>}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border bg-primary-surface/40 px-5 py-3.5" aria-live="polite">
        <div className="min-w-0 flex-1 basis-[240px]">
          <div className="flex items-center gap-2 text-[14px] font-semibold">{matching && <Loader2 className="size-4 animate-spin text-primary" />}{state.title}{found && !run && !matching && shown > 0 && !left.length && <Badge tone="success" size="sm">{shown}개</Badge>}</div>
          <div className="mt-0.5 text-[12.5px] text-fg-2">{state.desc}{posting && !run && !matching && (found || noMatch) && <> <button type="button" className={LINK} onClick={() => void sheet.match({ only: true })}>{found ? "맞는 프로젝트만 다시 고르기" : "다시 하기"}</button></>}</div>
          {run && <Progress value={(run.done / run.total) * 100} label="작성 진행률" className="mt-2" />}
        </div>
        {(run || left.length > 0) && !matching && <Button className="w-full sm:w-auto" loading={!!run} disabled={!!run} onClick={() => void sheet.write(left)}>{!run && <Sparkles />}{run ? "쓰는 중" : posting ? "이 공고에 맞춰 쓰기" : `AI로 ${left.length}개 다듬기`}</Button>}
      </div>
      <JdDialog open={open} onOpenChange={setOpen} initial="" onApply={read} />
    </Card>
  );
}
