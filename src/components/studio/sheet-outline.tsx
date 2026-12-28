"use client";
/** 경력기술서 왼쪽: 문서에 무엇을 넣을지 켜고 끄고, 프로젝트 순서를 정한다. 이름을 누르면 문서의 그 자리로 간다 */
import * as React from "react";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, Download, GripVertical, Loader2 } from "lucide-react";
import type { Project } from "@/types";
import { Badge, Card, NativeSelect } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/overlay";
import type { CareerSheet } from "@/components/studio/use-career-sheet";
import { INTRO_PARTS, introLines, type IntroPart } from "@/features/career-intro";
import { differing, unsure } from "@/features/career-history";
import { emptyYears, hiddenParts, isOn, setOn, SHEET_SORTS, sheetText, statusOf, type SheetSort, type SheetStatus } from "@/features/career-sheet";
import { useUserData } from "@/stores/data";
import { cn } from "@/lib/utils";

export const STATUS_TONE: Record<SheetStatus, "neutral" | "warning" | "info" | "success"> = { "작성 전": "neutral", "추가 정보 필요": "warning", "확인 전": "info", "작성 완료": "success" };
/** '작성 전'은 비어 있다는 뜻으로 읽혀서, 내 경험에 적은 글이 그대로 들어 있다고 알려 준다 */
export const STATUS_NAME: Record<SheetStatus, string> = { "작성 전": "적은 그대로", "추가 정보 필요": "답할 것 있음", "확인 전": "읽어 볼 것", "작성 완료": "확인함" };
const LINK = "shrink-0 text-[12.5px] font-medium text-primary hover:underline";

/** projects는 정한 순서대로 모두. looking: 자료에서 학력과 회사를 찾는 중인지 */
export function SheetOutline({ projects, sheet, hasPosting, looking, onEdit, onImport, onOpen }: { projects: Project[]; sheet: CareerSheet; hasPosting: boolean; looking: boolean; onEdit: (part: IntroPart) => void; onImport: () => void; onOpen: (id: string) => void }) {
  const { d } = useUserData();
  const { plan, items, setPlan } = sheet;
  const [setup, setSetup] = React.useState(false);
  const [rest, setRest] = React.useState(false);
  const intro = introLines(d.profile), hidden = hiddenParts(plan);
  const on = projects.filter((p) => isOn(plan, p.id)), off = projects.filter((p) => !isOn(plan, p.id));
  const years = hasPosting ? [] : emptyYears(on, d.profile.totalYears);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  /** 자료마다 값이 달라서 사용자가 봐야 할 줄 수. 고치기를 눌러 저장하면 사라진다 */
  const toCheck = (key: IntroPart) => { const k = (["education", "work", "learned", "certificates", "activities"] as const).find((x) => x === key); return k && !d.history?.checked?.includes(k) ? differing(k, d.profile[k] ?? [], d.history).length : 0; };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = [...on, ...off].map((p) => p.id);
    setPlan(() => ({ sort: "custom", order: arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))) }));
  };
  const all = (list: Project[], value: boolean) => setPlan((p) => setOn(p, list.map((x) => x.id), value));

  return (
    <div className="lg:sticky lg:top-[116px]">
      {/* 휴대폰에서는 문서가 먼저 보이게 접어 둔다 */}
      <Button size="sm" variant="secondary" className="w-full lg:hidden" aria-expanded={setup} onClick={() => setSetup((v) => !v)}>넣을 내용과 순서 정하기<ChevronDown className={cn("transition", setup && "rotate-180")} /></Button>
      <Card className={cn("p-4 max-lg:mt-2 lg:max-h-[calc(100vh-140px)] lg:overflow-y-auto lg:scroll-thin", !setup && "max-lg:hidden")}>
        <div className="flex items-center justify-between gap-2"><h2 className="text-[14px] font-semibold">문서에 넣을 것</h2><button type="button" onClick={onImport} className={cn(LINK, "inline-flex items-center gap-1")}>{looking ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}자료에서 불러오기</button></div>
        <ul className="mt-2 divide-y divide-border">
          {INTRO_PARTS.map((x) => { const filled = intro[x.key].length > 0, check = toCheck(x.key), found = filled ? 0 : unsure(x.key, d.history); return (
            <li key={x.key} className="flex min-h-12 items-center gap-3 py-1.5">
              <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium">{x.label}{check > 0 && <Badge size="sm" tone="warning">확인할 것 {check}</Badge>}</span><span className="block truncate text-[12px] text-muted">{filled ? x.title : found ? `비어 있음 · 자료에서 ${found}개를 찾았는데 확인이 필요해요` : `비어 있음 · ${x.empty}`}</span></span>
              <button type="button" onClick={() => onEdit(x.key)} aria-label={`${x.label} ${filled ? "고치기" : "적기"}`} className={LINK}>{filled ? "고치기" : "적기"}</button>
              <Switch checked={!hidden.includes(x.key)} onCheckedChange={(value) => setPlan((now) => ({ hide: value ? hiddenParts(now).filter((k) => k !== x.key) : [...hiddenParts(now), x.key] }))} label={`${x.label} 넣기`} />
            </li>
          ); })}
        </ul>
        <div className="mt-3 flex items-center gap-2 border-t border-border pt-4">
          <h2 className="flex-1 text-[14px] font-semibold">프로젝트 <span className="num">{on.length}</span>개</h2>
          <NativeSelect aria-label="프로젝트 순서" className="h-9 w-auto rounded-[9px] pl-3 text-[12.5px]" value={plan.sort} onChange={(e) => { const sort = e.target.value as SheetSort; setPlan(() => ({ sort, ...(sort === "custom" && !plan.order.length && { order: projects.map((p) => p.id) }) })); }}>
            {SHEET_SORTS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}{(hasPosting || plan.sort === "fit") && <option value="fit">{hasPosting ? "공고에 가까운 순" : "직무에 가까운 순"}</option>}{(plan.sort === "custom" || plan.order.length > 0) && <option value="custom">정해 둔 순서</option>}
          </NativeSelect>
        </div>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={on.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <ul className="mt-2 divide-y divide-border">
              {on.map((p) => <Row key={p.id} id={p.id} name={sheetText(p, items[p.id]).name} status={statusOf(p, items[p.id])} onOpen={() => onOpen(p.id)} onOff={() => all([p], false)} />)}
            </ul>
          </SortableContext>
        </DndContext>
        {off.length > 0 && (
          <div className="mt-2">
            <div className="flex items-center justify-between gap-2"><button type="button" aria-expanded={rest} onClick={() => setRest((v) => !v)} className="inline-flex items-center gap-1 py-2 text-[13px] text-fg-2 hover:text-fg">뺀 프로젝트 {off.length}개<ChevronDown className={cn("size-4 transition", rest && "rotate-180")} /></button>{rest && <button type="button" onClick={() => all(off, true)} className={LINK}>모두 넣기</button>}</div>
            {rest && <ul className="divide-y divide-border">{off.map((p) => <li key={p.id} className="flex min-h-10 items-center gap-3 py-1.5"><span className="min-w-0 flex-1 truncate text-[13px] text-muted">{sheetText(p, items[p.id]).name}</span><Switch checked={false} onCheckedChange={() => all([p], true)} label={`${p.name} 넣기`} /></li>)}</ul>}
          </div>
        )}
        <p className="mt-3 text-[12px] leading-relaxed text-muted">점을 잡고 끌면 순서가 바뀌고, 스위치를 끄면 문서에서 빠져요. 비어 있는 것은 켜 두어도 문서에 나오지 않아요.{years.length > 0 && ` 참고로 ${years.join(", ")}년에 한 프로젝트가 없어요. 꼭 채우지 않아도 돼요.`}</p>
      </Card>
    </div>
  );
}

function Row({ id, name, status, onOpen, onOff }: { id: string; name: string; status: SheetStatus; onOpen: () => void; onOff: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("flex items-center gap-2 bg-surface py-2", isDragging && "relative z-10 rounded-[8px] shadow-pop")}>
      <button type="button" {...attributes} {...listeners} className="cursor-grab touch-none text-muted active:cursor-grabbing" aria-label={`${name} 순서 바꾸기`}><GripVertical className="size-4" /></button>
      <button type="button" onClick={onOpen} title={name} className="group min-w-0 flex-1 text-left"><span className="block truncate text-[13px] font-medium group-hover:text-primary">{name}</span><Badge size="sm" tone={STATUS_TONE[status]} className="mt-0.5">{STATUS_NAME[status]}</Badge></button>
      <Switch checked onCheckedChange={onOff} label={`${name} 넣기`} />
    </li>
  );
}
