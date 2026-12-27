/** 경력기술서 안의 두 화면: 프로젝트마다 쓰기(/studio/resume/write)와 문서 하나를 공고에 맞춰 다듬기(/studio/resume) */
import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [{ key: "write", label: "프로젝트별로 쓰기", href: "/studio/resume/write" }, { key: "edit", label: "문서 다듬기", href: "/studio/resume" }] as const;

/** query는 지금 보고 있는 공고(job=, record=). 화면을 옮겨도 같은 공고로 이어진다 */
export function SheetTabs({ current, query }: { current: (typeof TABS)[number]["key"]; query?: string }) {
  return (
    <nav aria-label="경력기술서" className="mb-5 flex gap-1 border-b border-border">
      {TABS.map((t) => (
        <Link key={t.key} href={query ? `${t.href}?${query}` : t.href} aria-current={t.key === current ? "page" : undefined}
          className={cn("-mb-px border-b-2 px-3 py-2.5 text-[14px] font-medium transition", t.key === current ? "border-fg text-fg" : "border-transparent text-muted hover:text-fg")}>{t.label}</Link>
      ))}
    </nav>
  );
}
