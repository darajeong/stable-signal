"use client";
/** 공고 검색의 필터. 단추로 숨기지 않고 늘 보여 준다. 예시 공고와 실제 공고가 같은 모양을 쓴다 */
import * as React from "react";
import { Check, RotateCcw, Sparkles } from "lucide-react";
import { Card, Chip, NativeSelect, Skeleton } from "@/components/ui/primitives";

export function Filters({ active, onReset, note, children }: { /** 켜 둔 필터 수 */ active: number; onReset: () => void; note?: string; children: React.ReactNode }) {
  return (
    <Card role="group" aria-label="필터" className="mt-3 space-y-3 p-4">
      {children}
      {(note || active > 0) && (
        <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[12px] text-muted">
          <span>{note}</span>
          {active > 0 && <button type="button" onClick={onReset} className="ml-auto inline-flex items-center gap-1 font-medium text-primary hover:underline"><RotateCcw className="size-3.5" />필터 {active}개 지우기</button>}
        </div>
      )}
    </Card>
  );
}

const LABEL = "w-[60px] shrink-0 text-[12px] font-medium text-muted";
/** 고르는 단추 한 줄. 휴대폰에서는 줄이 길어지지 않게 옆으로 민다. picked가 비어 있으면 모두 보는 것이다 */
export function FilterChips({ label, options, picked, onFlip, first }: { label: string; options: readonly { value: string; label: string }[]; picked: readonly string[]; onFlip: (value: string) => void; /** 맨 앞에 둘 단추 */ first?: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 items-center gap-2 sm:items-start">
      <span className={`${LABEL} sm:leading-8`}>{label}</span>
      <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none] sm:flex-wrap">
        {first}
        {options.map((o) => <Chip key={o.value} className="shrink-0" active={picked.includes(o.value)} onClick={() => onFlip(o.value)}>{o.label}</Chip>)}
        {!options.length && <Skeleton className="h-8 w-52 rounded-full" />}
      </div>
    </div>
  );
}
export const plain = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

/** 내 프로젝트와 어울리는 직무의 공고만 */
export const RecoChip = ({ on, roles, onClick }: { on: boolean; roles: string[]; onClick: () => void }) => (
  <span title={roles.length ? roles.join(" · ") : undefined} className="shrink-0"><Chip active={on} onClick={onClick}>{on ? <Check /> : <Sparkles />}내 추천 직무만</Chip></span>
);

export function FilterSelect({ label, value, onChange, options }: { label: string; value: string | number | undefined; onChange: (value: string) => void; options: { value: string | number; label: string }[] }) {
  return (
    <label className="flex min-w-0 gap-1.5 max-sm:flex-col sm:items-center sm:gap-2"><span className={LABEL}>{label}</span>
      <NativeSelect value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="h-9 min-w-0 text-[13px] max-sm:bg-[right_8px_center] max-sm:pr-6 max-sm:pl-2.5"><option value="">전체</option>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</NativeSelect>
    </label>
  );
}
