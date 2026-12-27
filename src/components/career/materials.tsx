"use client";
/**
 * 내 경험 위쪽 '재료' 칸: 파일 올리기, 노션·깃허브·포트폴리오 링크 한 줄씩 → [분석하기] 하나 → 올린 자료 목록(접기).
 * 넣을 때는 저장만 하고, [분석하기]를 누르면 아직 분석하지 않은 자료를 모두 읽는다 (useIngest). 나중에 더 넣으면 새 자료만 읽는다.
 * 자료를 빼면 이 자료에서 만든 프로젝트도 뺄지 묻는다.
 */
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { get as idbGet } from "idb-keyval";
import { ChevronDown, ExternalLink, Eye, FileText, GitBranch as Github, Image as ImageIcon, Link2, NotebookPen, RefreshCw, Sparkles, Trash2, UploadCloud } from "lucide-react";
import type { CareerDocument, DocKind } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Input, NativeSelect, Progress, SimBadge } from "@/components/ui/primitives";
import { Switch } from "@/components/ui/overlay";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { useIngest } from "@/components/career/use-ingest";
import { NotionDialog, useNotionLink } from "@/components/career/notion-link";
import { canAnalyze, isRead, isWaiting } from "@/features/ingest";
import { linkKind, type LinkKind } from "@/features/read-link";
import { cn, fmtDateTime } from "@/lib/utils";
import { toast } from "sonner";

const KINDS: DocKind[] = ["이력서", "경력기술서", "자기소개서", "포트폴리오", "프로젝트 기획서", "자격증", "교육 자료", "Notion 링크", "GitHub 링크"];
const size = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)}MB` : b ? `${Math.round(b / 1e3)}KB` : "-");
const icon = (doc: CareerDocument) => doc.kind === "GitHub 링크" ? <Github className="size-4 text-muted" /> : doc.kind === "Notion 링크" ? <NotebookPen className="size-4 text-muted" /> : doc.mime.startsWith("image") ? <ImageIcon className="size-4 text-muted" /> : <FileText className="size-4 text-muted" />;

/** 링크 칸. 저장해 둔 내 링크가 있으면 바로가기가 그곳을, 없으면 첫 화면을 연다 */
const LINKS: { kind: LinkKind; name: string; icon: React.ReactNode; hint: string; home?: string }[] = [
  { kind: "notion", name: "노션", icon: <NotebookPen />, hint: "노션 페이지 링크", home: "https://www.notion.so" },
  { kind: "github", name: "깃허브", icon: <Github />, hint: "https://github.com/내아이디", home: "https://github.com" },
  { kind: "portfolio", name: "포트폴리오", icon: <Link2 />, hint: "내 포트폴리오 사이트 주소" },
];

type Tone = "primary" | "error" | "success" | "neutral" | "warning";
function stateOf(doc: CareerDocument, busy: boolean): { label: string; tone: Tone } {
  if (busy) return { label: "분석 중", tone: "primary" };
  if (doc.failed && canAnalyze(doc)) return { label: "읽지 못함", tone: "error" };
  if (isRead(doc)) return { label: "분석 완료", tone: "success" };
  if (doc.status === "추출 실패") return { label: "읽지 못함", tone: "error" };
  return canAnalyze(doc) ? { label: "분석 전", tone: "warning" } : { label: "보관만", tone: "neutral" };
}

export function Materials() {
  const { d } = useUserData();
  const focusDoc = useSearchParams().get("doc");
  const update = useData((s) => s.update);
  const { uploadFiles, addLink, removeDoc, analyze, toggleUse, onlyFrom, busy, run } = useIngest();
  const notion = useNotionLink();
  const [connecting, setConnecting] = React.useState(false);
  const [drag, setDrag] = React.useState(false);
  const [typed, setTyped] = React.useState<Record<LinkKind, string>>({ notion: "", github: "", portfolio: "" });
  const typedCount = LINKS.filter((x) => typed[x.kind].trim()).length;
  const waiting = d.documents.filter(isWaiting);
  const read = d.documents.filter((x) => isRead(x) && !x.failed).length;
  // 노션을 연결하기 전에는 노션 링크를 읽을 수 없다. 못 읽을 자료를 세어 두고 먼저 연결하도록 알린다
  const locked = (doc: CareerDocument) => doc.kind === "Notion 링크" && !notion.on;
  const ready = waiting.filter((x) => !locked(x)), blocked = waiting.length - ready.length;
  const [opened, setOpenList] = React.useState<boolean | null>(null);
  const openList = opened ?? (!!focusDoc || waiting.length > 0); // 직접 여닫기 전에는 볼 자료나 분석할 자료가 있으면 펼쳐 둔다
  const upload = (files: FileList) => { setOpenList(true); void uploadFiles(files); };
  /** 칸에 적어 둔 링크를 자료로 넣는다 */
  const put = (kind: LinkKind) => {
    const url = typed[kind].trim();
    if (!url) return null;
    const id = addLink(url);
    if (id) { setTyped((t) => ({ ...t, [kind]: "" })); setOpenList(true); }
    return id;
  };
  /** 적어 두고 [추가]를 누르지 않은 링크까지 넣은 뒤, 아직 분석하지 않은 자료를 모두 읽는다 */
  const start = () => {
    LINKS.forEach((x) => put(x.kind));
    const state = useData.getState();
    const docs = state.byUser[state.currentUserId]?.documents.filter((x) => isWaiting(x) && !locked(x)) ?? [];
    if (docs.length) { setOpenList(true); void analyze(docs.map((x) => x.id)); }
    else if (!notion.on) setConnecting(true);
  };
  /** 노션을 막 연결했으면 막혀 있던 노션 링크를 다시 읽을 수 있게 한다 */
  const connected = () => {
    update((dd) => ({ documents: dd.documents.map((x) => (x.kind === "Notion 링크" && x.failed ? { ...x, failed: undefined } : x)) }));
    void notion.refresh();
  };
  const [preview, setPreview] = React.useState<{ doc: CareerDocument; url?: string } | null>(null);
  const [removing, setRemoving] = React.useState<CareerDocument | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const madeFrom = (id: string) => d.projects.filter((p) => p.evidence.includes(id) && !p.archived).length;
  const onlyHere = (id: string) => { const only = onlyFrom(id); return d.projects.filter((p) => !p.archived && only(p.evidence)).length; };
  const setDoc = (id: string, patch: Partial<CareerDocument>) => update((dd) => ({ documents: dd.documents.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));

  const open = async (doc: CareerDocument) => {
    if (doc.url) { window.open(doc.url, "_blank", "noopener"); return; }
    let url: string | undefined;
    try { const blob = await idbGet<Blob>(`ss-file-${d.userId}-${doc.id}`); if (blob) url = URL.createObjectURL(blob); } catch { /* ignore */ }
    setPreview({ doc, url });
  };
  const doRemove = async (withProjects: boolean) => {
    if (!removing) return;
    const n = onlyHere(removing.id);
    await removeDoc(removing, withProjects);
    toast(withProjects && n ? `자료를 지우고 프로젝트 ${n}개를 '적용 안 함'으로 뺐어요.` : "자료를 지웠어요.", { description: withProjects && n ? "프로젝트는 지우지 않았어요. 아래 '적용 안 한 프로젝트 보기'에서 다시 적용할 수 있어요." : undefined });
    setRemoving(null);
  };

  return (
    <section id="career-materials" aria-label="자료 올리기" className="scroll-mt-24">
      <div className="overflow-hidden rounded-[14px] border border-border bg-surface">
        <div className="p-4 pb-3">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
            onClick={() => inputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
            className={cn("flex cursor-pointer items-center gap-4 rounded-[12px] border-2 border-dashed px-5 py-5 transition", drag ? "border-primary bg-primary-surface" : "border-border hover:border-border-strong")}>
            <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-[12px]", drag ? "bg-primary text-white" : "bg-primary-surface text-primary")}><UploadCloud className="size-5" /></span>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold">경력기술서·이력서·포트폴리오를 끌어 놓거나 클릭하세요</div>
              <div className="mt-0.5 text-[12.5px] text-muted">PDF·Word(.docx)·TXT·MD를 여러 개 한꺼번에 올려도 돼요. 한글(HWP) 파일은 PDF로 저장해서 올려 주세요.</div>
            </div>
            <input ref={inputRef} type="file" multiple className="hidden" accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg" onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ""; }} />
          </div>
        </div>
        <ul className="divide-y divide-border border-t border-border">
          {LINKS.map(({ kind, name, icon: mark, hint, home }) => {
            const saved = d.documents.filter((x) => x.url && linkKind(x.url) === kind), to = saved[0]?.url ?? home;
            return (
              <li key={kind} className="px-4 py-2.5">
                <form className="flex flex-wrap items-center gap-2 sm:flex-nowrap" onSubmit={(e) => { e.preventDefault(); put(kind); }}>
                  <label htmlFor={`link-${kind}`} className="flex flex-1 shrink-0 basis-[40%] items-center gap-2 text-[13px] font-medium sm:w-[116px] sm:flex-none sm:basis-auto [&_svg]:size-4 [&_svg]:text-muted">{mark}{name}{saved.length > 0 && <span className="num text-[12px] font-normal text-muted">{saved.length}개</span>}</label>
                  <Input id={`link-${kind}`} value={typed[kind]} onChange={(e) => setTyped((t) => ({ ...t, [kind]: e.target.value }))} placeholder={hint} className="order-2 h-9 min-w-0 flex-1 basis-[65%] sm:order-none sm:basis-0" inputMode="url" autoComplete="off" />
                  <Button type="submit" variant="secondary" size="sm" className="order-2 sm:order-none" disabled={!typed[kind].trim()}>추가</Button>
                  {to ? <a href={to} target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "sm", variant: "ghost" }), "sm:w-[128px]")}>{saved.length ? `내 ${name} 열기` : `${name} 열기`}<ExternalLink /></a> : <span className="hidden w-[128px] shrink-0 sm:block" aria-hidden />}
                </form>
                {kind === "notion" && (
                  <p className="mt-1.5 text-[12px] text-muted sm:pl-[124px]">
                    {notion.on ? <><span className="text-success">{notion.name}에 연결됨</span> · 노션에서 허락한 페이지만 읽어요. <button type="button" onClick={() => void notion.disconnect()} className="underline-offset-2 hover:text-fg hover:underline">연결 끊기</button></>
                      : !notion.signedIn ? "노션 글을 읽으려면 로그인한 뒤 한 번 연결해야 해요. PDF로 내보내서 올려도 돼요."
                      : <>노션 글을 읽으려면 한 번 연결해야 해요. <button type="button" onClick={() => setConnecting(true)} className="font-medium text-primary hover:underline">노션 연결하기</button></>}
                    {process.env.NODE_ENV === "development" && <> · <Link href="/career/notion" className="underline-offset-2 hover:text-fg hover:underline">로컬에서 가져온 내 노션 자료 보기</Link></>}
                  </p>
                )}
                {kind === "github" && <p className="mt-1.5 text-[12px] text-muted sm:pl-[124px]">공개 저장소의 소개글(README)을 읽어요. 저장소 하나만 넣어도 되고, 내 프로필 주소를 넣으면 최근 저장소 10개까지 읽어요.</p>}
              </li>
            );
          })}
        </ul>
        {/* 분석은 여기 하나로: 넣은 자료 가운데 아직 분석하지 않은 것만 읽는다 */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border bg-primary-surface/40 px-4 py-3.5" aria-live="polite">
          <div className="min-w-0 flex-1 basis-[240px]">
            <div className="text-[14px] font-semibold">{run ? `자료 ${run.total}개 가운데 ${run.done}개를 마쳤어요` : ready.length + typedCount ? `분석할 자료 ${ready.length + typedCount}개` : blocked ? "노션을 연결하면 분석할 수 있어요" : read ? "모두 분석했어요" : "자료를 넣고 분석하기를 눌러 주세요"}</div>
            <div className="mt-0.5 text-[12.5px] text-fg-2">{run ? "다른 메뉴를 봐도 계속돼요. 새로고침만 하지 말아 주세요."
              : [ready.length + typedCount > 0 && (read ? `이미 분석한 ${read}개는 건너뛰고 새 자료만 읽어요.` : "프로젝트만 골라 기간·성과·역할·기술로 정리해요."), blocked > 0 && `노션 링크 ${blocked}개는 연결한 뒤에 읽을 수 있어요.`, !ready.length && !typedCount && !blocked && read > 0 && "자료를 더 넣으면 새 자료만 분석해서 보태요."].filter(Boolean).join(" ")}</div>
            {run && <Progress value={(run.done / run.total) * 100} label="분석 진행률" className="mt-2" />}
          </div>
          {!run && !ready.length && !typedCount && blocked > 0
            ? <Button className="w-full sm:w-auto" onClick={() => setConnecting(true)} disabled={!notion.signedIn}><NotebookPen />노션 연결하기</Button>
            : <Button className="w-full sm:w-auto" loading={!!run} disabled={!!run || !(ready.length + typedCount)} onClick={start}>{!run && <Sparkles />}{run ? "분석하는 중" : ready.length + typedCount ? `자료 ${ready.length + typedCount}개 분석하기` : "분석하기"}</Button>}
        </div>
      </div>

      <p className="mt-2 text-xs text-muted">첨부 원본은 이 브라우저의 파일 저장소에, 추출한 본문과 초안은 현재 프로필에 저장돼요. AI가 읽을 때는 본문을 서버와 OpenAI로 보내요(전화번호·이메일·주민등록번호는 가리고, 서버에는 저장하지 않아요).</p>

      <div className="mt-2 rounded-[12px] border border-border bg-surface">
        <button type="button" onClick={() => setOpenList(!openList)} aria-expanded={openList} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px]">
          <ChevronDown className={cn("size-4 text-muted transition", openList && "rotate-180")} />
          <span className="shrink-0 font-semibold">올린 자료 {d.documents.length}개</span>{waiting.length > 0 && <Badge size="sm" tone="warning">분석 전 {waiting.length}</Badge>}{d.documents.some((x) => !x.inUse) && <span className="text-[12px] text-muted">· 사용 {d.documents.filter((x) => x.inUse).length}</span>}
          <span className="truncate text-muted">{d.documents.slice(0, 3).map((x) => x.title ?? x.name).join(" · ")}{d.documents.length > 3 ? " …" : ""}</span>
        </button>
        {openList && (
          d.documents.length === 0 ? <p className="border-t border-border px-4 py-5 text-center text-[13px] text-muted">아직 올린 자료가 없어요. 경력기술서 하나면 충분해요.</p> : (
            <div className="border-t border-border">
              <p className="px-4 pt-2.5 text-[12px] text-muted"><b className="font-semibold text-fg-2">지원서 사용</b>을 끄면 그 자료에서 만든 프로젝트는 &lsquo;적용 안 함&rsquo;으로 빠지고, 내 프로필 불러오기·추천 직무에도 쓰지 않아요. 다시 켜면 돌아와요.</p>
              <ul className="divide-y divide-border">{d.documents.map((doc) => {
                const working = busy.includes(doc.id), state = stateOf(doc, working), done = isRead(doc) && !doc.failed;
                const retry = !done && !!(doc.failed || doc.status === "추출 실패") && canAnalyze(doc);
                return (
                  <li key={doc.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 text-[13px]", focusDoc === doc.id && "bg-primary-surface/30")}>
                    <div className={cn("flex min-w-0 flex-1 basis-[260px] items-start gap-2", !doc.inUse && "opacity-60")}>
                      <span className="mt-0.5 shrink-0">{icon(doc)}</span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2"><span className="truncate font-medium" title={doc.name}>{doc.title ?? doc.name}</span>{doc.simulated && <SimBadge label="샘플" />}<Badge size="sm" tone={state.tone} className="shrink-0">{state.label}</Badge></div>
                        <div className="mt-0.5 text-[12px] text-muted">{[fmtDateTime(doc.uploadedAt), doc.size > 0 && size(doc.size), done && !working && doc.kind !== "자격증" && (madeFrom(doc.id) ? `프로젝트 ${madeFrom(doc.id)}개` : "프로젝트 없음")].filter(Boolean).join(" · ")}</div>
                        {doc.failed && !working && <p className="mt-1 text-[12px] text-error">{doc.failed}{locked(doc) && notion.signedIn && <> <button type="button" onClick={() => setConnecting(true)} className="font-medium text-primary hover:underline">노션 연결하기</button></>}</p>}
                      </div>
                    </div>
                    <NativeSelect value={doc.kind} onChange={(e) => setDoc(doc.id, { kind: e.target.value as DocKind })} className="h-8 w-[130px] text-[12px]" aria-label={`${doc.name} 자료 유형`}>{KINDS.map((k) => <option key={k}>{k}</option>)}</NativeSelect>
                    <span className="flex items-center gap-2 text-[12px] text-muted">지원서 사용<Switch checked={doc.inUse} onCheckedChange={(v) => toggleUse(doc, v)} label={`${doc.name} 지원서 사용`} /></span>
                    <div className="ml-auto flex items-center justify-end gap-1 md:min-w-[168px]">
                      {(done || retry) && canAnalyze(doc) && <Button size="xs" variant="secondary" loading={working} disabled={!doc.inUse || !!run} title={!doc.inUse ? "'지원서 사용'을 켜면 분석할 수 있어요" : done ? "빠진 프로젝트와 빈 칸만 채워요. 내가 고친 글은 바꾸지 않아요" : undefined} onClick={() => void analyze([doc.id])}>{!working && <RefreshCw />}{working ? "분석 중" : done ? "다시 분석" : "다시 읽기"}</Button>}
                      <Button size="icon-sm" variant="ghost" onClick={() => open(doc)} aria-label={`${doc.name} 보기`} title="보기"><Eye /></Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => setRemoving(doc)} aria-label={`${doc.name} 빼기`} title="빼기"><Trash2 /></Button>
                    </div>
                  </li>
                );
              })}</ul>
            </div>
          )
        )}
      </div>

      <NotionDialog open={connecting} onOpenChange={setConnecting} onConnected={connected} />

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        {removing && (
          <DialogContent title="자료 빼기" desc={removing.name} size="sm"
            footer={onlyHere(removing.id) ? <><Button variant="secondary" size="sm" onClick={() => doRemove(false)}>자료만 지우기</Button><Button size="sm" variant="danger" onClick={() => doRemove(true)}>프로젝트도 빼기</Button></> : <><Button variant="secondary" size="sm" onClick={() => setRemoving(null)}>취소</Button><Button size="sm" variant="danger" onClick={() => doRemove(false)}>지우기</Button></>}>
            <p className="text-[14px] text-fg-2">{onlyHere(removing.id)
              ? <>이 자료에서만 나온 프로젝트 <b className="font-semibold text-fg">{onlyHere(removing.id)}개</b>도 뺄까요? 빼도 지우지는 않고 &lsquo;적용 안 함&rsquo;으로 보관해요.</>
              : "이 자료를 지울까요? 만들어 둔 프로젝트는 그대로 있어요."}</p>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={!!preview} onOpenChange={(o) => { if (!o) { if (preview?.url) URL.revokeObjectURL(preview.url); setPreview(null); } }}>
        {preview && <DialogContent title={preview.doc.name} desc={`${preview.doc.kind} · ${size(preview.doc.size)}`} size="xl">
          {preview.url && preview.doc.mime.startsWith("image") && <img src={preview.url} alt={preview.doc.name} className="mx-auto max-h-[60vh] rounded-[10px]" />}
          {preview.url && preview.doc.mime.includes("pdf") && <iframe src={preview.url} title="PDF 미리보기" className="h-[60vh] w-full rounded-[10px] border border-border" />}
          {preview.url && <a href={preview.url} download={preview.doc.name} className="mt-3 inline-block text-sm text-primary hover:underline">로컬 원본 다운로드</a>}
          {preview.doc.extractedText ? <div className="mt-4"><div className="mb-1 text-[12px] font-semibold text-muted">읽은 본문</div><pre className="max-h-[40vh] overflow-auto rounded-[10px] bg-surface-2 p-4 font-sans text-[13px] whitespace-pre-wrap scroll-thin">{preview.doc.extractedText}</pre></div> : !preview.url && <div className="py-10 text-center text-[13px] text-muted">{preview.doc.simulated ? "데모용 샘플에는 원본 파일이 없어요." : "이 브라우저에서 원본을 찾을 수 없어요."}</div>}
        </DialogContent>}
      </Dialog>
    </section>
  );
}
