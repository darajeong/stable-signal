"use client";
/** 최종 경력기술서: 맨 위에 넣을 소개(학력·강점 등), 넣을 프로젝트와 순서를 정하고 복사·PDF·Word로 가져간다 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, ClipboardCopy, FileDown, FileText, GripVertical, PenLine } from "lucide-react";
import { toast } from "sonner";
import type { Project, Resume } from "@/types";
import { Badge, Callout, Card, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/overlay";
import { STATUS_TONE } from "@/components/studio/sheet-card";
import type { CareerSheet } from "@/components/studio/use-career-sheet";
import { INTRO_PARTS, introLines } from "@/features/career-intro";
import { finalBlocks, hiddenParts, plainText, sheetText, sortProjects, statusOf, type SheetSort, type SheetTarget } from "@/features/career-sheet";
import { blocksToHtml, type Block } from "@/features/resume";
import { exportDocx, exportPdf } from "@/lib/export";
import { useData, useUserData } from "@/stores/data";
import { cn, uid } from "@/lib/utils";

const SORTS: { value: SheetSort; label: string }[] = [{ value: "recent", label: "최근 순" }, { value: "fit", label: "직무 관련 순" }, { value: "custom", label: "직접 정하기" }];

/** onOpen: 프로젝트별 경력기술서에서 그 프로젝트를 연다 */
export function SheetFinal({ projects, sheet, target, onOpen }: { projects: Project[]; sheet: CareerSheet; target?: SheetTarget; onOpen: (p: Project) => void }) {
  const { d, user } = useUserData();
  const update = useData((s) => s.update), saveResume = useData((s) => s.saveResume);
  const router = useRouter();
  const { plan, setPlan } = sheet;
  const paper = React.useRef<HTMLDivElement>(null);
  const [saving, setSaving] = React.useState("");
  const [setup, setSetup] = React.useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const sorted = sortProjects(projects, plan), shown = sorted.filter((p) => !plan.excluded.includes(p.id));
  const hidden = hiddenParts(plan);
  const blocks = finalBlocks({ name: user.name, target, totalYears: d.profile.totalYears, projects: shown, items: plan.items, facts: d.profile, hide: hidden });
  const intro = introLines(d.profile);
  const html = blocksToHtml(blocks.map((b, i): Block => ({ ...b, id: `f${i}`, section: "" })));
  const title = [user.name, target?.label, "경력기술서"].filter(Boolean).join("_").replace(/[\\/:*?"<>|·\s]+/g, "_");
  const unread = shown.filter((p) => statusOf(p, plan.items[p.id]) !== "작성 완료");

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = sorted.map((p) => p.id);
    setPlan(() => ({ sort: "custom", order: arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))) }));
  };
  const take = async (label: string, action: () => Promise<void>) => {
    if (saving) return;
    setSaving(label);
    try { await action(); toast.success(`${label} 파일을 내려받았어요.`); } catch { toast.error(`${label} 파일을 만들지 못했어요. 잠시 뒤 다시 해 주세요.`); } finally { setSaving(""); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(plainText(blocks)); toast.success("전체 내용을 복사했어요."); } catch { toast.error("복사하지 못했어요. 브라우저에서 복사를 허용해 주세요."); } };
  /** 문서 보관함의 경력기술서로 저장한다. 같은 직무로 저장한 문서가 있으면 지금 내용을 버전에 남기고 바꾼다 */
  const toDocument = () => {
    const custom = target?.custom ?? (target?.role ? { companyName: "희망 직무", jobTitle: target.role } : undefined);
    const list = d.resumes.filter((r) => r.kind === "경력기술서");
    const same = target ? list.find((r) => (target.jobId ? r.jobId === target.jobId : r.custom && r.custom.companyName === custom?.companyName && r.custom.jobTitle === custom.jobTitle)) : list.find((r) => !r.jobId && !r.custom);
    let id = same?.id;
    if (same) { saveResume(same.id, same.html, "가져오기 전 내용", "직접 수정"); saveResume(same.id, html, "최종 경력기술서 가져오기", "직접 수정"); }
    else {
      const now = new Date().toISOString();
      id = target ? uid("resume") : `resume-${d.userId}-master`;
      const doc: Resume = { id, userId: d.userId, title: target ? `${target.label.replace(" · ", " ")} 경력기술서` : "마스터 경력기술서", ...(target?.jobId ? { jobId: target.jobId, applicationId: d.applications.find((a) => a.jobId === target.jobId)?.id } : { custom }), kind: "경력기술서", html, updatedAt: now, versions: [{ id: uid("ver"), label: "최종 경력기술서", createdAt: now, html, source: "원본" }] };
      update((u) => ({ resumes: [...u.resumes, doc] }));
    }
    // 다듬은 이름을 남겨, 문서에서 어느 프로젝트인지 알아볼 수 있게 한다
    update((u) => ({ projects: u.projects.map((p) => { const name = plan.items[p.id]?.name; return name && name !== p.name && shown.some((x) => x.id === p.id) ? { ...p, titles: [...new Set([...(p.titles ?? []), name])] } : p; }) }));
    toast.success("문서로 저장했어요.", { description: "이제 문장을 다듬고 공고에 맞춰 볼 수 있어요." });
    router.push(`/studio/resume?doc=${encodeURIComponent(id!)}${target?.jobId ? `&job=${encodeURIComponent(target.jobId)}` : ""}`);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
      {/* 휴대폰에서는 문서가 먼저 보이게 접어 둔다 */}
      <Button size="sm" variant="secondary" className="lg:hidden" aria-expanded={setup} onClick={() => setSetup((v) => !v)}>넣을 내용과 순서 정하기<ChevronDown className={cn("transition", setup && "rotate-180")} /></Button>
      <Card className={cn("p-4", !setup && "max-lg:hidden")}>
        <div className="flex items-baseline justify-between gap-2"><div className="text-[14px] font-semibold">프로젝트 앞뒤에 넣을 내용</div><Link href="/career/profile#intro" className="shrink-0 text-[12.5px] font-medium text-primary hover:underline">내 프로필에서 고치기</Link></div>
        <ul className="mt-2 divide-y divide-border">
          {INTRO_PARTS.map((x) => { const filled = intro[x.key].length > 0; return (
            <li key={x.key} className="flex min-h-10 items-center gap-3 py-1.5">
              <span className={cn("min-w-0 flex-1 text-[13px]", !filled && "text-muted")}>{x.label}{!filled && <span className="text-[12px]"> · {x.empty}</span>}</span>
              {filled ? <Switch checked={!hidden.includes(x.key)} onCheckedChange={(on) => setPlan((now) => ({ hide: on ? hiddenParts(now).filter((k) => k !== x.key) : [...hiddenParts(now), x.key] }))} label={`${x.label} 넣기`} /> : <Link href={x.key === "extra" ? "/career/profile#facts" : "/career/profile#intro"} className="shrink-0 text-[12.5px] font-medium text-primary hover:underline">적기</Link>}
            </li>
          ); })}
        </ul>
        <p className="mt-1.5 text-[12px] text-muted">비어 있는 것은 문서에 나오지 않아요. 생년월일과 성별은 받지 않는 회사도 많으니, 필요 없으면 끄세요.</p>
        <div className="mt-4 border-t border-border pt-4 text-[14px] font-semibold">넣을 프로젝트와 순서</div>
        <Segmented size="sm" className="mt-2.5" value={plan.sort} onChange={(sort) => setPlan(() => ({ sort, ...(sort === "custom" && { order: sorted.map((p) => p.id) }) }))} options={SORTS} />
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={sorted.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <ul className="mt-3 space-y-1.5">
              {sorted.map((p) => <Row key={p.id} id={p.id} name={sheetText(p, plan.items[p.id]).name} status={statusOf(p, plan.items[p.id])} onOpen={() => onOpen(p)} on={!plan.excluded.includes(p.id)} onToggle={(on) => setPlan((x) => ({ excluded: on ? x.excluded.filter((id) => id !== p.id) : [...x.excluded, p.id] }))} />)}
            </ul>
          </SortableContext>
        </DndContext>
        <p className="mt-3 text-[12px] text-muted">왼쪽 점을 잡고 끌면 순서가 바뀌고, 스위치를 끄면 문서에서 빠져요. 이름을 누르면 고칠 수 있어요.</p>
      </Card>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={!shown.length || !!saving} loading={saving === "PDF"} onClick={() => void take("PDF", () => exportPdf(paper.current!, title))}>{saving !== "PDF" && <FileDown />}PDF</Button>
          <Button size="sm" variant="secondary" disabled={!shown.length || !!saving} loading={saving === "Word"} onClick={() => void take("Word", () => exportDocx(title, blocks, title))}>{saving !== "Word" && <FileText />}Word</Button>
          <Button size="sm" variant="secondary" disabled={!shown.length} onClick={() => void copy()}><ClipboardCopy />전체 복사</Button>
          <Button size="sm" variant="secondary" disabled={!shown.length} onClick={toDocument} className="sm:ml-auto"><PenLine />문서로 저장해서 다듬기</Button>
        </div>
        {unread.length > 0 && <Callout tone="warning">아직 확인하지 않았거나 채울 칸이 남은 프로젝트가 {unread.length}개 있어요. 회사에 내기 전에 꼭 읽어 보세요. <button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => onOpen(unread[0])}>확인하러 가기</button></Callout>}
        <div className="force-light overflow-hidden rounded-[12px] border border-border bg-white">
          {shown.length ? <div className="ss-prose px-5 py-6 break-words sm:px-10" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="px-5 py-12 text-center text-[13px] text-muted">넣을 프로젝트를 켜 주세요.</p>}
        </div>
      </div>
      <div className="pointer-events-none fixed top-0 -left-[10000px]" aria-hidden><div ref={paper} className="force-light ss-prose w-[794px] bg-white p-12" dangerouslySetInnerHTML={{ __html: html }} /></div>
    </div>
  );
}

function Row({ id, name, status, on, onOpen, onToggle }: { id: string; name: string; status: keyof typeof STATUS_TONE; on: boolean; onOpen: () => void; onToggle: (on: boolean) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("flex items-center gap-2 rounded-[10px] border border-border bg-surface px-2.5 py-2", isDragging && "z-10 shadow-pop")}>
      <button type="button" {...attributes} {...listeners} className="cursor-grab touch-none text-muted active:cursor-grabbing" aria-label={`${name} 순서 바꾸기`}><GripVertical className="size-4" /></button>
      <button type="button" onClick={onOpen} title={`${name} 고치기`} className={cn("group min-w-0 flex-1 text-left", !on && "opacity-50")}><span className="block truncate text-[13px] font-medium group-hover:text-primary">{name}</span><Badge size="sm" tone={STATUS_TONE[status]} className="mt-0.5">{status}</Badge></button>
      <Switch checked={on} onCheckedChange={onToggle} label={`${name} 넣기`} />
    </li>
  );
}
