"use client";
/** 시그 데모 아래쪽의 접어 두는 칸. 주소의 #구역이 이 칸이거나 이 칸 안이면 펼쳐서 보여 준다. */
import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function DemoFold({ id, title, desc, className, children }: { id: string; title: string; desc: string; className?: string; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    const check = () => {
      const target = document.getElementById(location.hash.slice(1));
      if (!target || !ref.current?.contains(target)) return;
      setOpen(true);
      setTimeout(() => target.scrollIntoView(), 50); // 펼쳐진 뒤의 위치로
    };
    const first = setTimeout(check, 0); // 주소의 #구역으로 바로 들어온 경우
    window.addEventListener("hashchange", check);
    return () => { clearTimeout(first); window.removeEventListener("hashchange", check); };
  }, []);
  return (
    <details ref={ref} id={id} open={open} onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }} className={cn("scroll-mt-32 rounded-[14px] border border-border bg-surface", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 break-keep"><span className="block text-[15px] font-semibold">{title}</span><span className="mt-0.5 block text-[13px] text-muted">{desc}</span></span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted transition", open && "rotate-180")} />
      </summary>
      <div className="space-y-4 border-t border-border p-5">{children}</div>
    </details>
  );
}
