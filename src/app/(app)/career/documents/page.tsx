"use client";
import * as React from "react";
import { get as idbGet, set as idbSet, del as idbDel } from "idb-keyval";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronDown, Eye, FileText, FolderKanban, GitBranch as Github, Link2, Loader2, NotebookPen, Sparkles, Trash2, UploadCloud, Image as ImageIcon, FileType2 } from "lucide-react";
import type { CareerDocument, DocKind } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Callout, Card, Empty, Input, NativeSelect, PageHeader, SimBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, Switch } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { extractTextFromFile, guessKind } from "@/lib/file-extract";
import { cn, fmtDateTime, uid } from "@/lib/utils";
import { toast } from "sonner";
import { CareerSteps } from "@/components/career/career-steps";
import { draftProjects, unusedDocuments } from "@/features/projects-from-docs";

const KINDS: DocKind[] = ["이력서", "경력기술서", "자기소개서", "포트폴리오", "프로젝트 기획서", "자격증", "교육 자료"];
const size = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)}MB` : b ? `${Math.round(b / 1e3)}KB` : "-");

const DOC_ICON = (doc: CareerDocument) => doc.kind === "GitHub 링크" ? <Github className="size-4 text-muted" /> : doc.kind === "Notion 링크" ? <NotebookPen className="size-4 text-muted" /> : doc.mime.startsWith("image") ? <ImageIcon className="size-4 text-muted" /> : doc.mime.includes("pdf") ? <FileType2 className="size-4 text-error" /> : <FileText className="size-4 text-muted" />;
const STEPS = ["자료 본문 읽기", "경험 단위로 나누기", "숫자 성과·도구 찾기", "관련 역량 붙이기"];

/** 아직 프로젝트로 만들지 않은 자료를 골라 프로젝트 초안을 만들고, 보관함으로 넘어간다 */
function MakeProjects() {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const router = useRouter();
  // 'AI가 읽기'를 켠 자료만 쓴다. 아직 프로젝트로 안 만든 자료는 기본 체크, 이미 만든 자료는 접어 두고 고르면 다시 만든다
  const unused = unusedDocuments(d.documents, d.projects);
  const candidates = unused.filter((doc) => doc.inUse);
  const skipped = unused.filter((doc) => !doc.inUse);
  const made = d.documents.filter((doc) => doc.inUse && doc.kind !== "자격증" && d.projects.some((p) => p.evidence.includes(doc.id)));
  const madeCount = (id: string) => d.projects.filter((p) => p.evidence.includes(id)).length;
  const [picked, setPicked] = React.useState<Record<string, boolean>>({});
  const [step, setStep] = React.useState(-1);
  const isOn = (id: string) => picked[id] ?? candidates.some((c) => c.id === id);
  const chosen = [...candidates, ...made].filter((doc) => isOn(doc.id));
  const busy = step >= 0;
  const make = () => {
    if (!chosen.length || busy) return;
    const drafts = draftProjects(chosen, d.userId);
    let i = 0;
    setStep(0);
    const tick = setInterval(() => {
      i += 1;
      if (i < STEPS.length) { setStep(i); return; }
      clearInterval(tick);
      update((dd) => ({ projects: [...drafts, ...dd.projects] }));
      toast.success(`프로젝트 ${drafts.length}개를 만들었어요.`, { description: "보관함에서 내용을 확인하고, 쓰지 않을 프로젝트는 '적용 안 함'으로 빼 주세요." });
      router.push(`/career/projects?new=${drafts.map((p) => p.id).join(",")}`);
    }, 650);
  };
  const active = d.projects.filter((p) => !p.archived).length;
  return (
    <Card className="mt-6 overflow-hidden">
      <div className="flex flex-col gap-4 p-6 md:flex-row md:items-start">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-primary-surface text-primary"><FolderKanban className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-semibold">자료로 프로젝트 만들기</div>
          <p className="mt-1 text-[13px] leading-relaxed text-fg-2">
            올린 자료에서 경험을 프로젝트 단위로 나누고, 본문에 있는 숫자 성과·도구·역량만 옮겨 적어요. 없는 내용은 지어내지 않고 <b className="font-semibold text-fg">확인 필요</b>로 남겨요.
          </p>
          {candidates.length ? (<>
            <div className="mt-4 text-[12px] font-semibold text-fg-2">아직 프로젝트로 안 만든 자료 {candidates.length}개</div>
            <ul className="mt-4 grid gap-1.5 sm:grid-cols-2">
              {candidates.map((doc) => (
                <li key={doc.id}>
                  <label className={cn("flex cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2 text-[13px] transition", isOn(doc.id) ? "border-primary/40 bg-primary-surface/40" : "border-border hover:bg-surface-2")}>
                    <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={isOn(doc.id)} disabled={busy} onChange={(e) => setPicked((x) => ({ ...x, [doc.id]: e.target.checked }))} />
                    {DOC_ICON(doc)}
                    <span className="min-w-0 flex-1 truncate">{doc.name}</span>
                    <span className="shrink-0 text-[11px] text-muted">{doc.extractedText ? `본문 ${doc.extractedText.length.toLocaleString()}자` : doc.status === "링크" ? "링크" : "샘플"}</span>
                  </label>
                </li>
              ))}
            </ul>
          </>) : (
            <p className="mt-4 flex items-center gap-2 rounded-[10px] bg-surface-2 px-3 py-2.5 text-[13px] text-fg-2"><Check className="size-4 text-success" />등록한 자료는 모두 프로젝트로 만들었어요. 새 자료를 올리거나, 아래에서 골라 다시 만들 수 있어요.</p>
          )}
          {made.length > 0 && (
            <details className="group mt-3">
              <summary className="flex cursor-pointer list-none items-center gap-1 text-[12.5px] font-medium text-fg-2 hover:text-fg"><ChevronDown className="size-3.5 transition group-open:rotate-180" />이미 프로젝트로 만든 자료 {made.length}개 · 다시 만들기</summary>
              <p className="mt-1.5 text-[11.5px] text-muted">고르면 새 초안이 추가돼요. 이미 있는 프로젝트는 그대로 남아요.</p>
              <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {made.map((doc) => (
                  <li key={doc.id}>
                    <label className={cn("flex cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2 text-[13px] transition", isOn(doc.id) ? "border-primary/40 bg-primary-surface/40" : "border-border hover:bg-surface-2")}>
                      <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={isOn(doc.id)} disabled={busy} onChange={(e) => setPicked((x) => ({ ...x, [doc.id]: e.target.checked }))} />
                      {DOC_ICON(doc)}
                      <span className="min-w-0 flex-1 truncate">{doc.name}</span>
                      <span className="shrink-0 text-[11px] text-muted">프로젝트 {madeCount(doc.id)}개</span>
                    </label>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {skipped.length > 0 && <p className="mt-2 text-[11.5px] text-muted">&lsquo;AI가 읽기&rsquo;를 끈 자료 {skipped.length}개({skipped.map((x) => x.name).slice(0, 2).join(", ")}{skipped.length > 2 ? " 외" : ""})는 빼고 보여요.</p>}
          {busy && (
            <ol className="mt-4 grid gap-1.5 sm:grid-cols-4" aria-live="polite">
              {STEPS.map((s, i) => (
                <li key={s} className={cn("flex items-center gap-1.5 rounded-[9px] px-2.5 py-2 text-[12px] transition", i < step ? "text-success" : i === step ? "bg-primary-surface font-medium text-primary" : "text-muted")}>
                  {i < step ? <Check className="size-3.5" /> : i === step ? <Loader2 className="size-3.5 animate-spin" /> : <span className="num inline-flex size-3.5 items-center justify-center text-[10px]">{i + 1}</span>}{s}
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-2 md:w-[200px]">
          {(candidates.length > 0 || chosen.length > 0) && <Button onClick={make} disabled={!chosen.length || busy} loading={busy}><Sparkles />프로젝트 만들기 {chosen.length > 0 && <span className="num">{chosen.length}</span>}</Button>}
          <Link href="/career/projects"><Button variant="secondary" className="w-full">프로젝트 보관함 <span className="num text-muted">{active}</span><ArrowRight /></Button></Link>
        </div>
      </div>
    </Card>
  );
}

export default function DocumentsPage() {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [drag, setDrag] = React.useState(false);
  const [preview, setPreview] = React.useState<{ doc: CareerDocument; url?: string } | null>(null);
  const [link, setLink] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const setDoc = (id: string, patch: Partial<CareerDocument>) => update((dd) => ({ documents: dd.documents.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));

  const handle = async (files: FileList | File[]) => {
    for (const f of Array.from(files)) {
      if (f.size > 20e6) { toast.error(`${f.name}: 20MB 이하 파일만 올릴 수 있어요.`); continue; }
      const id = uid("doc");
      const doc: CareerDocument = { id, userId: d.userId, name: f.name, kind: guessKind(f.name), size: f.size, mime: f.type || "application/octet-stream", uploadedAt: new Date().toISOString(), status: "분석 중", inUse: true, simulated: false };
      update((dd) => ({ documents: [doc, ...dd.documents] }));
      try { await idbSet(`ss-file-${d.userId}-${id}`, f); } catch { /* 저장 실패 시 미리보기만 불가 */ }
      try {
        const text = /pdf|text|markdown/.test(f.type) || /\.(pdf|txt|md)$/i.test(f.name) ? await extractTextFromFile(f) : undefined;
        setTimeout(() => { setDoc(id, { status: text !== undefined ? "분석 완료" : "분석 완료", extractedText: text?.slice(0, 20000), simulated: text === undefined }); toast.success(`${f.name} 등록 완료`, { description: text !== undefined ? `본문 ${text.length.toLocaleString()}자를 브라우저에서 추출했어요.` : "이 형식은 본문 추출 대신 분석을 시뮬레이션했어요." }); }, 900);
      } catch { setDoc(id, { status: "추출 실패", simulated: true }); toast.error(`${f.name}: 본문 추출에 실패했어요.`); }
    }
  };
  const open = async (doc: CareerDocument) => {
    let url: string | undefined;
    try { const blob = await idbGet<Blob>(`ss-file-${d.userId}-${doc.id}`); if (blob) url = URL.createObjectURL(blob); } catch { /* ignore */ }
    setPreview({ doc, url });
  };
  const addLink = () => {
    const v = link.trim();
    if (!/^https?:\/\//.test(v)) { toast.error("http(s)로 시작하는 링크를 입력해 주세요."); return; }
    const kind: DocKind = /notion/.test(v) ? "Notion 링크" : /github/.test(v) ? "GitHub 링크" : "포트폴리오";
    update((dd) => ({ documents: [{ id: uid("doc"), userId: dd.userId, name: v, kind, size: 0, mime: "text/uri-list", uploadedAt: new Date().toISOString(), status: "링크", inUse: true, simulated: true, url: v }, ...dd.documents] }));
    setLink(""); toast.success("링크를 등록했어요.", { description: "외부 페이지 내용은 실제 API 연결 후 가져와요." });
  };
  return (
    <div>
      <CareerSteps current="documents" projectCount={d.projects.filter((p) => !p.archived).length} />
      <PageHeader title="자료 등록" desc="이력서·경력기술서·포트폴리오와 GitHub·Notion 링크를 올리고, 프로젝트로 만들어 지원서 근거로 써요." eyebrow={<Badge tone="success">파일은 이 브라우저에만 저장 · 외부 전송 없음</Badge>} />
      <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files); }} onClick={() => inputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
        className={cn("flex cursor-pointer flex-col items-center justify-center rounded-[16px] border-2 border-dashed px-6 py-12 text-center transition", drag ? "border-primary bg-primary-surface" : "border-border bg-surface hover:border-border-strong")}>
        <UploadCloud className={cn("size-10", drag ? "text-primary" : "text-muted")} />
        <div className="mt-3 text-[16px] font-semibold">파일을 끌어 놓거나 클릭해서 선택하세요</div>
        <div className="mt-1 text-[13px] text-muted">PDF · DOCX · TXT · MD · 이미지 (최대 20MB) · PDF와 텍스트는 본문을 추출해요</div>
        <input ref={inputRef} type="file" multiple className="hidden" accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg" onChange={(e) => e.target.files && handle(e.target.files)} />
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row"><div className="relative flex-1"><Link2 className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" /><Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Notion·GitHub·포트폴리오 링크" className="pl-9" onKeyDown={(e) => e.key === "Enter" && addLink()} /></div><Button variant="secondary" onClick={addLink}>링크 등록</Button></div>

      {d.documents.length > 0 && <p className="mt-6 mb-2 text-[12px] text-muted"><b className="font-semibold text-fg-2">AI가 읽기</b>를 켠 자료만 프로젝트 만들기와 내 프로필 &lsquo;자료에서 불러오기&rsquo;에 써요. 오래된 이력서처럼 쓰지 않을 자료는 꺼 두세요.</p>}
      <Card className={cn("overflow-x-auto", d.documents.length ? "" : "mt-6")}>
        {d.documents.length === 0 ? <Empty icon={<Sig mood="thinking" size={60} />} title="등록된 자료가 없어요." desc="경력기술서 하나만 있어도 적합도 분석이 훨씬 정확해져요." /> : (
          <table className="w-full min-w-[820px] text-[13px]">
            <thead><tr className="border-b border-border text-left text-[12px] text-muted">{["파일명", "자료 유형", "업로드 시간", "분석 상태", "크기", "AI가 읽기", ""].map((h) => <th key={h} title={h === "AI가 읽기" ? "켜 둔 자료만 프로젝트 만들기와 내 프로필 불러오기에 써요" : undefined} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
            <tbody>{d.documents.map((doc) => (
              <tr key={doc.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3"><div className="flex items-center gap-2.5">{DOC_ICON(doc)}<span className="max-w-[280px] truncate font-medium">{doc.name}</span>{doc.simulated && <SimBadge label="샘플" />}</div></td>
                <td className="px-4 py-3"><NativeSelect value={doc.kind} onChange={(e) => setDoc(doc.id, { kind: e.target.value as DocKind })} className="h-8 w-[130px] text-[12px]" aria-label="자료 유형">{[...KINDS, "Notion 링크", "GitHub 링크"].map((k) => <option key={k}>{k}</option>)}</NativeSelect></td>
                <td className="px-4 py-3 text-muted">{fmtDateTime(doc.uploadedAt)}</td>
                <td className="px-4 py-3"><Badge size="sm" tone={doc.status === "분석 완료" ? "success" : doc.status === "분석 중" ? "primary" : doc.status === "추출 실패" ? "error" : "neutral"}>{doc.status}</Badge>{doc.extractedText && <span className="ml-1.5 text-[11px] text-muted">{doc.extractedText.length.toLocaleString()}자</span>}</td>
                <td className="num px-4 py-3 text-muted">{size(doc.size)}</td>
                <td className="px-4 py-3"><Switch checked={doc.inUse} onCheckedChange={(v) => setDoc(doc.id, { inUse: v })} label="AI가 읽기" /></td>
                <td className="px-4 py-3"><div className="flex justify-end gap-1"><Button size="icon-sm" variant="ghost" onClick={() => (doc.url ? window.open(doc.url, "_blank", "noopener") : open(doc))} aria-label="미리보기"><Eye /></Button><Button size="icon-sm" variant="ghost" onClick={async () => { update((dd) => ({ documents: dd.documents.filter((x) => x.id !== doc.id) })); try { await idbDel(`ss-file-${d.userId}-${doc.id}`); } catch { /* ignore */ } toast("자료를 삭제했어요."); }} aria-label="삭제"><Trash2 /></Button></div></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </Card>
      <MakeProjects />
      <Callout tone="info" className="mt-4">‘샘플’ 표시 자료는 데모용으로 미리 등록된 가상 파일이라 원본 미리보기가 없어요. 직접 올린 파일은 IndexedDB에 저장되어 새로고침 후에도 미리볼 수 있어요.</Callout>

      <Dialog open={!!preview} onOpenChange={(o) => { if (!o) { if (preview?.url) URL.revokeObjectURL(preview.url); setPreview(null); } }}>
        {preview && <DialogContent title={preview.doc.name} desc={`${preview.doc.kind} · ${size(preview.doc.size)}`} size="xl">
          {preview.url && preview.doc.mime.startsWith("image") && <img src={preview.url} alt={preview.doc.name} className="mx-auto max-h-[60vh] rounded-[10px]" />}
          {preview.url && preview.doc.mime.includes("pdf") && <iframe src={preview.url} title="PDF 미리보기" className="h-[60vh] w-full rounded-[10px] border border-border" />}
          {preview.doc.extractedText ? <div className="mt-4"><div className="mb-1 text-[12px] font-semibold text-muted">추출된 본문</div><pre className="max-h-[40vh] overflow-auto rounded-[10px] bg-surface-2 p-4 font-sans text-[13px] whitespace-pre-wrap scroll-thin">{preview.doc.extractedText}</pre></div> : !preview.url && <div className="py-10 text-center text-[13px] text-muted">샘플 자료라 원본이 없어요. 직접 파일을 올리면 미리보기와 본문 추출을 확인할 수 있어요.</div>}
        </DialogContent>}
      </Dialog>
    </div>
  );
}
