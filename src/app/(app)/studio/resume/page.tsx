"use client";
/**
 * 지원서 작성 · 경력기술서
 * - 위: 어느 공고에 낼지(기업명·직무·JD 직접 넣기)와 '내 자료에서 불러오기'. 공고마다 문서가 하나씩 있고,
 *   처음 고르는 공고면 기본(마스터) 경력기술서를 복사해 만든다.
 * - 그 아래 '이 공고의 핵심': 공고가 중점으로 보는 역량과 지금 문서의 근거(있음·약함·없음).
 * - 가운데는 문서 하나. AI 수정 제안이 있는 문장만 색으로 표시하고, 누르면 이유·근거와 적용/거절이 펼쳐진다.
 *   제안에는 어느 핵심을 위한 것인지 표시한다. '직접 고치기'를 누르면 같은 자리에서 편집기로 바뀐다.
 * - 오른쪽은 AI 패널: [수정 제안] 목록 | [AI에게 부탁하기] 대화(형준 RAG: 내 경험에서 찾아 답함).
 * - 사건 6(지원서끼리 숫자가 다름)은 발견됐을 때만 알림 한 줄 + [확인하기]. 이 검사는 화면 안 시뮬레이션이다.
 *   실제 서버 검증은 시그 데모의 '지원서 수치 비교' 시연에서 따로 실행한다(편집 중인 문서는 보내지 않음).
 * - 어떤 문서를 보는지는 주소(?doc=)에 남긴다. 새로고침해도 같은 문서가 열리고, AI 매니저의 답이 다른 문서에 들어가지 않는다.
 */
import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { Editor } from "@tiptap/react";
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlertTriangle, ArrowRight, ArrowUp, Check, CheckCheck, ChevronDown, ClipboardCopy, Download, FileDown, FileSearch, FileText, GripVertical, History, MessageSquareText, SplitSquareHorizontal, NotebookPen, PenLine, Quote, RotateCcw, Save, Search, Sparkles, Wand2, X } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { RichEditor } from "@/components/editor/rich-editor";
import { NotionExport } from "@/components/editor/notion-export";
import { APPLY_EVENT } from "@/components/layout/ai-panel";
import { Badge, Card, Empty, PageHeader, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger, Sheet } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { SignalDialog } from "@/components/agents/signal-detail";
import { DECISION_COPY } from "@/features/agent/engine";
import { applyChanges, blocksToHtml, buildBaseResumeHtml, blocksToMarkdown, findHype, generateChanges, htmlToBlocks, type Block, type Change } from "@/features/resume";
import { matchJob } from "@/features/analysis";
import { companyNameOf, customPosting, focusIndexOf, focusPoints, inDocument, insertProjects } from "@/features/resume-focus";
import { SheetTabs } from "@/components/studio/sheet-tabs";
import { PERSONAL } from "@/features/career-intro";
import { ResumeTarget, type Target } from "@/components/studio/resume-target";
import { ResumeImport } from "@/components/studio/resume-import";
import { FOCUS_NO, ResumeFocusPanel } from "@/components/studio/resume-focus-panel";
import { postingOf, type ResumeAi } from "@/features/site-ai/client";
import { useSiteAi } from "@/features/site-ai/use-site-ai";
import { aiChanges, aiPoints } from "@/features/site-ai/resume";
import { AiStatus } from "@/components/ai/ai-status";
import { ragAsk, ragError } from "@/features/rag/client";
import { careerDocs } from "@/features/rag/docs";
import { latestVersion } from "@/features/agent/engine";
import { exportDocx, exportPdf } from "@/lib/export";
import { currentVersion, JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { cn, downloadText, fmtDateTime, uid } from "@/lib/utils";
import { JourneyBar, useJourney } from "@/components/journey/journey";
import { MyPostingBar, useMyPosting } from "@/components/journey/my-posting";
import type { JobPosting, Resume } from "@/types";
import { toast } from "sonner";

type Job = JobPosting;
type Projects = ReturnType<typeof useUserData>["d"]["projects"];

function JourneyTop() {
  const j = useJourney();
  const my = useMyPosting();
  if (!j && my) return <MyPostingBar my={my} current="resume" />;
  return j ? <JourneyBar j={j} current="docs" /> : null;
}

export default function ResumeStudioPage() {
  return <React.Suspense><StudioRoute /></React.Suspense>;
}

/** 데모 사용자를 바꾸면 앞 사람의 편집 상태가 남지 않게 처음부터 다시 연다 */
function StudioRoute() {
  const { d } = useUserData();
  return <Studio key={d.userId} />;
}

const jobLabel = (j: Job) => `${companyNameOf(j)} · ${j.title}`;

function Studio() {
  const sp = useSearchParams();
  const path = usePathname();
  const { d, user } = useUserData();
  const saveResume = useData((s) => s.saveResume);
  const update = useData((s) => s.update);
  const checkConsistency = useData((s) => s.checkConsistency);
  const [consistencyOpen, setConsistencyOpen] = React.useState(false);
  const resumes = d.resumes.filter((r) => r.kind === "경력기술서");
  const master = resumes.find((r) => !r.jobId && !r.custom) ?? resumes[0];
  const askedJob = sp.get("job");
  const knownJob = JOBS.some((j) => j.id === askedJob);
  // 공고를 콕 집어 들어왔는데 그 공고용 문서가 없으면, 다른 공고의 문서 대신 기본 문서와 '이 공고용으로 만들기'를 보여 준다
  const my = useMyPosting(); // 직접 넣은 공고로 이어 왔을 때(?record=)
  const doc = resumes.find((r) => r.id === sp.get("doc"))
    ?? (my ? my.resume ?? master : undefined)
    ?? (knownJob ? resumes.find((r) => r.jobId === askedJob) ?? master : resumes.find((r) => r.jobId) ?? resumes[0]);
  const setDocId = (id: string, docJob?: string) => {
    const query = new URLSearchParams({ doc: id });
    if (docJob) query.set("job", docJob);
    else if (my && (id === my.resume?.id || !resumes.some((r) => r.id === id))) query.set("record", my.record.id); // 방금 만든 문서도 이 공고의 것이다
    window.history.replaceState(null, "", `${path}?${query}`);
  };
  const [html, setHtml] = React.useState(doc?.html ?? "");
  const [savedAt, setSavedAt] = React.useState<string | null>(doc?.updatedAt ?? null);
  const [dirty, setDirty] = React.useState(false);
  const [compareOpen, setCompareOpen] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [imp, setImp] = React.useState<{ tab: "file" | "project"; preselect: string[] } | null>(null);
  const [notion, setNotion] = React.useState(false);
  const editorRef = React.useRef<Editor | null>(null);
  const printRef = React.useRef<HTMLDivElement>(null);

  // 다른 문서로 바뀌면 그 문서 내용을 보여 준다
  const [shownId, setShownId] = React.useState(doc?.id);
  if (doc && shownId !== doc.id) { setShownId(doc.id); setHtml(doc.html); setSavedAt(doc.updatedAt); setDirty(false); }
  // 자동 저장 (1.2초 디바운스)
  React.useEffect(() => {
    if (!dirty || !doc) return;
    const t = setTimeout(() => { saveResume(doc.id, html); setSavedAt(new Date().toISOString()); setDirty(false); }, 1200);
    return () => clearTimeout(t);
  }, [html, dirty, doc, saveResume]);
  // AI 매니저 패널의 '현재 문서에 반영'
  React.useEffect(() => {
    const fn = (e: Event) => {
      if (!doc) return;
      const text = (e as CustomEvent<string>).detail;
      const blocks = htmlToBlocks(html);
      const sum = blocks.find((b) => b.section === "Professional Summary" && b.tag === "p");
      const next = sum ? blocks.map((b) => (b.id === sum.id ? { ...b, text } : b)) : [...blocks, { id: "new", tag: "p" as const, text, section: "" }];
      const h = blocksToHtml(next);
      setHtml(h); saveResume(doc.id, h, "AI 매니저 제안 반영", "AI 수정안 반영"); setSavedAt(new Date().toISOString()); setDirty(false);
    };
    window.addEventListener(APPLY_EVENT, fn);
    return () => window.removeEventListener(APPLY_EVENT, fn);
  }, [html, doc, saveResume]);

  // 프로젝트별로 쓰기로 옮길 때 지금 보는 공고를 이어 준다
  const sheetQuery = my ? `record=${encodeURIComponent(my.record.id)}` : doc?.jobId ?? askedJob ? `job=${encodeURIComponent((doc?.jobId ?? askedJob)!)}` : undefined;
  if (!doc) {
    // 로그인하고 처음 온 사람: 내 프로필과 내 경험에 적은 내용만으로 첫 문서를 만든다
    const start = () => {
      const now = new Date().toISOString();
      const first = buildBaseResumeHtml(d.profile, user.name, d.projects);
      update((dd) => ({ resumes: [{ id: `resume-${dd.userId}-master`, userId: dd.userId, title: "마스터 경력기술서", kind: "경력기술서", html: first, updatedAt: now, versions: [{ id: uid("ver"), label: "처음 만든 문서", createdAt: now, html: first, source: "원본" }] }, ...dd.resumes] }));
    };
    return (
      <>
        <SheetTabs current="edit" query={sheetQuery} />
        <Empty icon={<Sig mood="thinking" size={56} />} title="아직 경력기술서가 없어요."
          desc="프로젝트마다 핵심성과와 담당 역할을 먼저 쓰면 문서로 만들어 드려요. 내 경험에 적은 그대로 바로 만들 수도 있어요."
          action={<div className="flex flex-wrap justify-center gap-2"><Link href="/studio/resume/write"><Button><Sparkles />프로젝트별로 쓰기</Button></Link><Button variant="secondary" onClick={start}><FileText />적은 그대로 만들기</Button></div>} />
      </>
    );
  }
  const job = doc.custom ? customPosting(doc.custom) : doc.jobId ? JOBS.find((j) => j.id === doc.jobId) : undefined;
  const askedJobInfo = !job && askedJob ? JOBS.find((j) => j.id === askedJob) : undefined;
  const original = doc.versions.find((v) => v.source === "원본");
  const commit = (h: string, label: string, source: "AI 수정안 반영" | "직접 수정" | "복원") => {
    // 되돌리기 전에, 아직 자동 저장되지 않은 글을 먼저 저장해 버전에 남긴다
    if (dirty && source === "복원") saveResume(doc.id, html);
    setHtml(h); saveResume(doc.id, h, label, source); setSavedAt(new Date().toISOString()); setDirty(false);
  };

  /** 다른 문서로 옮기기 전에, 아직 자동 저장되지 않은 글을 저장한다 */
  const flush = () => { if (dirty) { saveResume(doc.id, html); setDirty(false); } };
  const openDoc = (id: string) => { flush(); setDocId(id, resumes.find((r) => r.id === id)?.jobId); };
  /** 기본 경력기술서를 복사해 그 공고용 문서를 만든다 */
  const createFor = (companyName: string, jobTitle: string, target: Pick<Resume, "jobId" | "custom">) => {
    if (!master) return;
    flush();
    const now = new Date().toISOString();
    const base = master.id === doc.id ? html : master.html;
    const fresh: Resume = { id: uid("resume"), userId: d.userId, applicationId: d.applications.find((a) => target.jobId && a.jobId === target.jobId)?.id, title: `${companyName} ${jobTitle} 경력기술서`, ...target, kind: "경력기술서", html: base, updatedAt: now, versions: [{ id: uid("ver"), label: "기본 경력기술서에서 복사", createdAt: now, html: base, source: "원본" }] };
    update((u) => ({ resumes: [fresh, ...u.resumes] }));
    setDocId(fresh.id, fresh.jobId);
    toast.success(`${companyName} 공고용 경력기술서를 만들었어요.`, { description: "기본 경력기술서를 복사했어요. '이 공고의 핵심'과 오른쪽 수정 제안을 확인하세요." });
  };
  const pickJob = (id: string) => {
    const existing = resumes.find((r) => r.jobId === id);
    if (existing) { openDoc(existing.id); return; }
    const j = JOBS.find((x) => x.id === id);
    if (j) createFor(companyNameOf(j), j.title, { jobId: id });
  };
  /** 기업명·직무(또는 직접 넣은 JD)로 문서를 연다. JD를 넣었으면 목록에 있는 공고라도 넣은 JD를 기준으로 한다 */
  const openTarget = ({ companyName, jobTitle, jdText }: Target) => {
    const same = resumes.find((r) => r.custom?.companyName === companyName && r.custom.jobTitle === jobTitle);
    const listed = JOBS.find((j) => j.title === jobTitle && companyNameOf(j) === companyName);
    const rec = (d.jobHistory ?? []).find((r) => r.companyName === companyName && r.title === jobTitle);
    if (!jdText && listed) { pickJob(listed.id); return; }
    if (same) {
      if (jdText && jdText !== same.custom?.jdText) {
        update((u) => ({ resumes: u.resumes.map((r) => (r.id === same.id ? { ...r, custom: { companyName, jobTitle, jdText } } : r)) }));
        toast.success("공고를 바꿨어요.", { description: "바뀐 공고 기준으로 핵심과 수정 제안을 다시 만들었어요." });
      }
      openDoc(same.id);
      return;
    }
    createFor(companyName, jobTitle, { custom: { companyName, jobTitle, jdText: jdText ?? rec?.text } });
  };
  const importFile = (h: string, name: string, alsoMaster: boolean) => {
    // 바꾸기 직전 내용을 버전에 남긴 뒤 바꾼다
    saveResume(doc.id, html, "불러오기 전 내용", "직접 수정");
    commit(h, `내 자료에서 불러옴 · ${name}`, "직접 수정");
    if (alsoMaster && master && master.id !== doc.id) {
      saveResume(master.id, master.html, "불러오기 전 내용", "직접 수정");
      saveResume(master.id, h, `내 자료에서 불러옴 · ${name}`, "직접 수정");
    }
    setImp(null);
    toast.success("파일 내용을 불러왔어요.", { description: "이전 내용은 '버전'에서 되돌릴 수 있어요." });
  };
  const importProjects = (ids: string[]) => {
    const chosen = ids.map((id) => d.projects.find((p) => p.id === id)).filter((p): p is Projects[number] => !!p);
    commit(blocksToHtml(insertProjects(blocks, chosen)), `내 자료에서 프로젝트 ${chosen.length}개 추가`, "직접 수정");
    setImp(null);
    toast.success(`프로젝트 ${chosen.length}개를 문서에 넣었어요.`, { description: "Project Experience 맨 아래에 있어요. '직접 고치기'에서 순서를 바꿀 수 있어요." });
  };

  const blocks = htmlToBlocks(html);
  const title = `${user.name}_${job ? `${companyNameOf(job)}_${ROLES[job.roleKey].name}_` : ""}경력기술서`;
  const exportFile = async (label: string, action: () => void | Promise<void>) => {
    if (exporting) return;
    setExporting(true);
    try { await action(); toast.success(`${label} 다운로드를 시작했어요.`); }
    catch { toast.error(`${label} 파일을 만들지 못했어요. 잠시 후 다시 시도해 주세요.`); }
    finally { setExporting(false); }
  };
  const exp = {
    pdf: () => exportFile("PDF", async () => { if (!printRef.current) throw new Error("missing preview"); await exportPdf(printRef.current, title); }),
    docx: () => exportFile("Word", () => exportDocx(title, blocks, title)),
    md: () => exportFile("Markdown", () => downloadText(blocksToMarkdown(blocks), `${title}.md`, "text/markdown;charset=utf-8")),
    copy: async () => { try { await navigator.clipboard.writeText(blocksToMarkdown(blocks)); toast.success("클립보드에 복사했어요."); } catch { toast.error("클립보드 접근이 차단됐어요."); } },
  };
  const saveVersion = () => {
    saveResume(doc.id, html, `수동 저장 ${fmtDateTime(new Date())}`, "직접 수정"); setDirty(false); setSavedAt(new Date().toISOString());
    // 사건 6 · 저장하면 다른 지원서와 같은 프로젝트 수치를 비교한다 (화면 안 시뮬레이션)
    const r = checkConsistency(doc.id);
    if (r.decision === "ACTION") toast.warning("새 버전으로 저장했어요. 다른 지원서와 숫자가 다른 곳이 있어요.", { description: r.run.reason, action: { label: "확인하기", onClick: () => setConsistencyOpen(true) } });
    else if (r.decision === "HOLD") toast.warning(`새 버전으로 저장했어요. ${DECISION_COPY.HOLD}`, { description: r.run.reason });
    else toast.success("새 버전으로 저장했어요.", { description: r.reasonCode === "CONSISTENCY_OK" ? "다른 지원서와 같은 프로젝트의 숫자가 모두 같아요." : r.run.reason });
  };
  const localConflict = d.approvals.find((a) => a.signal?.type === "consistency" && a.signal.savedResumeId === doc.id && (a.status === "대기" || a.status === "나중에"));

  return (
    <div className="-mx-4 md:-mx-8">
      <div className="px-4 md:px-8"><SheetTabs current="edit" query={sheetQuery} /><JourneyTop /></div>
      {/* 상단: 이 문서가 어느 공고용인지 + 저장·내보내기 */}
      <div className="px-4 md:px-8">
        <PageHeader
          title="경력기술서 작성"
          desc="공고를 고르면 내 경력기술서에서 어디를 고치면 좋을지 알려 드려요. 쓴 내용은 바로 저장돼요."
          actions={<>
            <span className={cn("mr-1 text-[12px]", dirty ? "text-warning" : "text-success")}>{dirty ? "저장 중…" : `자동 저장됨 ${savedAt ? fmtDateTime(savedAt).slice(11) : ""}`}</span>
            <Dropdown>
              <DropdownTrigger asChild><Button variant="secondary" size="sm"><FileText />{job ? "" : "기본 문서 · "}만든 문서 {resumes.length}개<ChevronDown /></Button></DropdownTrigger>
              <DropdownContent>
                {resumes.map((r) => <DropdownItem key={r.id} icon={r.id === doc.id ? <Check /> : <FileText />} onSelect={() => openDoc(r.id)}>{r.id === master?.id ? "기본 경력기술서" : r.title}</DropdownItem>)}
              </DropdownContent>
            </Dropdown>
            <Button variant="secondary" size="sm" onClick={() => setHistoryOpen(true)}><History />버전 {doc.versions.length}개</Button>
            <Button variant="secondary" size="sm" onClick={saveVersion}><Save />버전 저장</Button>
            <Dropdown>
              <DropdownTrigger asChild><Button size="sm" loading={exporting}><Download />내보내기<ChevronDown /></Button></DropdownTrigger>
              <DropdownContent>
                <DropdownItem icon={<FileDown />} onSelect={exp.pdf}>PDF 다운로드</DropdownItem>
                <DropdownItem icon={<FileText />} onSelect={exp.docx}>Word (.docx) 다운로드</DropdownItem>
                <DropdownItem icon={<FileText />} onSelect={exp.md}>Markdown 다운로드</DropdownItem>
                <DropdownItem icon={<ClipboardCopy />} onSelect={exp.copy}>클립보드 복사</DropdownItem>
                <DropdownItem icon={<NotebookPen />} onSelect={() => setNotion(true)}>Notion 내보내기 (모의)</DropdownItem>
              </DropdownContent>
            </Dropdown>
          </>}
        />
      </div>

      <div className="space-y-3 px-4 md:px-8">
        <ResumeTarget key={doc.id} current={{ companyName: job ? companyNameOf(job) : "", jobTitle: job?.title ?? "", jdText: doc.custom?.jdText }} resumes={resumes} onOpen={openTarget} onImport={() => setImp({ tab: "file", preselect: [] })} />
        {/* 사건 6: 숫자가 다른 곳이 있을 때만 알림 한 줄 */}
        {localConflict && localConflict.signal?.type === "consistency" && (
          <>
            <NoticeBar onOpen={() => setConsistencyOpen(true)}>
              다른 지원서와 숫자가 다른 곳이 <b className="font-semibold">{localConflict.signal.items.length}곳</b> 있어요 — {localConflict.signal.items.map((i) => i.projectName).join(", ")}
            </NoticeBar>
            <SignalDialog a={localConflict} open={consistencyOpen} onOpenChange={(o) => {
              setConsistencyOpen(o);
              // 승인으로 문서가 바뀌었으면 화면도 최신 내용으로 맞춘다
              if (!o) { const st = useData.getState(); const fresh = st.byUser[st.currentUserId]?.resumes.find((r) => r.id === doc.id); if (fresh && fresh.html !== html) { setHtml(fresh.html); setSavedAt(fresh.updatedAt); setDirty(false); } }
            }} />
          </>
        )}
        {my && !job && (
          <div className="flex flex-wrap items-center gap-3 rounded-[12px] border border-primary/30 bg-primary-surface/50 px-4 py-3 text-[13px]">
            <span className="min-w-0 flex-1"><b className="font-semibold">{my.record.companyName} · {my.record.title}</b>용 경력기술서가 아직 없어요. 기본 경력기술서를 복사해 만들 수 있어요.</span>
            <Button size="sm" onClick={() => openTarget({ companyName: my.record.companyName, jobTitle: my.record.title, jdText: my.record.text })}>이 공고용으로 만들기</Button>
          </div>
        )}
        {askedJobInfo && (
          <div className="flex flex-wrap items-center gap-3 rounded-[12px] border border-primary/30 bg-primary-surface/50 px-4 py-3 text-[13px]">
            <span className="min-w-0 flex-1"><b className="font-semibold">{jobLabel(askedJobInfo)}</b>용 경력기술서가 아직 없어요. 기본 경력기술서를 복사해 만들 수 있어요.</span>
            <Button size="sm" onClick={() => pickJob(askedJobInfo.id)}>이 공고용으로 만들기</Button>
          </div>
        )}
      </div>

      <div className="px-4 pt-4 md:px-8">
        <Workspace
          key={doc.id}
          doc={doc} job={job} html={html} blocks={blocks}
          onEdit={(h) => { setHtml(h); setDirty(true); }}
          onCommit={commit}
          onPickJob={() => document.getElementById("rs-company")?.focus()}
          onFill={(ids) => setImp({ tab: "project", preselect: ids })}
          editorRef={editorRef}
          onRestoreOriginal={original ? () => { commit(original.html, "원본 복구", "복원"); toast("처음 상태로 되돌렸어요."); } : undefined}
        />
      </div>

      <ResumeImport open={!!imp} tab={imp?.tab ?? "file"} preselect={imp?.preselect ?? []} documents={d.documents} projects={d.projects} blocks={blocks}
        sampleHtml={master?.versions.find((v) => v.source === "원본")?.html}
        recommended={job ? matchJob({ jobId: job.id, userId: d.userId, roleKey: job.roleKey, version: (doc.custom ? undefined : latestVersion(d, job.id)) ?? currentVersion(job), projects: d.projects, profile: d.profile }).topProjects.map((t) => ({ id: t.project.id, reason: t.reason })) : []}
        isMaster={doc.id === master?.id} docLabel={job ? jobLabel(job) : "기본 경력기술서"} onClose={() => setImp(null)} onFile={importFile} onProjects={importProjects} />
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen} title="문서 버전 관리" desc="버전을 선택해 이전 상태로 복원할 수 있어요.">
        {original && <div className="border-b border-border px-5 py-3"><Button size="sm" variant="secondary" onClick={() => { flush(); setHistoryOpen(false); setCompareOpen(true); }}><SplitSquareHorizontal />원본과 지금 문서 비교</Button></div>}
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
      <Sheet open={compareOpen} onOpenChange={setCompareOpen} title="원본과 지금 문서 비교" desc={doc.title} width={960}>
        <div className="grid gap-4 p-5 md:grid-cols-2">
          {[["원본", original?.html ?? ""], ["지금 문서", html]].map(([label, body]) => (
            <section key={label} className="min-w-0 rounded-[12px] border border-border p-4">
              <h3 className="mb-3 text-[14px] font-semibold">{label}</h3>
              <pre className="font-sans text-[13px] leading-relaxed break-words whitespace-pre-wrap">{blocksToMarkdown(htmlToBlocks(body))}</pre>
            </section>
          ))}
        </div>
      </Sheet>
      <NotionExport open={notion} onOpenChange={setNotion} title={title} preview={blocksToMarkdown(blocks)} />
      <div className="pointer-events-none fixed top-0 -left-[10000px]" aria-hidden><div ref={printRef} className="force-light ss-prose w-[794px] bg-white p-12" dangerouslySetInnerHTML={{ __html: blocksToHtml(blocks) }} /></div>
    </div>
  );
}

/** 알림 한 줄: 무언가 확인할 게 있을 때만 */
function NoticeBar({ children, onOpen, label = "확인하기" }: { children: React.ReactNode; onOpen: () => void; label?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-warning/40 bg-warning-surface/60 px-4 py-2.5 text-[13px]">
      <AlertTriangle className="size-4 shrink-0 text-warning" />
      <span className="min-w-0 flex-1">{children}</span>
      <button type="button" onClick={onOpen} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">{label}<ArrowRight className="size-3.5" /></button>
    </div>
  );
}

/* ── 가운데 문서 + 오른쪽 AI 패널 ── */
function Workspace({ doc, job, html, blocks, onEdit, onCommit, onPickJob, onFill, editorRef, onRestoreOriginal }: {
  doc: Resume; job?: Job; html: string; blocks: Block[];
  onEdit: (h: string) => void; onCommit: (h: string, label: string, source: "AI 수정안 반영" | "직접 수정" | "복원") => void;
  onPickJob: () => void; onFill: (ids: string[]) => void; editorRef: React.MutableRefObject<Editor | null>; onRestoreOriginal?: () => void;
}) {
  const { d } = useUserData();
  const [editing, setEditing] = React.useState(false);
  const [revision, setRevision] = React.useState(0); // 직접 고치기를 끝낼 때마다 +1: 바뀐 문장 기준으로 제안을 다시 만든다
  const [tab, setTab] = React.useState<"sug" | "chat">("sug");
  const [open, setOpen] = React.useState<string | null>(null);
  const [target, setTarget] = React.useState<string | undefined>(blocks.find((b) => b.section === "Professional Summary" && b.tag === "p")?.id);

  // 수정 제안: 문서 버전이 바뀌면(반영·복원·저장) 다시 만든다
  const version = job && ((doc.custom ? undefined : latestVersion(d, job.id)) ?? currentVersion(job));
  const match = job && version && matchJob({ jobId: job.id, userId: d.userId, roleKey: job.roleKey, version, projects: d.projects, profile: d.profile });
  const make = () => (job && match ? generateChanges({ blocks, job, match, projects: d.projects, version }) : []);
  const sugKey = `${job?.id}|${doc.versions[0]?.id}|${doc.custom?.jdText ?? version?.id}|${revision}`;
  // AI에게 보낼 글은 제안을 새로 만들 때만 바꾼다 (직접 고치는 동안 글자마다 부르지 않게)
  const request = () => (job && version && blocks.length ? {
    posting: postingOf({ companyName: companyNameOf(job), title: version.title || job.title, version, companyId: job.companyId, text: doc.custom?.jdText }),
    documents: careerDocs(d.projects, d.profile), blocks: blocks.filter((b) => b.section !== PERSONAL).slice(0, 300).map((b) => ({ id: b.id, tag: b.tag, section: b.section.slice(0, 200), text: b.text.slice(0, 3000) })),
  } : null);
  const [asked, setAsked] = React.useState(() => ({ key: sugKey, body: request(), blocks }));
  if (asked.key !== sugKey) setAsked({ key: sugKey, body: request(), blocks });
  const ai = useSiteAi<ResumeAi>("resume", asked.body);
  // AI가 읽는 동안은 비워 두고, AI를 못 쓰면 규칙으로 만든 기본 제안을 보여 준다
  const listKey = `${sugKey}|${ai.state.status}`;
  const makeList = () => (ai.data ? aiChanges(ai.data, asked.blocks, d.projects) : ai.loading ? [] : make());
  const [sug, setSug] = React.useState<{ key: string; list: Change[] }>(() => ({ key: listKey, list: makeList() }));
  if (sug.key !== listKey) setSug({ key: listKey, list: makeList() });
  const changes = sug.list;
  const set = (id: string, patch: Partial<Change>) => setSug((s) => ({ ...s, list: s.list.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const counts = { 대기: changes.filter((c) => c.status === "대기").length, 적용: changes.filter((c) => c.status === "적용" || c.status === "직접 수정").length, 거절: changes.filter((c) => c.status === "거절").length };

  // 이 공고의 핵심과, 제안마다 어느 핵심을 위한 것인지
  const rulePoints = version && !ai.data && !ai.loading ? focusPoints({ version, blocks, projects: d.projects }) : [];
  const points = ai.data ? aiPoints(ai.data, blocks, d.projects) : rulePoints;
  const focusNo = (c: Change) => c.focus ?? (version ? focusIndexOf(c, rulePoints, version, d.projects) : -1);
  const order = ai.data?.order.length ? ai.data.order.flatMap((id) => d.projects.find((p) => p.id === id) ?? []) : ai.loading ? [] : match?.topProjects.map((t) => t.project) ?? [];

  const applyAll = () => setSug((s) => ({ ...s, list: s.list.map((c) => (c.status === "대기" ? { ...c, status: "적용" } : c)) }));
  const commitChanges = () => {
    if (!job) return;
    onCommit(blocksToHtml(applyChanges(blocks, changes)), `AI 수정안 반영 (${companyNameOf(job)}${doc.custom || !version ? "" : ` v${version.version}`}) · ${counts.적용}건 적용`, "AI 수정안 반영");
    toast.success(`${counts.적용}건을 문서에 반영했어요.`, { description: "새 버전으로 저장했어요. 버전 기록에서 되돌릴 수 있어요." });
  };
  const focus = (id: string) => {
    setOpen(id);
    requestAnimationFrame(() => document.getElementById(`chg-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  };

  return (
    <>
    {job && version && match && (
      <ResumeFocusPanel ai={ai} companyName={companyNameOf(job)} points={points} generic={!!doc.custom && !doc.custom.jdText?.trim()}
        linked={points.map((_, i) => changes.find((c) => c.status !== "거절" && focusNo(c) === i)?.id)}
        unread={ai.data || ai.loading ? [] : version.required.filter((r) => !r.competencies.length).map((r) => r.text)}
        order={order.map((p) => ({ name: p.name, inDoc: inDocument(blocks, p) }))}
        onSuggestion={(id) => { setEditing(false); setTab("sug"); focus(id); }}
        onFill={(p) => onFill(p.candidateIds.slice(0, 1))} />
    )}
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-2/50 px-5 py-2.5 text-[12px]">
          {editing
            ? <span className="flex-1 text-fg-2"><PenLine className="mr-1 inline size-3.5" />직접 고치는 중이에요. 쓰는 대로 자동 저장돼요.</span>
            : <span className="flex-1 text-muted">{counts.대기 ? <>색칠된 문장이 {ai.data ? "AI " : ""}수정 제안이에요. 눌러서 적용하거나 거절하세요.</> : "문장을 누르면 오른쪽 'AI에게 부탁하기'로 그 문장을 고칠 수 있어요."}</span>}
          <Button size="xs" variant={editing ? "primary" : "secondary"} onClick={() => { if (editing) setRevision((n) => n + 1); setEditing(!editing); }}>{editing ? <><Check />고치기 끝</> : <><PenLine />직접 고치기</>}</Button>
        </div>
        {editing
          ? <RichEditor html={html} onChange={onEdit} editorRef={editorRef} />
          : <DocView blocks={blocks} changes={changes} open={open} target={target} projects={d.projects}
              onOpen={(id) => setOpen(open === id ? null : id)}
              onSelect={(id) => { setTarget(id); setOpen(null); }}
              onSet={set} />}
      </Card>

      <aside className="xl:sticky xl:top-[72px]">
        {editing ? <ProjectOrder html={html} onReorder={(h) => { onCommit(h, "프로젝트 순서 변경", "직접 수정"); }} /> : (
          <Card className="flex flex-col overflow-hidden xl:max-h-[calc(100vh-96px)]">
            <div className="flex border-b border-border" role="tablist" aria-label="AI 패널">
              {([["sug", <><Wand2 />수정 제안{counts.대기 ? <Badge size="sm" tone="primary">{counts.대기}</Badge> : null}</>], ["chat", <><MessageSquareText />AI에게 부탁하기</>]] as const).map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("relative flex flex-1 items-center justify-center gap-1.5 py-3 text-[13px] font-medium [&_svg]:size-4", tab === k ? "text-fg after:absolute after:inset-x-4 after:bottom-0 after:h-[2px] after:rounded-full after:bg-fg" : "text-muted hover:text-fg")}>{label}</button>
              ))}
            </div>
            {tab === "sug" ? (
              !job ? (
                <div className="p-6 text-center">
                  <Sig size={44} mood="thinking" className="mx-auto" />
                  <p className="mt-3 text-[14px] font-medium">공고를 고르면 그 공고에 맞춘 수정 제안을 만들어요.</p>
                  <p className="mt-1 text-[12px] text-muted">기본 경력기술서는 그대로 두고, 공고용 복사본에서 고쳐요.</p>
                  <Button size="sm" className="mt-4" onClick={onPickJob}><Search />공고 고르기</Button>
                </div>
              ) : (
                <>
                  <div className="border-b border-border px-4 py-3">
                    <div className="text-[13px] font-semibold">{companyNameOf(job)} 공고 기준 {ai.data ? "AI " : ""}수정 제안 {ai.loading ? "만드는 중" : `${changes.length}건`}</div>
                    <p className="mt-0.5 text-[12px] text-muted">내 프로젝트와 자료에 있는 내용만 써요. 하지 않은 일·없는 숫자는 넣지 않아요.</p>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]"><Badge tone="primary" size="sm">확인 전 {counts.대기}</Badge><Badge tone="success" size="sm">적용 {counts.적용}</Badge><Badge tone="neutral" size="sm">거절 {counts.거절}</Badge></div>
                  </div>
                  <AiStatus ai={ai} doing="AI가 문장마다 고칠 곳을 찾고 있어요." fallback="지금 보이는 건 규칙으로 만든 기본 제안이에요." className="m-3" />
                  <ul className="min-h-0 flex-1 divide-y divide-border/70 overflow-y-auto scroll-thin">
                    {!ai.loading && changes.length === 0 && <li className="p-5 text-[13px] text-muted">더 제안할 수정이 없어요. 지금 문서가 공고 요건을 잘 담고 있어요.</li>}
                    {changes.map((c) => (
                      <li key={c.id}>
                        <button type="button" onClick={() => focus(c.id)} className={cn("w-full px-4 py-3 text-left hover:bg-surface-2/60", open === c.id && "bg-primary-surface/40")}>
                          <div className="flex items-center gap-1.5"><KindBadge c={c} />{focusNo(c) >= 0 && <Badge size="sm" tone="primary" className="shrink-0">핵심 {FOCUS_NO[focusNo(c)]} {points[focusNo(c)].label}</Badge>}<span className="truncate text-[12px] text-muted">{c.reason}</span></div>
                          <p className={cn("mt-1 line-clamp-2 text-[13px] leading-snug", c.status === "거절" && "text-muted line-through")}>{c.type === "삭제" ? "이 문장을 빼자는 제안" : c.after ?? c.addBlocks?.[0]?.text}</p>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="space-y-2 border-t border-border p-3">
                    <div className="flex gap-2">
                      <Button variant="secondary" size="sm" className="flex-1" onClick={applyAll} disabled={!counts.대기}><CheckCheck />모두 적용</Button>
                      <Button size="sm" className="flex-1" onClick={commitChanges} disabled={!counts.적용}><Save />문서에 반영{counts.적용 ? ` (${counts.적용})` : ""}</Button>
                    </div>
                    {onRestoreOriginal && <button type="button" onClick={onRestoreOriginal} className="flex w-full items-center justify-center gap-1 text-[12px] text-muted hover:text-fg"><RotateCcw className="size-3" />처음 상태로 되돌리기</button>}
                  </div>
                </>
              )
            ) : (
              <ChatPanel blocks={blocks} target={target} roleName={job ? ROLES[job.roleKey].name : "희망 직무"} onApply={(id, text) => { onCommit(blocksToHtml(blocks.map((b) => (b.id === id ? { ...b, text } : b))), "AI 대화형 수정 반영", "AI 수정안 반영"); toast.success("문서에 반영했어요."); }} />
            )}
          </Card>
        )}
      </aside>
    </div>
    </>
  );
}

function KindBadge({ c }: { c: Change }) {
  const st = c.status;
  if (st !== "대기") return <Badge size="sm" tone={st === "거절" ? "neutral" : "success"}>{st}</Badge>;
  return <Badge size="sm" tone={c.type === "삭제" ? "error" : c.type === "추가" ? "success" : "warning"}>{c.type}</Badge>;
}

/* ── 문서 한 장: 수정 제안이 있는 문장만 색칠 ── */
function DocView({ blocks, changes, open, target, projects, onOpen, onSelect, onSet }: {
  blocks: Block[]; changes: Change[]; open: string | null; target?: string; projects: Projects;
  onOpen: (id: string) => void; onSelect: (id: string) => void; onSet: (id: string, patch: Partial<Change>) => void;
}) {
  const [editingId, setEditingId] = React.useState<{ id: string; text: string } | null>(null);
  const typo = (tag: string) => tag === "h1" ? "text-[22px] font-bold" : tag === "h2" ? "mt-4 text-[17px] font-bold" : tag === "h3" ? "mt-2 text-[14.5px] font-semibold" : tag === "li" ? "pl-5 text-[14px] before:mr-2 before:content-['•']" : "text-[14px]";

  const detail = (c: Change) => (
    <div className="my-1.5 rounded-[12px] border border-primary/25 bg-surface p-4 shadow-[var(--shadow-sm)] animate-fade-in" onClick={(e) => e.stopPropagation()}>
      {c.type === "변경" && c.targets?.[0] && <p className="mb-3 rounded-[8px] bg-surface-2 px-3 py-2 text-[12.5px] text-muted"><span className="font-medium text-fg-2">원래 문장 · </span>{blocks.find((b) => b.id === c.targets![0])?.text}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <div><div className="flex items-center gap-1 text-[12px] font-semibold text-primary"><Wand2 className="size-3.5" />바꾼 이유</div><p className="mt-1 text-[13px]">{c.reason}</p></div>
        <div><div className="flex items-center gap-1 text-[12px] font-semibold text-muted"><Quote className="size-3.5" />공고 원문</div><p className="mt-1 text-[13px]">{c.jdQuote ? <span className="rounded bg-primary-surface px-1">&ldquo;{c.jdQuote}&rdquo;</span> : <span className="text-muted">해당 없음</span>}</p></div>
        <div><div className="flex items-center gap-1 text-[12px] font-semibold text-muted"><FileSearch className="size-3.5" />내 경력 근거</div><p className="mt-1 text-[13px]">{projects.find((p) => p.id === c.evidence.projectId)?.name ?? ""} <span className="text-fg-2">— {c.evidence.text}</span></p></div>
      </div>
      {editingId?.id === c.id ? (
        <div className="mt-3">
          <Textarea rows={3} value={editingId.text} onChange={(e) => setEditingId({ ...editingId, text: e.target.value })} aria-label="직접 고치기" />
          <div className="mt-2 flex gap-2">
            <Button size="xs" onClick={() => { onSet(c.id, { status: "직접 수정", after: editingId.text, addBlocks: c.addBlocks?.map((ab, i) => (i === 0 && c.type === "추가" && ab.tag !== "h3" ? { ...ab, text: editingId.text } : ab)) }); setEditingId(null); }}>저장</Button>
            <Button size="xs" variant="ghost" onClick={() => setEditingId(null)}>취소</Button>
          </div>
          {findHype(editingId.text).length > 0 && <div className="mt-1 text-[12px] text-warning">과장으로 읽힐 수 있는 표현: {findHype(editingId.text).join(", ")}</div>}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="xs" onClick={() => onSet(c.id, { status: "적용" })} disabled={c.status === "적용"}><Check />적용</Button>
          <Button size="xs" variant="danger-soft" onClick={() => onSet(c.id, { status: "거절" })} disabled={c.status === "거절"}><X />거절</Button>
          {c.type !== "삭제" && <Button size="xs" variant="secondary" onClick={() => setEditingId({ id: c.id, text: c.after ?? c.addBlocks?.[0]?.text ?? "" })}><PenLine />직접 고치기</Button>}
          {c.alternatives.length > 0 && <Button size="xs" variant="secondary" onClick={() => { const alts = [...c.alternatives]; const next = alts.shift()!; onSet(c.id, { after: next, alternatives: [...alts, c.after ?? ""] }); toast("다른 표현으로 바꿨어요."); }}><Sparkles />다른 표현</Button>}
          {c.status !== "대기" && <Button size="xs" variant="ghost" onClick={() => onSet(c.id, { status: "대기" })}>되돌리기</Button>}
        </div>
      )}
    </div>
  );

  const out: React.ReactNode[] = [];
  const addRows = (b: Block, where: "before" | "after") => changes.filter((c) => c.type === "추가" && c.anchor?.id === b.id && c.anchor.where === where).forEach((c) => {
    if (c.status === "거절") return;
    const pending = c.status === "대기";
    out.push(
      <div key={c.id} id={`chg-${c.id}`} onClick={() => onOpen(c.id)} className={cn("cursor-pointer rounded-[6px] px-2 py-1", pending ? "border-l-2 border-success bg-success-surface/70 hover:bg-success-surface" : "hover:bg-surface-2")}>
        {c.addBlocks?.map((ab, i) => <div key={i} className={cn(typo(ab.tag), "leading-relaxed")}>{ab.text}{i === 0 && pending && <Badge size="sm" tone="success" className="ml-2 align-middle">추가 제안</Badge>}</div>)}
      </div>,
    );
    if (open === c.id) out.push(<React.Fragment key={`${c.id}-d`}>{detail(c)}</React.Fragment>);
  });
  for (const b of blocks) {
    addRows(b, "before");
    const del = changes.find((c) => c.type === "삭제" && c.targets?.includes(b.id));
    const chg = changes.find((c) => c.type === "변경" && c.targets?.includes(b.id));
    const c = del ?? chg;
    const can = b.tag === "p" || b.tag === "li";
    if (c && !(c.status === "거절")) {
      if (del && del.status !== "대기") { /* 빼기로 한 문장은 문서에서 숨긴다 */ }
      else {
        const pending = c.status === "대기";
        const text = chg ? chg.after ?? b.text : b.text;
        out.push(
          <div key={b.id} id={c.targets?.[0] === b.id ? `chg-${c.id}` : undefined} onClick={() => onOpen(c.id)}
            className={cn("cursor-pointer rounded-[6px] px-2 py-1 leading-relaxed", typo(b.tag),
              pending && del && "border-l-2 border-error bg-error-surface/70 text-fg-2 line-through decoration-error/50 hover:bg-error-surface",
              pending && chg && "border-l-2 border-warning bg-warning-surface/70 hover:bg-warning-surface",
              !pending && "hover:bg-surface-2", open === c.id && "ring-1 ring-primary/40")}>
            {text}{!pending && <Check className="ml-1.5 inline size-3.5 text-success" aria-label="적용함" />}
          </div>,
        );
        if (open === c.id && c.targets?.[c.targets.length - 1] === b.id) out.push(<React.Fragment key={`${c.id}-d`}>{detail(c)}</React.Fragment>);
      }
    } else {
      out.push(
        <div key={b.id} onClick={() => can && onSelect(b.id)} className={cn("rounded-[6px] px-2 py-1 leading-relaxed transition", typo(b.tag), can && "cursor-pointer hover:bg-surface-2", target === b.id && "bg-primary-surface/60 ring-1 ring-primary/30")}>{b.text}</div>,
      );
    }
    addRows(b, "after");
  }
  return <div className="space-y-0.5 p-6 md:p-8">{out}</div>;
}

/* ── 직접 고칠 때 오른쪽: 프로젝트 순서 ── */
function SortableProject({ id, label }: { id: string; label: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("flex items-center gap-2 rounded-[9px] border border-border bg-surface px-2.5 py-2 text-[13px]", isDragging && "z-10 shadow-pop")}>
      <button {...attributes} {...listeners} className="cursor-grab text-muted active:cursor-grabbing" aria-label={`${label} 이동`}><GripVertical className="size-4" /></button>
      <span className="truncate">{label}</span>
    </li>
  );
}

function ProjectOrder({ html, onReorder }: { html: string; onReorder: (h: string) => void }) {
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
    onReorder(blocksToHtml([...before, ...arrayMove(groups, from, to).flatMap((g) => [g.head, ...g.items]), ...after]));
    toast.success("프로젝트 순서를 바꿨어요.");
  };
  return (
    <div className="space-y-4">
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
      <Card className="p-4 text-[12px] text-fg-2"><div className="mb-1 text-[13px] font-semibold text-fg">작성 규칙</div><ol className="list-decimal space-y-1 pl-4"><li>프로젝트명</li><li>기간</li><li>핵심성과 (HOW + RESULT)</li><li>담당 역할</li><li>기술</li></ol><p className="mt-2 text-muted">⌘Z / ⌘⇧Z로 실행 취소·다시 실행, 툴바의 ↑↓로 블록 순서를 바꿀 수 있어요.</p></Card>
    </div>
  );
}

/* ── AI에게 부탁하기: 문서에서 고른 문장 하나를 내 경험 안에서 고친다 ── */
const COMMANDS = ["이 프로젝트를 더 전문적으로 표현해 줘.", "지원 직무에 맞게 수정해 줘.", "성과 중심으로 정리해 줘.", "더 간결하게 줄여 줘.", "중복되는 내용을 찾아줘.", "과장된 표현을 찾아줘.", "이 문장의 근거를 보여줘."];

function ChatPanel({ blocks, target, onApply, roleName }: { blocks: Block[]; target?: string; onApply: (id: string, text: string) => void; roleName: string }) {
  const { d } = useUserData();
  const [msgs, setMsgs] = React.useState<{ id: string; role: "user" | "ai"; text: string; proposal?: { id: string; text: string } }[]>([{ id: "w", role: "ai", text: "왼쪽 문서에서 고칠 문장을 누르고, 아래 부탁을 골라 보세요. 내 경력에 있는 내용 안에서만 표현을 바꿔요." }]);
  const [input, setInput] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const list = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const box = list.current, last = box?.lastElementChild;
    if (box && last && msgs.length > 1) box.scrollTop += last.getBoundingClientRect().top - box.getBoundingClientRect().top - 16;
  }, [msgs.length, busy]);
  const tb = blocks.find((b) => b.id === target && (b.tag === "p" || b.tag === "li"));
  const run = async (cmd: string) => {
    if (busy) return;
    const say = (role: "user" | "ai", text: string, proposal?: { id: string; text: string }) => setMsgs((m) => [...m, { id: uid("m"), role, text, proposal }]);
    if (/과장/.test(cmd)) { say("user", cmd); setInput(""); const all = blocks.map((b) => ({ b, h: findHype(b.text) })).filter((x) => x.h.length); return say("ai", all.length ? all.map((x) => `• "${x.b.text.slice(0, 40)}…" → ${x.h.join(", ")}`).join("\n") : "문서 전체에서 과장으로 읽힐 표현(최고, 혁신적, 압도적 등)을 찾지 못했어요. 대신 '기여했습니다'처럼 범위가 모호한 표현은 숫자로 구체화하면 좋아요."); }
    if (/중복/.test(cmd)) { say("user", cmd); setInput(""); const seen = new Map<string, number>(); blocks.forEach((b) => { const k = b.text.replace(/\s/g, "").slice(0, 18); seen.set(k, (seen.get(k) ?? 0) + 1); }); const dups = [...seen.entries()].filter(([, n]) => n > 1); return say("ai", dups.length ? `비슷한 문장 ${dups.length}건을 찾았어요. '수정 제안' 탭의 빼기 제안을 확인하세요.` : "중복되는 문장을 찾지 못했어요."); }
    if (!tb) { toast.message("왼쪽 문서에서 고칠 문장을 먼저 눌러 주세요."); return; }
    say("user", cmd);
    setInput("");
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
    <div className="flex min-h-0 flex-1 flex-col xl:h-[calc(100vh-150px)]">
      <div className="border-b border-border px-4 py-2.5 text-[12px]">
        <span className="text-muted">고칠 문장 · </span>
        {tb ? <span className="line-clamp-2 text-fg">{tb.text}</span> : <span className="text-warning">왼쪽 문서에서 문장을 눌러 주세요</span>}
      </div>
      <div ref={list} className="min-h-[240px] flex-1 space-y-3 overflow-y-auto p-4 scroll-thin">
        {msgs.map((m) => (
          <div key={m.id} className={cn("max-w-[92%] rounded-[12px] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap", m.role === "user" ? "ml-auto bg-fg text-bg" : "border border-border bg-surface-2")}>
            {m.text}
            {m.proposal && <div className="mt-2 rounded-[8px] border border-success/30 bg-success-surface p-2.5 text-fg">{m.proposal.text}<div className="mt-2 flex gap-1.5"><Button size="xs" onClick={() => onApply(m.proposal!.id, m.proposal!.text)}><Check />문서에 적용</Button></div></div>}
          </div>
        ))}
        {busy && <div role="status" className="text-[13px] text-muted">내 경험에서 찾는 중이에요…</div>}
      </div>
      <div className="border-t border-border p-3">
        <div className="mb-2 flex flex-wrap gap-1.5">{COMMANDS.map((c) => <button key={c} onClick={() => run(c)} disabled={busy} className="rounded-full border border-border px-2.5 py-1 text-[12px] text-fg-2 hover:border-primary hover:text-primary disabled:opacity-50">{c.replace(/\.$/, "")}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); if (input.trim()) run(input); }} className="flex gap-2"><input value={input} onChange={(e) => setInput(e.target.value)} placeholder="예: 이 문장을 숫자 중심으로" className="h-10 flex-1 rounded-[10px] border border-border bg-surface px-3 text-[13px] outline-none focus:border-primary" aria-label="부탁 입력" /><Button size="icon" type="submit" aria-label="보내기" disabled={busy}><ArrowUp /></Button></form>
      </div>
    </div>
  );
}
