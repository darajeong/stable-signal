"use client";
/** 경력기술서 바로 가기 메뉴. 다른 화면의 탭(ui/overlay TabsList)과 같은 모양이다. 스크롤해도 맨 위에 남아 있고, 지금 보는 곳에 밑줄을 긋는다. 문서에 있는 부분만 나온다 */
import * as React from "react";
import { partId } from "@/components/studio/sheet-paper";
import { INTRO_PARTS } from "@/features/career-intro";
import type { FinalPart } from "@/features/career-sheet";
import { cn } from "@/lib/utils";

/** 사이트의 다른 메뉴처럼 한글로 쓴다. 왼쪽 목록과 같은 이름이다 */
const NAME: Record<string, string> = { ...Object.fromEntries(INTRO_PARTS.map((x) => [x.key, x.label])), projects: "프로젝트" };
/** 화면 위의 메뉴 두 줄(56 + 40) 아래로 조금 여유. 제목이 이 선을 넘으면 그 부분을 보는 중이다 */
const LINE = 140;

export function SheetNav({ parts }: { parts: FinalPart[] }) {
  const items = parts.filter((p) => p.key in NAME).map((p) => p.key), keys = items.join(" ");
  const [active, setActive] = React.useState("");
  const bar = React.useRef<HTMLElement>(null);
  /** 메뉴를 눌러 움직이는 동안에는 지나가는 부분을 켜지 않는다 */
  const moving = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const settle = React.useCallback(() => { if (moving.current) clearTimeout(moving.current); moving.current = null; }, []);

  React.useEffect(() => {
    const list = keys.split(" ");
    const look = () => {
      if (moving.current) return;
      // 끝에 가까워지면 선을 아래로 내린다. 마지막 부분들은 짧아서 화면 맨 위까지 올라오지 못한다
      const height = window.innerHeight, left = document.documentElement.scrollHeight - height - window.scrollY;
      const line = LINE + Math.max(0, 1 - left / (height / 2)) * (height - LINE);
      setActive(list.filter((key) => (document.getElementById(partId(key))?.getBoundingClientRect().top ?? Infinity) <= line).at(-1) ?? list[0]);
    };
    const first = requestAnimationFrame(look);
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("scrollend", settle);
    window.addEventListener("resize", look);
    return () => { cancelAnimationFrame(first); window.removeEventListener("scroll", look); window.removeEventListener("scrollend", settle); window.removeEventListener("resize", look); };
  }, [keys, settle]);

  // 메뉴가 화면보다 길면 켜진 것이 보이게 옆으로 민다
  React.useEffect(() => {
    const nav = bar.current, on = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && on) nav.scrollTo({ left: on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [active]);

  const go = (key: string) => {
    settle();
    moving.current = setTimeout(settle, 1500); // 움직일 것이 없으면 scrollend가 오지 않는다
    setActive(key);
    document.getElementById(partId(key))?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <nav ref={bar} aria-label="경력기술서 바로 가기" className="sticky top-14 z-20 mt-5 flex items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-border bg-bg [scrollbar-width:none]">
      {items.map((key) => (
        <button key={key} type="button" onClick={() => go(key)} aria-current={active === key ? "location" : undefined}
          className={cn("inline-flex h-10 shrink-0 items-center border-b-2 px-3 text-[14px] font-medium whitespace-nowrap transition hover:text-fg", active === key ? "border-fg text-fg" : "border-transparent text-muted")}>{NAME[key]}</button>
      ))}
    </nav>
  );
}
