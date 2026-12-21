"use client";
import { BackendResultCard } from "@/components/agents/backend-result-card";
import { ConsistencyBackendCard } from "@/components/agents/consistency-backend-card";
import { STUDIO_SAVED_EVENT } from "@/features/backend/consistency";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import type { Editor } from "@tiptap/react";
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowUp, Check, CheckCheck, ChevronDown, ClipboardCopy, Download, FileDown, FileText, GripVertical, History, MessageSquareText, NotebookPen, PenLine, RotateCcw, Save, Sparkles, SplitSquareHorizontal, Wand2, X, Quote, FileSearch } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { RichEditor } from "@/components/editor/rich-editor";
import { NotionExport } from "@/components/editor/notion-export";
import { APPLY_EVENT } from "@/components/layout/ai-panel";
import { Badge, Callout, Card, Empty, NativeSelect, Segmented, SimBadge, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger, Sheet } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { SignalDialog } from "@/components/agents/signal-detail";
import { DECISION_COPY } from "@/features/agent/engine";
import { applyChanges, blocksToHtml, blocksToMarkdown, findHype, generateChanges, htmlToBlocks, type Block, type Change } from "@/features/resume";
import { matchJob } from "@/features/analysis";
import { ragAsk, ragError } from "@/features/rag/client";
import { careerDocs } from "@/features/rag/docs";
import { latestVersion } from "@/features/agent/engine";
import { exportDocx, exportPdf } from "@/lib/export";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { co } from "@/lib/lookup";
import { cn, downloadText, fmtDateTime, uid } from "@/lib/utils";
import { JourneyBar, useJourney } from "@/components/journey/journey";
import { toast } from "sonner";

type Mode = "chat" | "edit" | "compare";

function JourneyTop() {
  const j = useJourney();
  return j ? <JourneyBar j={j} current="docs" /> : null;
}

export default function ResumeStudioPage() {
  return <React.Suspense><Studio /></React.Suspense>;
}

function Studio() {
  const sp = useSearchParams();
  const { d, user } = useUserData();
  const saveResume = useData((s) => s.saveResume);
  const checkConsistency = useData((s) => s.checkConsistency);
  const [consistencyOpen, setConsistencyOpen] = React.useState(false);
  const resumes = d.resumes.filter((r) => r.kind === "경력기술서");
  const [docId, setDocId] = React.useState(sp.get("doc") ?? resumes.find((r) => r.jobId)?.id ?? resumes[0]?.id);
  const doc = resumes.find((r) => r.id === docId) ?? resumes[0];
  const [jobId, setJobId] = React.useState(sp.get("job") ?? doc?.jobId ?? "lg-tvod");
  const [mode, setMode] = React.useState<Mode>((sp.get("mode") as Mode) ?? "compare");
  const [html, setHtml] = React.useState(doc?.html ?? "");
  const [savedAt, setSavedAt] = React.useState<string | null>(doc?.updatedAt ?? null);
  const [dirty, setDirty] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [notion, setNotion] = React.useState(false);
  const editorRef = React.useRef<Editor | null>(null);
  const printRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => { if (doc) { setHtml(doc.html); setSavedAt(doc.updatedAt); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [docId]);
  // 자동 저장 (1.2초 디바운스)
  React.useEffect(() => {
    if (!dirty || !doc) return;
    const t = setTimeout(() => { saveResume(doc.id, html); setSavedAt(new Date().toISOString()); setDirty(false); }, 1200);
    return () => clearTimeout(t);
  }, [html, dirty, doc, saveResume]);
  // AI 패널의 '현재 문서에 반영'
  React.useEffect(() => {
    const fn = (e: Event) => {
      const text = (e as CustomEvent<string>).detail;
      const blocks = htmlToBlocks(html);
      const sum = blocks.find((b) => b.section === "Professional Summary" && b.tag === "p");
      const next = sum ? blocks.map((b) => (b.id === sum.id ? { ...b, text } : b)) : [...blocks, { id: "new", tag: "p" as const, text, section: "" }];
      const h = blocksToHtml(next);
      setHtml(h); saveResume(doc.id, h, "AI 매니저 제안 반영", "AI 수정안 반영"); setSavedAt(new Date().toISOString());
    };
    window.addEventListener(APPLY_EVENT, fn);
    return () => window.removeEventListener(APPLY_EVENT, fn);
  }, [html, doc, saveResume]);

  if (!doc) return <Empty icon={<Sig mood="thinking" size={56} />} title="경력기술서가 없어요." />;
  const job = JOBS.find((j) => j.id === jobId)!;
  const v = latestVersion(d, jobId);
  const match = matchJob({ jobId, userId: d.userId, roleKey: job.roleKey, version: v, projects: d.projects, profile: d.profile });
  const onEdit = (h: string) => { setHtml(h); setDirty(true); };
  const commit = (h: string, label: string, source: "AI 수정안 반영" | "직접 수정" | "복원") => { setHtml(h); saveResume(doc.id, h, label, source); setSavedAt(new Date().toISOString()); setDirty(false); };

  const blocks = htmlToBlocks(html);
  const title = `${user.name}_${co(job.companyId).name}_${ROLES[job.roleKey].name}_경력기술서`;
  const exp = {
    pdf: async () => { if (printRef.current) { await exportPdf(printRef.current, title); toast.success("PDF를 다운로드했어요."); } },
    docx: async () => { await exportDocx(title, blocks, title); toast.success("Word(.docx)를 다운로드했어요."); },
    md: () => { downloadText(blocksToMarkdown(blocks), `${title}.md`, "text/markdown;charset=utf-8"); toast.success("Markdown을 다운로드했어요."); },
    copy: async () => { try { await navigator.clipboard.writeText(blocksToMarkdown(blocks)); toast.success("클립보드에 복사했어요."); } catch { toast.error("클립보드 접근이 차단됐어요."); } },
  };

  return (
    <div className="-mx-4 md:-mx-8">
      <div className="px-4 md:px-8"><JourneyTop /></div>
      {/* 상단 바 */}
      <div className="border-b border-border px-4 pb-4 md:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted"><span>지원서 작성 · 경력기술서</span><span>·</span><span className={cn(dirty ? "text-warning" : "text-success")}>{dirty ? "저장 중…" : `자동 저장됨 ${savedAt ? fmtDateTime(savedAt).slice(11) : ""}`}</span><span>· 버전 {doc.versions.length}개</span></div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <NativeSelect value={doc.id} onChange={(e) => setDocId(e.target.value)} className="h-9 w-auto min-w-[240px] font-semibold" aria-label="문서 선택">{resumes.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</NativeSelect>
              <span className="text-[13px] text-muted">지원 대상</span>
              <NativeSelect value={jobId} onChange={(e) => setJobId(e.target.value)} className="h-9 w-auto min-w-[260px]" aria-label="지원 공고">{JOBS.map((j) => <option key={j.id} value={j.id}>{co(j.companyId).name} · {j.title}</option>)}</NativeSelect>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented value={mode} onChange={setMode} options={[{ value: "chat", label: <><MessageSquareText />AI 대화형 작성</> }, { value: "edit", label: <><PenLine />문서 편집</> }, { value: "compare", label: <><SplitSquareHorizontal />원본·수정본 비교</> }]} />
            <Button variant="secondary" size="sm" onClick={() => setHistoryOpen(true)}><History />버전</Button>
            <Button variant="secondary" size="sm" onClick={() => {
              saveResume(doc.id, html, `수동 저장 ${fmtDateTime(new Date())}`, "직접 수정"); setDirty(false); setSavedAt(new Date().toISOString());
              // 사건 6 · 저장하면 다른 지원서와 같은 프로젝트 수치를 비교한다
              const r = checkConsistency(doc.id);
              window.dispatchEvent(new Event(STUDIO_SAVED_EVENT)); // 같은 사건을 실제 백엔드에도 보낸다 (ConsistencyBackendCard)
              if (r.decision === "ACTION") toast.warning("새 버전으로 저장했어요. 다른 지원서와 수치가 다른 곳이 있어요.", { description: r.run.reason, action: { label: "비교 보기", onClick: () => setConsistencyOpen(true) } });
              else if (r.decision === "HOLD") toast.warning(`새 버전으로 저장했어요. ${DECISION_COPY.HOLD}`, { description: r.run.reason });
              else toast.success("새 버전으로 저장했어요.", { description: r.reasonCode === "CONSISTENCY_OK" ? "다른 지원서와 같은 프로젝트의 수치가 모두 같아요." : r.run.reason });
            }}><Save />버전 저장</Button>
            <Dropdown>
              <DropdownTrigger asChild><Button size="sm"><Download />내보내기<ChevronDown /></Button></DropdownTrigger>
              <DropdownContent>
                <DropdownItem icon={<FileDown />} onSelect={exp.pdf}>PDF 다운로드</DropdownItem>
                <DropdownItem icon={<FileText />} onSelect={exp.docx}>Word (.docx) 다운로드</DropdownItem>
                <DropdownItem icon={<FileText />} onSelect={exp.md}>Markdown 다운로드</DropdownItem>
                <DropdownItem icon={<ClipboardCopy />} onSelect={exp.copy}>클립보드 복사</DropdownItem>
                <DropdownItem icon={<NotebookPen />} onSelect={() => setNotion(true)}>Notion 내보내기</DropdownItem>
              </DropdownContent>
            </Dropdown>
          </div>
        </div>
      </div>

      <div className="px-4 pt-5 md:px-8">
        {(() => {
          const ap = d.approvals.find((a) => a.signal?.type === "consistency" && (a.status === "대기" || a.status === "나중에"));
          if (!ap || ap.signal?.type !== "consistency") return null;
          return (
            <>
              <Callout tone="warning" className="mb-4" title={`일관성 경보 · 지원서마다 다르게 적힌 프로젝트 ${ap.signal.items.length}건`}>
                <span>{ap.signal.items.map((i) => i.projectName).join(", ")} — 원본 자료 기준으로 통일할 수 있어요. </span>
                <button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => setConsistencyOpen(true)}>비교하고 통일하기</button>
              </Callout>
              <SignalDialog a={ap} open={consistencyOpen} onOpenChange={(o) => {
                setConsistencyOpen(o);
                // 승인으로 문서가 바뀌었으면 편집 중인 화면도 최신 내용으로 맞춘다
                if (!o) { const st = useData.getState(); const fresh = st.byUser[st.currentUserId]?.resumes.find((r) => r.id === doc.id); if (fresh && fresh.html !== html) { setHtml(fresh.html); setSavedAt(fresh.updatedAt); setDirty(false); } }
              }} />
            </>
          );
        })()}
        <ConsistencyBackendCard className="mb-4" />
        {mode === "edit" && <EditMode html={html} onEdit={onEdit} editorRef={editorRef} onReorder={(h) => commit(h, "프로젝트 순서 변경", "직접 수정")} />}
        {mode === "compare" && <div className="px-4 pt-4 md:px-8"><BackendResultCard view="revision" className="p-5" /></div>}
        {mode === "compare" && <CompareMode key={doc.id + jobId + doc.versions.length} blocks={blocks} job={job} match={match} projects={d.projects} onCommit={(h, label) => commit(h, label, "AI 수정안 반영")} onRestoreOriginal={() => { const orig = doc.versions[doc.versions.length - 1]; commit(orig.html, "원본 복구", "복원"); toast("원본으로 복구했어요."); }} />}
        {mode === "chat" && <ChatMode blocks={blocks} onApply={(id, text) => { const h = blocksToHtml(blocks.map((b) => (b.id === id ? { ...b, text } : b))); commit(h, "AI 대화형 수정 반영", "AI 수정안 반영"); toast.success("문서에 반영했어요."); }} roleName={ROLES[job.roleKey].name} />}
      </div>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen} title="문서 버전 관리" desc="버전을 선택해 이전 상태로 복원할 수 있어요.">
        <ul className="divide-y divide-border">
          {doc.versions.map((ver, i) => (
            <li key={ver.id} className="flex items-start gap-3 px-5 py-3.5">
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", i === 0 ? "bg-primary" : "bg-border-strong")} />
              <div className="min-w-0 flex-1"><div className="text-[14px] font-medium">{ver.label}</div><div className="mt-0.5 text-[12px] text-muted">{fmtDateTime(ver.createdAt)} · <Badge size="sm" tone="outline">{ver.source}</Badge></div></div>
              <Button size="xs" variant="secondary" onClick={() => { commit(ver.html, `복원: ${ver.label}`, "복원"); setHistoryOpen(false); toast.success("이전 버전으로 복원했어요."); }}><RotateCcw />복원</Button>
            </li>
          ))}
        </ul>
      </Sheet>
      <NotionExport open={notion} onOpenChange={setNotion} title={title} preview={blocksToMarkdown(blocks)} />
      <div className="pointer-events-none fixed top-0 -left-[10000px]" aria-hidden><div ref={printRef} className="force-light ss-prose w-[794px] bg-white p-12" dangerouslySetInnerHTML={{ __html: html }} /></div>
    </div>
  );
}

/* ── Mode B: 문서 편집 ── */
function SortableProject({ id, label }: { id: string; label: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("flex items-center gap-2 rounded-[9px] border border-border bg-surface px-2.5 py-2 text-[13px]", isDragging && "z-10 shadow-pop")}>
      <button {...attributes} {...listeners} className="cursor-grab text-muted active:cursor-grabbing" aria-label={`${label} 이동`}><GripVertical className="size-4" /></button>
      <span className="truncate">{label}</span>
    </li>
  );
}

function EditMode({ html, onEdit, editorRef, onReorder }: { html: string; onEdit: (h: string) => void; editorRef: React.MutableRefObject<Editor | null>; onReorder: (h: string) => void }) {
  const blocks = htmlToBlocks(html);
  const groups: { head: Block; items: Block[] }[] = [];
  const before: Block[] = [], after: Block[] = [];
  let state: "before" | "in" | "after" = "before";
  for (const b of blocks) {
    if (b.tag === "h2") state = b.text === "Project Experience" ? "in" : state === "in" ? "after" : state;
    if (state === "before" || (state === "in" && b.tag === "h2")) before.push(b);
    else if (state === "in") { if (b.tag === "h3") groups.push({ head: b, items: [] }); else groups[groups.length - 1]?.items.push(b); }
    else after.push(b);
  }
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = groups.findIndex((g) => g.head.id === e.active.id), to = groups.findIndex((g) => g.head.id === e.over!.id);
    const ng = arrayMove(groups, from, to);
    onReorder(blocksToHtml([...before, ...ng.flatMap((g) => [g.head, ...g.items]), ...after]));
    toast.success("프로젝트 순서를 바꿨어요.");
  };
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="overflow-hidden"><RichEditor html={html} onChange={onEdit} editorRef={editorRef} /></Card>
      <aside className="space-y-4">
        <Card className="p-4">
          <div className="text-[14px] font-semibold">프로젝트 순서</div>
          <p className="mt-0.5 mb-3 text-[12px] text-muted">끌어서 놓으면 문서의 Project Experience 순서가 바뀌어요.</p>
          {groups.length ? (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={groups.map((g) => g.head.id)} strategy={verticalListSortingStrategy}>
                <ul className="space-y-1.5">{groups.map((g) => <SortableProject key={g.head.id} id={g.head.id} label={g.head.text.replace(/\s\(.+\)$/, "")} />)}</ul>
              </SortableContext>
            </DndContext>
          ) : <div className="text-[12px] text-muted">프로젝트 블록이 없어요.</div>}
        </Card>
        <Card className="p-4 text-[12px] text-fg-2"><div className="mb-1 text-[13px] font-semibold text-fg">작성 규칙</div><ol className="list-decimal space-y-1 pl-4"><li>프로젝트명</li><li>수행 기간</li><li>핵심 성과</li><li>담당 역할</li><li>활용 기술</li></ol><p className="mt-2 text-muted">⌘Z / ⌘⇧Z로 실행 취소·다시 실행, 툴바의 ↑↓로 블록 순서를 바꿀 수 있어요.</p></Card>
      </aside>
    </div>
  );
}

/* ── Mode C: 원본·수정본 비교 ── */
function CompareMode({ blocks, job, match, projects, onCommit, onRestoreOriginal }: { blocks: Block[]; job: (typeof JOBS)[number]; match: ReturnType<typeof matchJob>; projects: ReturnType<typeof useUserData>["d"]["projects"]; onCommit: (h: string, label: string) => void; onRestoreOriginal: () => void }) {
  const [changes, setChanges] = React.useState<Change[]>(() => generateChanges({ blocks, job, match, projects }));
  const [open, setOpen] = React.useState<string | null>(changes[0]?.id ?? null);
  const [editing, setEditing] = React.useState<{ id: string; text: string } | null>(null);
  const [side, setSide] = React.useState<"before" | "after">("after");
  const set = (id: string, patch: Partial<Change>) => setChanges((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const counts = { 대기: changes.filter((c) => c.status === "대기").length, 적용: changes.filter((c) => c.status === "적용" || c.status === "직접 수정").length, 거절: changes.filter((c) => c.status === "거절").length };
  const v = job.versions[job.versions.length - 1];

  type Row = { key: string; left?: Block; right?: { tag: Block["tag"]; text: string }; change?: Change; kind: "same" | "변경" | "삭제" | "추가" };
  const rows: Row[] = [];
  for (const b of blocks) {
    changes.filter((c) => c.type === "추가" && c.anchor?.id === b.id && c.anchor.where === "before").forEach((c) => c.addBlocks?.forEach((ab, i) => rows.push({ key: `${c.id}-${i}`, right: ab, change: i === 0 ? c : undefined, kind: "추가" })));
    const del = changes.find((c) => c.type === "삭제" && c.targets?.includes(b.id));
    const chg = changes.find((c) => c.type === "변경" && c.targets?.includes(b.id));
    if (del) rows.push({ key: b.id, left: b, change: del.targets?.[0] === b.id ? del : undefined, kind: "삭제" });
    else if (chg) rows.push({ key: b.id, left: b, right: { tag: b.tag, text: chg.after ?? b.text }, change: chg, kind: "변경" });
    else rows.push({ key: b.id, left: b, right: b, kind: "same" });
    changes.filter((c) => c.type === "추가" && c.anchor?.id === b.id && c.anchor.where === "after").forEach((c) => c.addBlocks?.forEach((ab, i) => rows.push({ key: `${c.id}-${i}`, right: ab, change: i === 0 ? c : undefined, kind: "추가" })));
  }
  const rowChange = (r: Row) => r.change ?? (r.kind === "삭제" ? changes.find((c) => c.type === "삭제" && c.targets?.includes(r.left!.id)) : r.kind === "추가" ? changes.find((c) => c.type === "추가" && c.addBlocks?.some((ab) => ab.text === r.right?.text)) : undefined);
  const text = (b: { tag: string; text: string }, cls?: string) => <div className={cn(b.tag === "h1" ? "text-[20px] font-bold" : b.tag === "h2" ? "pt-2 text-[16px] font-bold" : b.tag === "h3" ? "text-[14px] font-semibold" : b.tag === "li" ? "pl-4 text-[13.5px] before:mr-2 before:content-['•']" : "text-[13.5px]", "leading-relaxed", cls)}>{b.text}</div>;
  const applyAll = () => { setChanges((cs) => cs.map((c) => (c.status === "대기" ? { ...c, status: "적용" } : c))); toast("대기 중인 수정안을 모두 적용 상태로 바꿨어요.", { description: "‘문서에 반영’을 눌러 확정하세요." }); };
  const commit = () => {
    const out = applyChanges(blocks, changes);
    onCommit(blocksToHtml(out), `AI 수정안 반영 (${co(job.companyId).name} v${v.version}) · ${counts.적용}건 적용`);
    toast.success(`${counts.적용}건을 문서에 반영했어요.`, { description: "새 버전으로 저장했어요. 버전 기록에서 되돌릴 수 있어요." });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4 md:flex-row md:items-center">
        <Sig size={40} mood="working" />
        <div className="min-w-0 flex-1"><div className="text-[14px] font-semibold">{co(job.companyId).name} {v.title} (v{v.version}) 기준 수정안 {changes.length}건</div><div className="text-[12px] text-muted">등록된 프로젝트와 자료만 근거로 사용했어요. 하지 않은 업무·없는 수치는 추가하지 않아요. <SimBadge label="규칙 기반 생성" /></div></div>
        <div className="flex flex-wrap items-center gap-2 text-[12px]"><Badge tone="primary" size="sm">대기 {counts.대기}</Badge><Badge tone="success" size="sm">적용 {counts.적용}</Badge><Badge tone="neutral" size="sm">거절 {counts.거절}</Badge></div>
        <div className="flex flex-wrap gap-2"><Button variant="secondary" size="sm" onClick={onRestoreOriginal}><RotateCcw />원본 복구</Button><Button variant="secondary" size="sm" onClick={applyAll}><CheckCheck />전체 적용</Button><Button size="sm" onClick={commit} disabled={!counts.적용}><Save />문서에 반영</Button></div>
      </div>
      {changes.length === 0 && <Callout tone="success" title="추가로 제안할 수정이 없어요.">현재 문서가 공고 요건을 잘 반영하고 있어요.</Callout>}
      <div className="md:hidden"><Segmented value={side} onChange={setSide} options={[{ value: "before", label: "기존 경력기술서" }, { value: "after", label: "AI 수정안" }]} className="w-full [&>button]:flex-1 [&>button]:justify-center" /></div>
      <Card className="overflow-hidden">
        <div className="grid grid-cols-1 border-b border-border bg-surface-2/60 text-[12px] font-semibold text-muted md:grid-cols-2"><div className={cn("px-5 py-2.5", side === "after" && "max-md:hidden")}>기존 경력기술서</div><div className={cn("border-border px-5 py-2.5 md:border-l", side === "before" && "max-md:hidden")}>AI 수정안</div></div>
        <div className="divide-y divide-border/60">
          {rows.map((r) => {
            const c = rowChange(r);
            const st = c?.status;
            const rejected = st === "거절";
            return (
              <React.Fragment key={r.key}>
                <div className={cn("grid grid-cols-1 md:grid-cols-2", r.change && "cursor-pointer hover:bg-surface-2/40", open === r.change?.id && "bg-primary-surface/30")} onClick={() => r.change && setOpen(open === r.change.id ? null : r.change.id)}>
                  <div className={cn("px-5 py-2", side === "after" && "max-md:hidden", r.kind === "삭제" && !rejected && "bg-error-surface/70", r.kind === "변경" && !rejected && "bg-warning-surface/50")}>
                    {r.left ? text(r.left, cn((r.kind === "삭제" || r.kind === "변경") && !rejected && "text-fg-2 line-through decoration-error/40")) : <div className="h-full text-[12px] text-muted/60">—</div>}
                  </div>
                  <div className={cn("relative border-border px-5 py-2 md:border-l", side === "before" && "max-md:hidden", r.kind === "추가" && !rejected && "bg-success-surface/70", r.kind === "변경" && !rejected && "bg-success-surface/50", rejected && "opacity-50")}>
                    {r.right && !(r.kind === "추가" && rejected) ? text(rejected && r.kind === "변경" ? r.left! : r.right) : r.kind === "삭제" && !rejected ? <div className="text-[12px] text-error">삭제 제안</div> : r.left && rejected ? text(r.left) : null}
                    {r.change && <span className="absolute top-2 right-3 flex items-center gap-1"><Badge size="sm" tone={st === "적용" || st === "직접 수정" ? "success" : st === "거절" ? "neutral" : r.kind === "삭제" ? "error" : r.kind === "추가" ? "success" : "warning"}>{st === "대기" ? r.kind : st}</Badge></span>}
                  </div>
                </div>
                {r.change && open === r.change.id && (
                  <div className="border-t border-primary/20 bg-primary-surface/20 px-5 py-4 animate-fade-in">
                    <div className="grid gap-4 lg:grid-cols-3">
                      <div><div className="flex items-center gap-1 text-[12px] font-semibold text-primary"><Wand2 className="size-3.5" />수정 이유</div><p className="mt-1 text-[13px]">{r.change.reason}</p></div>
                      <div><div className="flex items-center gap-1 text-[12px] font-semibold text-muted"><Quote className="size-3.5" />관련 JD 원문</div><p className="mt-1 text-[13px]">{r.change.jdQuote ? <span className="rounded bg-primary-surface px-1">&ldquo;{r.change.jdQuote}&rdquo;</span> : <span className="text-muted">해당 없음</span>}</p></div>
                      <div><div className="flex items-center gap-1 text-[12px] font-semibold text-muted"><FileSearch className="size-3.5" />실제 개인 경력 근거</div><p className="mt-1 text-[13px]">{projects.find((p) => p.id === r.change!.evidence.projectId)?.name ?? ""} <span className="text-fg-2">— {r.change.evidence.text}</span></p></div>
                    </div>
                    {editing?.id === r.change.id ? (
                      <div className="mt-3"><Textarea rows={3} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} aria-label="직접 수정" /><div className="mt-2 flex gap-2"><Button size="xs" onClick={() => { const ch = r.change!; set(ch.id, { status: "직접 수정", after: editing.text, addBlocks: ch.addBlocks?.map((ab, i) => (i === 0 && ch.type === "추가" && ab.tag !== "h3" ? { ...ab, text: editing.text } : ab)) }); setEditing(null); }}>저장</Button><Button size="xs" variant="ghost" onClick={() => setEditing(null)}>취소</Button></div>{findHype(editing.text).length > 0 && <div className="mt-1 text-[12px] text-warning">과장으로 읽힐 수 있는 표현: {findHype(editing.text).join(", ")}</div>}</div>
                    ) : (
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <Button size="xs" onClick={() => set(r.change!.id, { status: "적용" })} disabled={st === "적용"}><Check />문장 적용</Button>
                        <Button size="xs" variant="danger-soft" onClick={() => set(r.change!.id, { status: "거절" })} disabled={st === "거절"}><X />거절</Button>
                        {r.change.type !== "삭제" && <Button size="xs" variant="secondary" onClick={() => setEditing({ id: r.change!.id, text: r.change!.after ?? "" })}><PenLine />직접 수정</Button>}
                        {r.change.alternatives.length > 0 && <Button size="xs" variant="secondary" onClick={() => { const ch = r.change!; const alts = [...ch.alternatives]; const next = alts.shift()!; set(ch.id, { after: next, alternatives: [...alts, ch.after ?? ""] }); toast("다른 표현으로 바꿨어요."); }}><Sparkles />다른 표현 생성</Button>}
                        {st !== "대기" && <Button size="xs" variant="ghost" onClick={() => set(r.change!.id, { status: "대기" })}>되돌리기</Button>}
                      </div>
                    )}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

/* ── Mode A: AI 대화형 작성 ── */
const COMMANDS = ["이 프로젝트를 더 전문적으로 표현해 줘.", "제휴마케팅 직무에 맞게 수정해 줘.", "컨설팅에서 사용하는 언어로 변경해 줘.", "성과 중심으로 정리해 줘.", "중복되는 내용을 제거해 줘.", "과장된 표현을 찾아줘.", "이 문장의 근거를 보여줘."];

function ChatMode({ blocks, onApply, roleName }: { blocks: Block[]; onApply: (id: string, text: string) => void; roleName: string }) {
  const { d } = useUserData();
  const editable = blocks.filter((b) => b.tag === "p" || b.tag === "li");
  const [target, setTarget] = React.useState(editable.find((b) => b.section === "Professional Summary")?.id ?? editable[0]?.id);
  const [msgs, setMsgs] = React.useState<{ id: string; role: "user" | "ai"; text: string; proposal?: { id: string; text: string } }[]>([{ id: "w", role: "ai", text: "수정하고 싶은 문장을 오른쪽에서 선택하고, 아래 명령어를 눌러 보세요. 등록된 경력 데이터 범위 안에서만 표현을 바꿔요." }]);
  const [input, setInput] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const list = React.useRef<HTMLDivElement>(null);
  // 새 말풍선의 첫 줄이 보이게 내린다 (화면 전체는 움직이지 않는다)
  React.useEffect(() => {
    const box = list.current, last = box?.lastElementChild;
    if (box && last && msgs.length > 1) box.scrollTop += last.getBoundingClientRect().top - box.getBoundingClientRect().top - 16;
  }, [msgs.length, busy]);
  const tb = editable.find((b) => b.id === target);
  const run = async (cmd: string) => {
    if (!tb || busy) return;
    const say = (role: "user" | "ai", text: string, proposal?: { id: string; text: string }) => setMsgs((m) => [...m, { id: uid("m"), role, text, proposal }]);
    say("user", cmd);
    setInput("");
    if (/과장/.test(cmd)) { const all = blocks.map((b) => ({ b, h: findHype(b.text) })).filter((x) => x.h.length); return say("ai", all.length ? all.map((x) => `• "${x.b.text.slice(0, 40)}…" → ${x.h.join(", ")}`).join("\n") : "문서 전체에서 과장으로 읽힐 표현(최고, 혁신적, 압도적 등)을 찾지 못했어요. 대신 '기여했습니다'처럼 범위가 모호한 표현은 수치로 구체화하면 좋아요."); }
    if (/중복/.test(cmd)) { const seen = new Map<string, number>(); blocks.forEach((b) => { const k = b.text.replace(/\s/g, "").slice(0, 18); seen.set(k, (seen.get(k) ?? 0) + 1); }); const dups = [...seen.entries()].filter(([, n]) => n > 1); return say("ai", dups.length ? `비슷한 문장 ${dups.length}건을 찾았어요. 원본·수정본 비교 모드에서 삭제 제안을 확인하세요.` : "중복되는 문장을 찾지 못했어요."); }
    // 근거 찾기와 문장 고치기는 서버가 내 경험에서 찾아 답한다. 경력에 없는 내용이 섞이면 적용 버튼을 보여 주지 않는다
    setBusy(true);
    const find = /근거/.test(cmd);
    const question = find
      ? `내 경험 가운데 아래 문장을 뒷받침하는 내용을 찾아 줘. 뒷받침하는 내용이 없으면 없다고 답해 줘.\n문장: "${tb.text.slice(0, 300)}"`
      : `지원서의 아래 문장 하나를 고쳐 줘. 요청: ${cmd.slice(0, 120)} (지원 직무: ${roleName})\n문장: "${tb.text.slice(0, 300)}"`;
    try {
      const a = await ragAsk({ question, documents: careerDocs(d.projects, d.profile), history: [], screen: "경력기술서" });
      const quotes = a.refs.map((r) => `• ${r.title} — ${r.text}`).join("\n");
      const doubt = a.unsupported?.length ? `\n\n※ 내 경력에서 확인하지 못한 내용이 있어 적용하지 않아요: ${a.unsupported.join(", ")}` : "";
      const text = a.ai && a.answer ? a.answer : quotes ? "지금은 AI가 답하지 못해 찾은 내용만 보여 드려요." : "내 경험에서 이 문장의 근거를 찾지 못했어요.";
      say("ai", `${text}${quotes ? `\n\n근거\n${quotes}` : ""}${doubt}`, !find && a.rewrite && !doubt ? { id: tb.id, text: a.rewrite.replace(/^["“]|["”]$/g, "").trim() } : undefined);
    } catch (error) {
      say("ai", ragError(error));
    }
    setBusy(false);
  };
  return (
    <div className="grid gap-5 xl:grid-cols-[420px_1fr]">
      <Card className="flex h-[680px] flex-col">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3"><Sig size={28} mood="working" /><div className="text-[14px] font-semibold">헤드헌터 모드</div><span className="text-[12px] text-muted">내 경험에서 찾아 AI가 답해요</span></div>
        <div ref={list} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 scroll-thin">
          {msgs.map((m) => (
            <div key={m.id} className={cn("max-w-[92%] rounded-[12px] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap", m.role === "user" ? "ml-auto bg-fg text-bg" : "border border-border bg-surface-2")}>
              {m.text}
              {m.proposal && <div className="mt-2 rounded-[8px] border border-success/30 bg-success-surface p-2.5 text-fg">{m.proposal.text}<div className="mt-2 flex gap-1.5"><Button size="xs" onClick={() => onApply(m.proposal!.id, m.proposal!.text)}><Check />문서에 적용</Button></div></div>}
            </div>
          ))}
          {busy && <div role="status" className="text-[13px] text-muted">내 경험에서 찾는 중이에요…</div>}
        </div>
        <div className="border-t border-border p-3">
          <div className="mb-2 flex flex-wrap gap-1.5">{COMMANDS.map((c) => <button key={c} onClick={() => run(c)} disabled={busy} className="disabled:opacity-50 rounded-full border border-border px-2.5 py-1 text-[12px] text-fg-2 hover:border-primary hover:text-primary">{c.replace(/\.$/, "")}</button>)}</div>
          <form onSubmit={(e) => { e.preventDefault(); if (input.trim()) run(input); }} className="flex gap-2"><input value={input} onChange={(e) => setInput(e.target.value)} placeholder="예: 이 문장을 더 간결하게" className="h-10 flex-1 rounded-[10px] border border-border bg-surface px-3 text-[13px] outline-none focus:border-primary" aria-label="명령 입력" /><Button size="icon" type="submit" aria-label="보내기" disabled={busy}><ArrowUp /></Button></form>
        </div>
      </Card>
      <Card className="h-[680px] overflow-y-auto p-8 scroll-thin">
        <div className="mb-4 text-[12px] text-muted">수정할 문장을 클릭해 선택하세요</div>
        {blocks.map((b) => {
          const sel = b.id === target; const can = b.tag === "p" || b.tag === "li";
          return <div key={b.id} onClick={() => can && setTarget(b.id)} className={cn("rounded-[6px] px-2 py-1 transition", can && "cursor-pointer hover:bg-surface-2", sel && "bg-primary-surface ring-1 ring-primary/40", b.tag === "h1" ? "text-[22px] font-bold" : b.tag === "h2" ? "mt-3 text-[17px] font-bold" : b.tag === "h3" ? "mt-1 text-[14px] font-semibold" : b.tag === "li" ? "pl-5 text-[14px] before:mr-2 before:content-['•']" : "text-[14px]")}>{b.text}</div>;
        })}
      </Card>
    </div>
  );
}
