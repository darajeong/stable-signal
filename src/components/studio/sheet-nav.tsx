"use client";
/** 경력기술서 바로 가기 메뉴. 공고 분석의 항목 바로가기(jobs/sections JumpBar)와 같은 모양이다. 스크롤해도 맨 위에 남아 있고, 지금 보는 곳을 검정으로 채운다. 문서에 있는 부분만 나온다 */
import * as React from "react";
import { partId } from "@/components/studio/sheet-paper";
import { INTRO_PARTS } from "@/features/career-intro";
import type { FinalPart } from "@/features/career-sheet";
import { cn } from "@/lib/utils";

/** 문서의 제목과 같은 영어 이름을 쓴다 */
const NAME: Record<string, string> = { ...Object.fromEntries(INTRO_PARTS.map((x) => [x.key, x.title])), projects: "Project Experience" };
/** 화면 위의 메뉴 두 줄(56 + 53) 아래로 조금 여유. 제목이 이 선을 넘으면 그 부분을 보는 중이다 */
const LINE = 153;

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
    <nav ref={bar} aria-label="경력기술서 바로 가기" className="sticky top-14 z-20 mt-5 -mx-1 flex items-center gap-1.5 overflow-x-auto overflow-y-hidden border-b border-border bg-bg/90 px-1 py-2.5 backdrop-blur-md [scrollbar-width:none]">
      {items.map((key) => (
        <button key={key} type="button" onClick={() => go(key)} aria-current={active === key ? "location" : undefined}
          className={cn("shrink-0 rounded-full px-3 py-1.5 text-[13px] whitespace-nowrap transition", active === key ? "bg-fg font-medium text-bg" : "text-fg-2 hover:bg-surface-2")}>{NAME[key]}</button>
      ))}
    </nav>
  );
}
