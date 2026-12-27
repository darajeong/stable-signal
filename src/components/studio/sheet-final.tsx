"use client";
/** 최종 경력기술서: 넣을 프로젝트와 순서를 정하고 복사·PDF·Word로 가져간다 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ClipboardCopy, FileDown, FileText, GripVertical, PenLine } from "lucide-react";
import { toast } from "sonner";
import type { Project, Resume } from "@/types";
import { Badge, Callout, Card, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/overlay";
import { STATUS_TONE } from "@/components/studio/sheet-card";
import type { CareerSheet } from "@/components/studio/use-career-sheet";
import { factSections, finalBlocks, plainText, sheetText, sortProjects, statusOf, type SheetSort, type SheetTarget } from "@/features/career-sheet";
import { sheetLines } from "@/features/project-format";
import { blocksToHtml, buildBaseResumeHtml, type Block } from "@/features/resume";
import { exportDocx, exportPdf } from "@/lib/export";
import { useData, useUserData } from "@/stores/data";
import { cn, uid } from "@/lib/utils";

const SORTS: { value: SheetSort; label: string }[] = [{ value: "recent", label: "최근 순" }, { value: "fit", label: "직무 관련 순" }, { value: "custom", label: "직접 정하기" }];

export function SheetFinal({ projects, sheet, target }: { projects: Project[]; sheet: CareerSheet; target?: SheetTarget }) {
  const { d, user } = useUserData();
  const update = useData((s) => s.update), saveResume = useData((s) => s.saveResume);
  const router = useRouter();
  const { plan, setPlan } = sheet;
  const paper = React.useRef<HTMLDivElement>(null);
  const [saving, setSaving] = React.useState("");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const sorted = sortProjects(projects, plan), shown = sorted.filter((p) => !plan.excluded.includes(p.id));
  const blocks = finalBlocks({ name: user.name, target, totalYears: d.profile.totalYears, projects: shown, items: plan.items, facts: plan.facts === false ? undefined : d.profile });
  const facts = factSections(d.profile);
  const html = blocksToHtml(blocks.map((b, i): Block => ({ ...b, id: `f${i}`, section: "" })));
  const title = [user.name, target?.label, "경력기술서"].filter(Boolean).join("_").replace(/[\\/:*?"<>|·\s]+/g, "_");
  const unread = shown.filter((p) => statusOf(p, plan.items[p.id]) !== "작성 완료").length;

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
    const body = buildBaseResumeHtml(plan.facts === false ? { ...d.profile, education: [], learned: [], certificates: [], languages: [], awards: [] } : d.profile, user.name, [], shown.map((p) => sheetLines(sheetText(p, plan.items[p.id]))));
    const list = d.resumes.filter((r) => r.kind === "경력기술서");
    const same = target ? list.find((r) => (target.jobId ? r.jobId === target.jobId : r.custom && r.custom.companyName === custom?.companyName && r.custom.jobTitle === custom.jobTitle)) : list.find((r) => !r.jobId && !r.custom);
    let id = same?.id;
    if (same) { saveResume(same.id, same.html, "가져오기 전 내용", "직접 수정"); saveResume(same.id, body, "프로젝트별로 쓴 글 가져오기", "직접 수정"); }
    else {
      const now = new Date().toISOString();
      id = target ? uid("resume") : `resume-${d.userId}-master`;
      const doc: Resume = { id, userId: d.userId, title: target ? `${target.label.replace(" · ", " ")} 경력기술서` : "마스터 경력기술서", ...(target?.jobId ? { jobId: target.jobId, applicationId: d.applications.find((a) => a.jobId === target.jobId)?.id } : { custom }), kind: "경력기술서", html: body, updatedAt: now, versions: [{ id: uid("ver"), label: "프로젝트별로 쓴 글", createdAt: now, html: body, source: "원본" }] };
      update((u) => ({ resumes: [...u.resumes, doc] }));
    }
    // 다듬은 이름을 남겨, 문서에서 어느 프로젝트인지 알아볼 수 있게 한다
    update((u) => ({ projects: u.projects.map((p) => { const name = plan.items[p.id]?.name; return name && name !== p.name && shown.some((x) => x.id === p.id) ? { ...p, titles: [...new Set([...(p.titles ?? []), name])] } : p; }) }));
    toast.success("문서로 저장했어요.", { description: "이제 문장을 다듬고 공고에 맞춰 볼 수 있어요." });
    router.push(`/studio/resume?doc=${encodeURIComponent(id!)}${target?.jobId ? `&job=${encodeURIComponent(target.jobId)}` : ""}`);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
      <Card className="p-4">
        <div className="text-[14px] font-semibold">넣을 프로젝트와 순서</div>
        <Segmented size="sm" className="mt-2.5" value={plan.sort} onChange={(sort) => setPlan(() => ({ sort, ...(sort === "custom" && { order: sorted.map((p) => p.id) }) }))} options={SORTS} />
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={sorted.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <ul className="mt-3 space-y-1.5">
              {sorted.map((p) => <Row key={p.id} id={p.id} name={sheetText(p, plan.items[p.id]).name} status={statusOf(p, plan.items[p.id])} on={!plan.excluded.includes(p.id)} onToggle={(on) => setPlan((x) => ({ excluded: on ? x.excluded.filter((id) => id !== p.id) : [...x.excluded, p.id] }))} />)}
            </ul>
          </SortableContext>
        </DndContext>
        <p className="mt-3 text-[12px] text-muted">왼쪽 점을 잡고 끌면 순서가 바뀌고, 스위치를 끄면 문서에서 빠져요.</p>
        <div className="mt-4 flex items-center gap-3 border-t border-border pt-3.5">
          <div className="min-w-0 flex-1"><div className="text-[13px] font-medium">학력·자격증 넣기</div><p className="mt-0.5 text-[12px] text-muted">{facts.length ? `내 프로필의 ${facts.map((x) => x.title).join(", ")}` : <>아직 내 프로필이 비어 있어요. <Link href="/career/profile?import=1" className="font-medium text-primary hover:underline">자료에서 불러오기</Link></>}</p></div>
          {facts.length > 0 && <Switch checked={plan.facts !== false} onCheckedChange={(on) => setPlan(() => ({ facts: on }))} label="학력·자격증 넣기" />}
        </div>
      </Card>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={!shown.length || !!saving} loading={saving === "PDF"} onClick={() => void take("PDF", () => exportPdf(paper.current!, title))}>{saving !== "PDF" && <FileDown />}PDF</Button>
          <Button size="sm" variant="secondary" disabled={!shown.length || !!saving} loading={saving === "Word"} onClick={() => void take("Word", () => exportDocx(title, blocks, title))}>{saving !== "Word" && <FileText />}Word</Button>
          <Button size="sm" variant="secondary" disabled={!shown.length} onClick={() => void copy()}><ClipboardCopy />전체 복사</Button>
          <Button size="sm" variant="secondary" disabled={!shown.length} onClick={toDocument} className="sm:ml-auto"><PenLine />문서로 저장해서 다듬기</Button>
        </div>
        {unread > 0 && <Callout tone="warning">아직 확인하지 않았거나 채울 칸이 남은 프로젝트가 {unread}개 있어요. 회사에 내기 전에 꼭 읽어 보세요.</Callout>}
        <div className="force-light overflow-hidden rounded-[12px] border border-border bg-white">
          {shown.length ? <div className="ss-prose px-5 py-6 break-words sm:px-10" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="px-5 py-12 text-center text-[13px] text-muted">넣을 프로젝트를 켜 주세요.</p>}
        </div>
      </div>
      <div className="pointer-events-none fixed top-0 -left-[10000px]" aria-hidden><div ref={paper} className="force-light ss-prose w-[794px] bg-white p-12" dangerouslySetInnerHTML={{ __html: html }} /></div>
    </div>
  );
}

function Row({ id, name, status, on, onToggle }: { id: string; name: string; status: keyof typeof STATUS_TONE; on: boolean; onToggle: (on: boolean) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("flex items-center gap-2 rounded-[10px] border border-border bg-surface px-2.5 py-2", isDragging && "z-10 shadow-pop")}>
      <button type="button" {...attributes} {...listeners} className="cursor-grab touch-none text-muted active:cursor-grabbing" aria-label={`${name} 순서 바꾸기`}><GripVertical className="size-4" /></button>
      <div className={cn("min-w-0 flex-1", !on && "opacity-50")}><div className="truncate text-[13px] font-medium" title={name}>{name}</div><Badge size="sm" tone={STATUS_TONE[status]} className="mt-0.5">{status}</Badge></div>
      <Switch checked={on} onCheckedChange={onToggle} label={`${name} 넣기`} />
    </li>
  );
}
