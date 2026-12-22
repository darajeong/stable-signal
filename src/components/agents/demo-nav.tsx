"use client";
/** 시그 데모의 하위 메뉴. 다른 화면의 탭(ui/overlay TabsList)과 같은 모양이고, 스크롤해도 헤더 아래에 남아 지금 보는 구역에 밑줄을 긋는다. */
import * as React from "react";
import { ListChecks, Play, Server, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { id: "backend-execution", label: "실제 백엔드 실행", icon: Server },
  { id: "quick-simulation", label: "빠른 시뮬레이션", icon: Play },
  { id: "user-comparison", label: "4명 비교", icon: Users },
  { id: "verification-records", label: "검증 기록", icon: ListChecks },
];
const LINE = 140; // 헤더(56) + 이 메뉴(40) 아래로 조금 여유. 구역 제목이 이 선을 넘으면 그 구역을 보는 중

export function DemoNav() {
  const [active, setActive] = React.useState(SECTIONS[0].id);
  React.useEffect(() => {
    const onScroll = () => {
      const passed = SECTIONS.filter((s) => (document.getElementById(s.id)?.getBoundingClientRect().top ?? Infinity) <= LINE);
      const bottom = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      setActive((bottom ? SECTIONS.at(-1)! : passed.at(-1) ?? SECTIONS[0]).id);
    };
    const first = requestAnimationFrame(onScroll); // 주소의 #구역으로 바로 들어온 경우
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scrollend", onScroll);
    return () => { cancelAnimationFrame(first); window.removeEventListener("scroll", onScroll); window.removeEventListener("scrollend", onScroll); };
  }, []);
  return (
    <nav aria-label="데모 영역" className="sticky top-14 z-20 flex items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-border bg-bg scroll-thin">
      {SECTIONS.map(({ id, label, icon: Icon }) => (
        <a key={id} href={`#${id}`} onClick={() => setActive(id)} aria-current={active === id ? "location" : undefined}
          className={cn("relative inline-flex h-10 shrink-0 items-center gap-1.5 border-b-2 px-3 text-[14px] font-medium transition hover:text-fg", active === id ? "border-fg text-fg" : "border-transparent text-muted")}>
          <Icon className="size-4" />{label}
        </a>
      ))}
    </nav>
  );
}
