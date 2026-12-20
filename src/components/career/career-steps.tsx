"use client";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** 자료 등록 → 프로젝트 보관함 두 단계 표시 (자료를 올리고, 자료로 만든 프로젝트를 다듬는다) */
export function CareerSteps({ current, projectCount }: { current: "documents" | "projects"; projectCount?: number }) {
  const steps = [
    { key: "documents", n: 1, label: "자료 등록", href: "/career/documents" },
    { key: "projects", n: 2, label: "프로젝트 보관함", href: "/career/projects" },
  ] as const;
  return (
    <ol className="mb-5 flex items-center gap-1.5 text-[13px]" aria-label="자료 등록 단계">
      {steps.map((s, i) => {
        const on = s.key === current;
        return (
          <li key={s.key} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="size-3.5 text-muted" aria-hidden />}
            <Link href={s.href} aria-current={on ? "step" : undefined} className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition", on ? "bg-fg font-semibold text-bg" : "text-muted hover:bg-surface-2 hover:text-fg")}>
              <span className={cn("num inline-flex size-4 items-center justify-center rounded-full text-[10px] font-bold", on ? "bg-bg text-fg" : "bg-surface-3 text-fg-2")}>{s.n}</span>
              {s.label}
              {s.key === "projects" && projectCount !== undefined && <span className={cn("num text-[12px]", on ? "text-bg/70" : "text-muted")}>{projectCount}</span>}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
