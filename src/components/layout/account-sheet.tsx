"use client";
/**
 * 휴대폰의 사용자 메뉴. 헤더의 프로필(또는 전체 메뉴 맨 아래 내 이름)을 누르면 아래에서 올라온다.
 * PC의 드롭다운(sidebar.tsx의 UserMenu)과 같은 목록(useAccountMenu)을 쓴다.
 * 위쪽 손잡이나 이름 줄을 아래로 끌어내리거나, 바깥을 누르거나, Esc를 누르면 닫힌다.
 */
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { ChevronRight, LogIn } from "lucide-react";
import { Avatar } from "@/components/ui/primitives";
import { useMe } from "@/stores/data";
import { useUI } from "@/stores/ui";
import { useAccountMenu } from "./sidebar";

/** 이만큼(px) 끌어내리면 닫는다 */
const CLOSE_AT = 80;

export function AccountSheet() {
  const { accountMenuOpen, setAccountMenu } = useUI();
  const { data } = useMe();
  const { user, isGuest, sections } = useAccountMenu();
  const panel = React.useRef<HTMLDivElement>(null);
  const from = React.useRef<number | null>(null);

  const pull = (y: number) => {
    if (from.current === null || !panel.current) return;
    panel.current.style.transition = "none";
    panel.current.style.transform = `translateY(${Math.max(0, y - from.current)}px)`;
  };
  const drop = (y: number) => {
    if (from.current === null || !panel.current) return;
    const far = y - from.current > CLOSE_AT;
    from.current = null;
    if (far) return setAccountMenu(false);
    panel.current.style.transition = "transform 200ms ease-out";
    panel.current.style.transform = "";
  };

  return (
    <D.Root open={accountMenuOpen} onOpenChange={setAccountMenu}>
      <D.Portal>
        <D.Overlay className="slide-dim fixed inset-0 z-[80] bg-black/40" />
        <D.Content ref={panel} aria-describedby={undefined} className="slide-bottom fixed inset-x-0 bottom-0 z-[81] mx-auto flex max-h-[88dvh] w-full max-w-[560px] flex-col rounded-t-[24px] bg-surface shadow-pop outline-none">
          <D.Close className="sr-only">닫기</D.Close>
          <div
            className="shrink-0 cursor-grab touch-none px-5 pt-2.5 pb-3 select-none"
            onPointerDown={(e) => { from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => pull(e.clientY)}
            onPointerUp={(e) => drop(e.clientY)}
            onPointerCancel={() => { if (from.current !== null) drop(from.current); }}
          >
            <span aria-hidden className="mx-auto block h-1 w-12 rounded-full bg-surface-3" />
            <div className="mt-5 flex items-center gap-3">
              <Avatar name={user.name} color={user.avatarColor} src={data?.settings.avatar} size={40} />
              <div className="min-w-0">
                <D.Title className="truncate text-[16px] font-semibold text-fg">{user.name}{isGuest && <span className="ml-1.5 text-[12px] font-normal text-muted">게스트</span>}</D.Title>
                <div className="truncate text-[13px] text-muted">{user.persona.split(" · ").slice(0, 2).join(" · ")}</div>
              </div>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(16px+env(safe-area-inset-bottom))]">
            {sections.map((section, i) => (
              <div key={i} className={i > 0 ? "mt-2 border-t border-border pt-2" : undefined}>
                {section.label && <div className="px-3 pt-1 pb-1.5 text-[12px] font-medium text-muted">{section.label}</div>}
                {section.items.map((it) => (
                  <button key={it.key} type="button" onClick={() => { setAccountMenu(false); it.run(); }} className="flex h-12 w-full items-center gap-3 rounded-[12px] px-3 text-left text-[15px] text-fg transition active:bg-surface-2">
                    <span className="flex w-6 shrink-0 justify-center text-fg-2 [&_svg]:size-5 [&>span]:scale-[1.3]">{it.icon ?? <LogIn />}</span>
                    <span className="flex-1 truncate">{it.label}</span>
                    {it.current && <span className="text-[12px] text-primary">현재</span>}
                    {it.page && <ChevronRight className="size-4 text-muted" />}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
