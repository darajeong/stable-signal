"use client";
/** 자기소개서 맨 위: 어느 공고에 낼지 고른다. 경력기술서 맨 위(posting-bar.tsx)와 같은 모양이고 같은 창을 쓴다 */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ListPlus, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/overlay";
import { WAYS } from "@/components/studio/posting-bar";
import { PostingDialog, type PostingAsk } from "@/components/studio/posting-dialog";
import { NO_TARGET, type SheetTarget } from "@/features/career-sheet";
import { REAL_JOBS } from "@/features/real-jobs/client";
import { POSTING_FILES } from "@/hooks/use-posting-input";

/** label: 고른 공고나 회사 이름. read: 공고를 읽었는지(전에 회사만 적고 쓴 글이면 아니다). note: 그 공고에서 읽은 것 */
export function CoverPostingBar({ label, read, note, targets, target, total, written, disabled, onPick, onPaste }: {
  label?: string; read?: boolean; note?: string; targets: SheetTarget[]; target?: SheetTarget; total: number; written: number; disabled?: boolean; onPick: (key: string) => void; onPaste: () => void;
}) {
  const [ask, setAsk] = React.useState<PostingAsk | null>(null);
  const picker = React.useRef<HTMLInputElement>(null), client = useQueryClient();
  const open = (way: (typeof WAYS)[number]["way"]) => { if (way === "file") picker.current?.click(); else setAsk({ way }); };
  const drop = (e: React.DragEvent) => { const file = e.dataTransfer.files[0]; if (!file || disabled) return; e.preventDefault(); setAsk({ way: "direct", file }); };
  return (
    <Card className="mb-5 overflow-hidden" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }} onDrop={drop}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
        <div className="min-w-0 flex-1 basis-[300px]">
          <h2 className="text-[17px] leading-snug font-semibold tracking-tight [overflow-wrap:anywhere]">{label ?? "어느 공고에 낼 자기소개서인가요?"}</h2>
          <p className="mt-1 text-[13px] text-fg-2">{label
            ? <>{read ? "이 공고에 맞는 경험으로 써요." : "아직 공고를 넣지 않았어요. 넣으면 요건에 맞는 경험을 골라 드려요."}{note && ` ${note}`} <button type="button" disabled={disabled} className="font-medium text-primary hover:underline" onClick={() => onPick(NO_TARGET)}>{read ? "공고 빼기" : "회사 빼기"}</button></>
            : "공고를 고르면 그 공고에 맞는 경험을 골라서 써요. 공고 없이 문항만 적어도 돼요."}</p>
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:flex-col" onPointerEnter={() => void client.prefetchQuery(REAL_JOBS)}>
          {label ? (
            <Dropdown>
              <DropdownTrigger asChild><Button variant="secondary" disabled={disabled}><RefreshCw />{read ? "공고 바꾸기" : "공고 넣기"}<ChevronDown /></Button></DropdownTrigger>
              <DropdownContent>{WAYS.map((w) => <DropdownItem key={w.way} icon={w.icon} onSelect={() => open(w.way)}>{w.name}</DropdownItem>)}</DropdownContent>
            </Dropdown>
          ) : WAYS.map((w) => <Button key={w.way} variant="secondary" disabled={disabled} onClick={() => open(w.way)}>{w.icon}{w.name}</Button>)}
          <input ref={picker} type="file" accept={POSTING_FILES} className="hidden" aria-label="공고 파일 고르기" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) setAsk({ way: "direct", file }); }} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border bg-primary-surface/40 px-5 py-3.5">
        <div className="min-w-0 flex-1 basis-[240px]">
          <div className="text-[14px] font-semibold">{!total ? "아래에 문항을 적으면 초안을 만들 수 있어요" : written === total ? `문항 ${total}개를 모두 썼어요` : `문항 ${total}개 가운데 ${written}개를 썼어요`}</div>
          <div className="mt-0.5 text-[12.5px] text-fg-2">받은 문항이 여러 개면 한꺼번에 붙여넣으세요. 문항마다 나누고 글자 수도 가져와요.</div>
        </div>
        <Button variant="secondary" className="max-sm:w-full" onClick={onPaste}><ListPlus />문항 여러 개 붙여넣기</Button>
      </div>
      <PostingDialog ask={ask} onClose={() => setAsk(null)} targets={targets} target={target} onPick={onPick} doc="자기소개서" />
    </Card>
  );
}
