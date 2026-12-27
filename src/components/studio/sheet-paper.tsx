"use client";
/** 경력기술서 문서. 내려받는 글과 똑같이 보이고, 글을 누르면 그 자리에서 고친다 */
import * as React from "react";
import type { Project } from "@/types";
import { Badge } from "@/components/ui/primitives";
import type { CareerSheet } from "@/components/studio/use-career-sheet";
import { ProjectTools } from "@/components/studio/project-tools";
import { STATUS_NAME, STATUS_TONE } from "@/components/studio/sheet-outline";
import { INTRO_PARTS, type IntroPart } from "@/features/career-intro";
import { statusOf, type FinalPart } from "@/features/career-sheet";
import { blocksToHtml } from "@/features/resume";
import { cn } from "@/lib/utils";

const EDIT = "absolute top-1.5 right-2 rounded-[6px] px-1.5 py-0.5 text-[12.5px] font-medium text-primary hover:underline";
const Text = ({ lines, className }: { lines: FinalPart["lines"]; className?: string }) => <div className={cn("ss-prose break-words [&>:first-child]:mt-0!", className)} dangerouslySetInnerHTML={{ __html: blocksToHtml(lines) }} />;

export function SheetPaper({ parts, projects, sheet, hasPosting, open, onOpen, onEdit }: { parts: FinalPart[]; projects: Project[]; sheet: CareerSheet; hasPosting: boolean; /** 펼쳐서 고치는 프로젝트 */ open: string | null; onOpen: (id: string | null) => void; onEdit: (part: IntroPart) => void }) {
  return (
    <div className="force-light rounded-[14px] border border-border bg-white px-2 py-6 text-fg sm:px-7 sm:py-8">
      {parts.map((part) => {
        const id = part.key.startsWith("project:") ? part.key.slice(8) : null, p = id && projects.find((x) => x.id === id);
        if (part.key === "projects") return <Text key={part.key} lines={part.lines} className="mt-6 px-3" />;
        if (!p) {
          const key = part.key === "head" ? "personal" : (part.key as IntroPart), label = part.key === "head" ? "이름" : INTRO_PARTS.find((x) => x.key === key)?.label;
          return (
            <section key={part.key} className={cn("group relative rounded-[10px] px-3 py-1.5 transition hover:bg-surface-2/60", part.key !== "head" && "mt-4")}>
              <Text lines={part.lines} className="pr-14" />
              <button type="button" className={EDIT} onClick={() => onEdit(key)} aria-label={`${label} 고치기`}>고치기</button>
            </section>
          );
        }
        const status = statusOf(p, sheet.items[p.id]), on = open === p.id, busy = sheet.isBusy(p.id);
        return (
          <section key={part.key} id={`sheet-${p.id}`} className={cn("relative mt-3 scroll-mt-24 rounded-[12px] px-3 py-2.5 transition", on ? "bg-white ring-2 ring-primary/40" : "hover:bg-surface-2/60")}>
            {/* 글을 끌어서 고르는 중이면 펼치지 않는다. 자판으로는 오른쪽 단추를 쓴다 */}
            <div className="cursor-pointer" onClick={() => { if (!window.getSelection()?.toString()) onOpen(on ? null : p.id); }}><Text lines={part.lines} className={cn("[&>h3]:pr-32", busy && "animate-pulse opacity-50")} /></div>
            <div className="absolute top-2 right-2 flex items-center gap-1.5">
              <Badge size="sm" tone={busy ? "primary" : STATUS_TONE[status]}>{busy ? "쓰는 중" : STATUS_NAME[status]}</Badge>
              <button type="button" aria-expanded={on} onClick={() => onOpen(on ? null : p.id)} className="rounded-[6px] px-1.5 py-0.5 text-[12.5px] font-medium text-primary hover:underline" aria-label={`${p.name} ${on ? "고치기 닫기" : "고치기"}`}>{on ? "닫기" : "고치기"}</button>
            </div>
            {on && <ProjectTools project={p} sheet={sheet} hasPosting={hasPosting} />}
          </section>
        );
      })}
    </div>
  );
}
