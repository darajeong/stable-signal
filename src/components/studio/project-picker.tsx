"use client";
/**
 * 프로젝트 가져오기: MY 커리어 > 내 경험에 등록한 프로젝트 중 이 문항에 쓸 것을 여러 개 고른다.
 * 공고와 잘 맞는 프로젝트는 'AI 추천'으로 위에 올리고 이유를 보여 준다. 다른 문항에 쓴 프로젝트는 표시만 한다.
 * 고른 순서대로 번호가 붙고, 초안은 앞에서부터 쓴다.
 */
import * as React from "react";
import Link from "next/link";
import { Search, Sparkles } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Badge, Input } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Project } from "@/types";

export interface PickerRec { project: Project; reason: string }

export function ProjectPicker({ open, onOpenChange, projects, recommended, selectedIds, usedIn, onApply }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  projects: Project[];
  recommended: PickerRec[];
  selectedIds: string[];
  /** 프로젝트 id → 그 프로젝트를 쓴 다른 문항 번호들 */
  usedIn: (id: string) => number[];
  onApply: (ids: string[]) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <Body key="body" {...{ onOpenChange, projects, recommended, selectedIds, usedIn, onApply }} />}
    </Dialog>
  );
}

function Body({ onOpenChange, projects, recommended, selectedIds, usedIn, onApply }: Omit<Parameters<typeof ProjectPicker>[0], "open">) {
  const [q, setQ] = React.useState("");
  const [picked, setPicked] = React.useState<string[]>(selectedIds);
  const recIds = recommended.map((r) => r.project.id);
  const query = q.trim().toLowerCase();
  const hit = (p: Project) => !query || [p.name, p.org, p.role, p.outcome, ...p.tools, ...p.aiTags].join(" ").toLowerCase().includes(query);
  const rest = projects.filter((p) => !recIds.includes(p.id) && hit(p));
  const recs = recommended.filter((r) => hit(r.project));
  const toggle = (id: string) => setPicked((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));

  const row = (p: Project, rec?: { n: number; reason: string }) => {
    const used = usedIn(p.id);
    const order = picked.indexOf(p.id);
    const on = order >= 0;
    return (
      <li key={p.id}>
        <button type="button" onClick={() => toggle(p.id)} aria-pressed={on}
          className={cn("flex w-full items-start gap-3 rounded-[12px] border p-3.5 text-left transition", on ? "border-primary bg-primary-surface/60" : "border-border hover:bg-surface-2/60")}>
          <span className={cn("num mt-0.5 grid size-5 shrink-0 place-items-center rounded-[6px] border text-[11px] font-semibold", on ? "border-primary bg-primary text-primary-fg" : "border-border")}>{on ? order + 1 : ""}</span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-[14px] font-semibold">{p.name}</span>
              {rec && <Badge size="sm" tone="primary"><Sparkles />AI 추천 {rec.n}</Badge>}
              {used.length > 0 && <Badge size="sm" tone="info">문항 {used.join(", ")}에서 씀</Badge>}
            </span>
            <span className="mt-0.5 block text-[12px] text-muted">{p.org} · {p.period.start}~{p.period.end} · {p.role}</span>
            <span className="mt-1 block text-[13px] text-fg-2">{p.quantitative.join(" / ") || p.outcome}</span>
            {rec && <span className="mt-1 block text-[12px] text-primary">{rec.reason}</span>}
          </span>
        </button>
      </li>
    );
  };

  return (
    <DialogContent title="프로젝트 가져오기" desc="MY 커리어 > 내 경험에 등록한 프로젝트에서 여러 개 고를 수 있어요. 고른 순서대로 초안에 써요." size="lg"
      footer={<div className="flex w-full flex-wrap items-center gap-2">
        <Link href="/career/experience" className="mr-auto text-[13px] font-medium text-primary underline-offset-2 hover:underline">내 경험에서 프로젝트 추가</Link>
        <Button variant="ghost" size="sm" onClick={() => { onApply([]); onOpenChange(false); }}>AI가 알아서 고르기</Button>
        <Button size="sm" onClick={() => { onApply(picked); onOpenChange(false); }} disabled={!picked.length}>{picked.length ? `${picked.length}개 가져오기` : "프로젝트를 골라 주세요"}</Button>
      </div>}>
      <div className="space-y-4 p-6">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="프로젝트 이름·회사·도구로 찾기" className="pl-9" aria-label="프로젝트 찾기" />
        </div>
        {recs.length > 0 && (
          <section>
            <div className="mb-2 text-[13px] font-semibold">AI 추천 <span className="font-normal text-muted">· 이 공고와 비슷한 경험</span></div>
            <ul className="space-y-2">{recs.map((r) => row(r.project, { n: recIds.indexOf(r.project.id) + 1, reason: r.reason }))}</ul>
          </section>
        )}
        <section>
          <div className="mb-2 text-[13px] font-semibold">내 프로젝트 <span className="font-normal text-muted">· {rest.length}개</span></div>
          {rest.length ? <ul className="space-y-2">{rest.map((p) => row(p))}</ul> : <p className="text-[13px] text-muted">{query ? "찾는 프로젝트가 없어요." : "추천 말고 다른 프로젝트가 없어요."}</p>}
        </section>
      </div>
    </DialogContent>
  );
}
