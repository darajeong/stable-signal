"use client";
/** 공고 비교함과 비교 표. 예시 공고와 실제 공고가 같은 모양을 쓴다 */
import * as React from "react";
import { GitCompareArrows, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";

export const MOST = 3;
/** 비교함에 담거나 뺀다. 가득 찼으면 알리고 그대로 둔다 */
export function flipCompare<T>(list: T[], item: T, same: (a: T) => boolean): T[] {
  if (list.some(same)) return list.filter((x) => !same(x));
  if (list.length >= MOST) { toast.error(`최대 ${MOST}개까지 비교할 수 있어요.`); return list; }
  return [...list, item];
}

/** 비교함: 공고를 하나라도 담으면 화면 아래에 떠서, 무엇이 담겼고 몇 개 더 담으면 되는지 보여 준다 (쇼핑몰 상품 비교처럼) */
export function CompareTray({ items, onRemove, onClear, onOpen }: { items: { id: string; company: string; title: string }[]; onRemove: (id: string) => void; onClear: () => void; onOpen: () => void }) {
  if (!items.length) return null;
  const ready = items.length >= 2;
  return (
    <>
    {/* 비교함이 마지막 카드를 가리지 않게 아래 여백 */}
    <div aria-hidden className="h-24" />
    <div role="region" aria-label="공고 비교함" className="fixed inset-x-0 bottom-[76px] z-40 flex justify-center px-3 lg:bottom-6 lg:px-[210px]">
      <div className="flex w-full max-w-[760px] items-center gap-3 rounded-[18px] border border-border bg-surface/95 p-2.5 pl-4 shadow-pop backdrop-blur-md">
        <div className="hidden shrink-0 text-[13px] font-semibold sm:block">비교함 <span className="num text-primary">{items.length}</span><span className="text-muted">/{MOST}</span></div>
        <ul className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {items.map((x) => (
            <li key={x.id} className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface-2 py-1 pr-1 pl-2.5 text-[12px]">
              <span className="max-w-[160px] truncate"><b className="font-semibold">{x.company}</b><span className="hidden sm:inline"> · {x.title}</span></span>
              <button type="button" onClick={() => onRemove(x.id)} aria-label={`${x.company} 비교함에서 빼기`} className="rounded-full p-0.5 text-muted hover:bg-surface-3 hover:text-fg"><X className="size-3.5" /></button>
            </li>
          ))}
          {!ready && <li className="hidden shrink-0 items-center px-1 text-[12px] text-muted sm:flex">1개 더 담으면 비교할 수 있어요</li>}
        </ul>
        <button type="button" onClick={onClear} className="hidden shrink-0 text-[12px] text-muted hover:text-fg sm:block">비우기</button>
        <Button size="sm" disabled={!ready} onClick={onOpen} title={ready ? undefined : "2개부터 비교할 수 있어요"}><GitCompareArrows />{ready ? "비교하기" : <><span className="sm:hidden">1개 더 담기</span><span className="hidden sm:inline">비교하기</span></>}</Button>
      </div>
    </div>
    </>
  );
}

/** rows: 줄 이름과, 공고마다 보여 줄 것 */
export function CompareDialog({ open, onOpenChange, onClear, desc, rows }: { open: boolean; onOpenChange: (v: boolean) => void; onClear: () => void; desc: string; rows: [string, React.ReactNode[]][] }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="공고 비교" desc={desc} size="xl" footer={<Button variant="secondary" size="sm" onClick={() => { onOpenChange(false); onClear(); }}>비교 목록 비우기</Button>}>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[720px] table-fixed text-[13px]">
            <tbody>
              {rows.map(([label, cells]) => (
                <tr key={label} className="border-b border-border last:border-0"><th scope="row" className="w-[110px] py-3 pr-3 text-left align-top font-medium text-muted">{label}</th>{cells.map((cell, i) => <td key={i} className="py-3 pr-4 align-top leading-relaxed [overflow-wrap:anywhere]">{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
