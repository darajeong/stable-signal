"use client";
import * as React from "react";
import Link from "next/link";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { CHANNELS, readConnections, type Connections } from "@/features/backend/reminders";
import { STYLES } from "@/features/site-ai/client";
import { useData, useMe, type Settings } from "@/stores/data";
import { COMPACT_SELECT, ModelSettings, Pick } from "@/components/settings/model-settings";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { NativeSelect } from "@/components/ui/primitives";

/** 대화창 위 '시그 설정'을 누르면 열리는 작은 메뉴: 생각의 깊이, 문서 스타일, 알림 받을 곳. 대화창 모양은 그대로 둔다 */
export function SigOptions({ onLeave }: { onLeave: () => void }) {
  const { data } = useMe();
  const update = useData((s) => s.update);
  const [open, setOpen] = React.useState(false);
  const [links, setLinks] = React.useState<Connections | null | "실패">(null);
  const change = (next: boolean) => {
    setOpen(next);
    if (next) readConnections().then(setLinks).catch(() => setLinks("실패"));
  };
  const state = (id: (typeof CHANNELS)[number]["id"]) => {
    if (!links) return "확인 중…";
    if (links === "실패") return "확인 못함";
    return (id === "slack" ? links.slack : links.google[id]) ? "연결됨" : "연결 안 됨";
  };
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <button type="button" className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-[6px] px-1 py-0.5 text-[11px] text-muted hover:bg-surface-2 hover:text-fg" ><SlidersHorizontal className="size-3" />시그 설정<ChevronDown className="size-3" /></button>
      </PopoverTrigger>
      <PopoverContent className="w-[288px] p-3">
        <div className="mb-1 text-[11px] font-medium text-muted">AI · 문서 스타일</div>
        <ModelSettings compact />
        <Pick compact title="문서 스타일">
          <NativeSelect aria-label="문서 작성 스타일" value={data?.settings.writingStyle} onChange={(e) => update((d) => ({ settings: { ...d.settings, writingStyle: e.target.value as Settings["writingStyle"] } }))} className={COMPACT_SELECT}>
            {Object.keys(STYLES).map((x) => <option key={x}>{x}</option>)}
          </NativeSelect>
        </Pick>
        <div className="mt-3 border-t border-border pt-2.5 text-[11px] font-medium text-muted">알림 받을 곳</div>
        <ul className="mt-1 space-y-1 text-[12px]">
          {CHANNELS.map((c) => <li key={c.id} className="flex items-center justify-between"><span>{c.label}</span><span className={state(c.id) === "연결됨" ? "font-medium text-success" : "text-muted"}>{state(c.id)}</span></li>)}
        </ul>
        <Link href="/settings#integrations" onClick={() => { setOpen(false); onLeave(); }} className="mt-2.5 block text-[12px] font-medium text-primary hover:underline">연결 설정 열기</Link>
      </PopoverContent>
    </Popover>
  );
}
