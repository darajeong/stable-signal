"use client";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useUserData } from "@/stores/data";
import { cn } from "@/lib/utils";

/**
 * 자료 등록 → 내 정보 확인 → 프로젝트 보관함 흐름 표시 (자료 등록·프로젝트 보관함 화면 위).
 * 자료를 올리면 내 프로필의 '나에 대한 정보'가 채워지고, 자료로 프로젝트를 만든다.
 */
export function CareerSteps({ current, projectCount }: { current: "documents" | "projects"; projectCount?: number }) {
  const { d } = useUserData();
  const toCheck = Object.values(d.profileSources ?? {}).filter((v) => v && !v.confirmed).length;
  const steps = [
    { key: "documents", label: "자료 등록", href: "/career/documents", count: undefined as number | undefined, hint: undefined as string | undefined },
    { key: "facts", label: "내 정보 확인", href: "/career/profile#facts", count: toCheck || undefined, hint: toCheck ? `자료에서 채운 ${toCheck}칸을 확인해 주세요` : "자료에서 찾은 경력·기술·자격증" },
    { key: "projects", label: "프로젝트 보관함", href: "/career/projects", count: projectCount, hint: undefined },
  ];
  return (
    <ol className="mb-5 flex flex-wrap items-center gap-1.5 text-[13px]" aria-label="자료 등록 단계">
      {steps.map((s, i) => {
        const on = s.key === current;
        return (
          <li key={s.key} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="size-3.5 text-muted" aria-hidden />}
            <Link href={s.href} title={s.hint} aria-current={on ? "step" : undefined} className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition", on ? "bg-fg font-semibold text-bg" : "text-muted hover:bg-surface-2 hover:text-fg")}>
              <span className={cn("num inline-flex size-4 items-center justify-center rounded-full text-[10px] font-bold", on ? "bg-bg text-fg" : "bg-surface-3 text-fg-2")}>{i + 1}</span>
              {s.label}
              {s.count !== undefined && <span className={cn("num text-[12px]", on ? "text-bg/70" : s.key === "facts" ? "rounded-full bg-primary px-1.5 text-[11px] font-semibold text-white" : "text-muted")}>{s.count}</span>}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
