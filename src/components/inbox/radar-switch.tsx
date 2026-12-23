import Link from "next/link";
import { cn } from "@/lib/utils";

const VIEWS = [
  { id: "alerts", label: "내 알림", href: "/inbox" },
  { id: "demo", label: "시그 데모", href: "/demo" },
] as const;

/** 시그 레이더 제목 오른쪽의 전환 버튼. 내 알림(/inbox)과 시그 데모(/demo)를 오간다. */
export function RadarSwitch({ current }: { current: (typeof VIEWS)[number]["id"] }) {
  return (
    <nav aria-label="시그 레이더 화면" className="flex gap-1 rounded-[12px] border border-border bg-surface-2 p-1">
      {VIEWS.map(({ id, label, href }) => (
        <Link key={id} href={href} aria-current={current === id ? "page" : undefined}
          className={cn("rounded-[9px] px-4 py-1.5 text-[14px] font-semibold transition", current === id ? "bg-primary text-primary-fg" : "text-fg-2 hover:text-fg")}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
