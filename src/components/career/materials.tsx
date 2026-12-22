"use client";
/**
 * 내 경험 위쪽 '재료' 칸: 파일·링크 올리기 + 올린 자료 목록(접기).
 * 올리면 바로 AI가 읽고 프로젝트를 만든다 (useIngest). 만들기 버튼은 없다.
 * 자료를 빼면 이 자료에서 만든 프로젝트도 뺄지 묻는다.
 */
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { get as idbGet } from "idb-keyval";
import { ChevronDown, Eye, FileText, GitBranch as Github, Image as ImageIcon, Link2, Loader2, NotebookPen, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import type { CareerDocument, DocKind } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Input, NativeSelect, SimBadge } from "@/components/ui/primitives";
import { Switch } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { useIngest } from "@/components/career/use-ingest";
import { cn, fmtDateTime } from "@/lib/utils";
import { toast } from "sonner";

const KINDS: DocKind[] = ["이력서", "경력기술서", "자기소개서", "포트폴리오", "프로젝트 기획서", "자격증", "교육 자료", "Notion 링크", "GitHub 링크"];
const size = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)}MB` : b ? `${Math.round(b / 1e3)}KB` : "-");
const icon = (doc: CareerDocument) => doc.kind === "GitHub 링크" ? <Github className="size-4 text-muted" /> : doc.kind === "Notion 링크" ? <NotebookPen className="size-4 text-muted" /> : doc.mime.startsWith("image") ? <ImageIcon className="size-4 text-muted" /> : <FileText className="size-4 text-muted" />;

export function Materials() {
  const { d } = useUserData();
  const focusDoc = useSearchParams().get("doc");
  const update = useData((s) => s.update);
  const { uploadFiles, addLink, removeDoc, reread, toggleUse } = useIngest();
  const [drag, setDrag] = React.useState(false);
  const [link, setLink] = React.useState("");
  const [openList, setOpenList] = React.useState(!!focusDoc);
  React.useEffect(() => { if (focusDoc) setOpenList(true); }, [focusDoc]);
  const [preview, setPreview] = React.useState<{ doc: CareerDocument; url?: string } | null>(null);
  const [removing, setRemoving] = React.useState<CareerDocument | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const reading = d.documents.filter((x) => x.status === "분석 중");
  const madeFrom = (id: string) => d.projects.filter((p) => p.evidence.includes(id) && !p.archived).length;
  const setDoc = (id: string, patch: Partial<CareerDocument>) => update((dd) => ({ documents: dd.documents.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));

  const open = async (doc: CareerDocument) => {
    if (doc.url) { window.open(doc.url, "_blank", "noopener"); return; }
    let url: string | undefined;
    try { const blob = await idbGet<Blob>(`ss-file-${d.userId}-${doc.id}`); if (blob) url = URL.createObjectURL(blob); } catch { /* ignore */ }
    setPreview({ doc, url });
  };
  const doRemove = async (withProjects: boolean) => {
    if (!removing) return;
    const n = madeFrom(removing.id);
    await removeDoc(removing, withProjects);
    toast(withProjects && n ? `자료를 지우고 프로젝트 ${n}개를 '적용 안 함'으로 뺐어요.` : "자료를 지웠어요.", { description: withProjects && n ? "프로젝트는 지우지 않았어요. 아래 '적용 안 한 프로젝트 보기'에서 다시 적용할 수 있어요." : undefined });
    setRemoving(null);
  };

  return (
    <section id="career-materials" aria-label="자료 올리기" className="scroll-mt-24">
      <div className="grid gap-2 md:grid-cols-[1fr_340px]">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); uploadFiles(e.dataTransfer.files); }}
          onClick={() => inputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
          className={cn("flex cursor-pointer items-center gap-4 rounded-[14px] border-2 border-dashed px-5 py-5 transition", drag ? "border-primary bg-primary-surface" : "border-border bg-surface hover:border-border-strong")}>
          <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-[12px]", drag ? "bg-primary text-white" : "bg-primary-surface text-primary")}><UploadCloud className="size-5" /></span>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold">경력기술서·이력서·포트폴리오를 끌어 놓거나 클릭하세요</div>
            <div className="mt-0.5 text-[12.5px] text-muted">PDF·TXT·MD의 본문을 AI가 읽고 초안을 만들어요. Word·이미지는 원본만 보관해요.</div>
          </div>
          <input ref={inputRef} type="file" multiple className="hidden" accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg" onChange={(e) => { if (e.target.files) uploadFiles(e.target.files); e.target.value = ""; }} />
        </div>
        <div className="flex flex-col justify-center gap-2 rounded-[14px] border border-border bg-surface px-4 py-3">
          <div className="flex gap-2">
            <div className="relative flex-1"><Link2 className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" /><Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="GitHub·Notion·포트폴리오 링크" className="h-9 pl-9" onKeyDown={(e) => { if (e.key === "Enter" && addLink(link)) setLink(""); }} aria-label="링크" /></div>
            <Button variant="secondary" size="sm" onClick={() => { if (addLink(link)) setLink(""); }}>추가</Button>
          </div>
          <Link href="/career/notion" className="text-[12px] text-muted underline-offset-2 hover:text-fg hover:underline">로컬에서 가져온 내 노션 자료 보기 →</Link>
        </div>
      </div>

      <p className="mt-2 text-xs text-muted">첨부 원본은 이 브라우저의 파일 저장소에, 추출한 본문과 초안은 현재 프로필에 저장돼요. 링크는 주소만 등록돼요. AI가 읽을 때는 본문을 서버와 OpenAI로 보내요(전화번호·이메일·주민등록번호는 가리고, 서버에는 저장하지 않아요).</p>

      {reading.length > 0 && (
        <div className="mt-2 flex items-center gap-2 rounded-[10px] bg-primary-surface/50 px-3 py-2 text-[13px] text-primary" aria-live="polite">
          <Loader2 className="size-4 animate-spin" />{reading.map((x) => x.name).join(", ")} 읽는 중… 프로젝트를 찾고 있어요
        </div>
      )}

      <div className="mt-2 rounded-[12px] border border-border bg-surface">
        <button type="button" onClick={() => setOpenList((v) => !v)} aria-expanded={openList} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px]">
          <ChevronDown className={cn("size-4 text-muted transition", openList && "rotate-180")} />
          <span className="font-semibold">올린 자료 {d.documents.length}개</span>{d.documents.some((x) => !x.inUse) && <span className="text-[12px] text-muted">· 사용 {d.documents.filter((x) => x.inUse).length}</span>}
          <span className="truncate text-muted">{d.documents.slice(0, 3).map((x) => x.name).join(" · ")}{d.documents.length > 3 ? " …" : ""}</span>
        </button>
        {openList && (
          d.documents.length === 0 ? <p className="border-t border-border px-4 py-5 text-center text-[13px] text-muted">아직 올린 자료가 없어요. 경력기술서 하나면 충분해요.</p> : (
            <div className="overflow-x-auto border-t border-border">
              <p className="px-4 pt-2.5 text-[12px] text-muted"><b className="font-semibold text-fg-2">지원서 사용</b>을 끄면 그 자료에서 만든 프로젝트는 &lsquo;적용 안 함&rsquo;으로 빠지고, 내 프로필 불러오기·추천 직무에도 쓰지 않아요. 다시 켜면 돌아와요.</p>
              <table className="w-full min-w-[760px] text-[13px]">
                <thead><tr className="border-b border-border text-left text-[12px] text-muted">{["파일명", "자료 유형", "업로드 시간", "분석 상태", "크기", "지원서 사용", ""].map((h) => <th key={h} title={h === "지원서 사용" ? "끄면 이 자료에서 만든 프로젝트를 '적용 안 함'으로 빼고, 불러오기·추천에도 쓰지 않아요" : undefined} className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
                <tbody>{d.documents.map((doc) => (
                  <tr key={doc.id} className={cn("border-b border-border last:border-0", !doc.inUse && "text-muted", focusDoc === doc.id && "bg-primary-surface/30")}>
                    <td className="px-4 py-2.5"><div className={cn("flex items-center gap-2", !doc.inUse && "opacity-60")}>{icon(doc)}<span className="max-w-[260px] truncate font-medium">{doc.name}</span>{doc.status === "링크" ? <Badge size="sm" tone="outline">주소만 저장</Badge> : doc.simulated ? <SimBadge label="샘플" /> : <Badge size="sm" tone="outline">로컬 파일</Badge>}</div>
                      {doc.inUse && doc.kind !== "자격증" && <div className="mt-0.5 pl-6 text-[11.5px] text-muted">프로젝트 {madeFrom(doc.id)}개 만듦</div>}</td>
                    <td className="px-4 py-2.5"><NativeSelect value={doc.kind} onChange={(e) => setDoc(doc.id, { kind: e.target.value as DocKind })} className="h-8 w-[130px] text-[12px]" aria-label="자료 유형">{KINDS.map((k) => <option key={k}>{k}</option>)}</NativeSelect></td>
                    <td className="px-4 py-2.5 text-muted">{fmtDateTime(doc.uploadedAt)}</td>
                    <td className="px-4 py-2.5"><Badge size="sm" tone={doc.status === "분석 중" ? "primary" : doc.status === "추출 실패" ? "error" : doc.status === "분석 완료" ? "success" : "neutral"}>{doc.status}</Badge>{doc.extractedText && <span className="ml-1.5 text-[11px] text-muted">본문 {doc.extractedText.length.toLocaleString()}자</span>}</td>
                    <td className="num px-4 py-2.5 text-muted">{size(doc.size)}</td>
                    <td className="px-4 py-2.5"><Switch checked={doc.inUse} onCheckedChange={(v) => toggleUse(doc, v)} label={`${doc.name} 지원서 사용`} /></td>
                    <td className="px-4 py-2.5"><div className="flex justify-end gap-1">
                      <Button size="icon-sm" variant="ghost" onClick={() => open(doc)} aria-label={`${doc.name} 보기`} title="보기"><Eye /></Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => reread(doc)} aria-label={`${doc.name} 다시 읽기`} title="다시 읽기 (빠진 프로젝트만 더 만들어요)" disabled={!doc.inUse || !doc.extractedText?.trim()}><RefreshCw /></Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => setRemoving(doc)} aria-label={`${doc.name} 빼기`} title="빼기"><Trash2 /></Button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )
        )}
      </div>

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        {removing && (
          <DialogContent title="자료 빼기" desc={removing.name} size="sm"
            footer={madeFrom(removing.id) ? <><Button variant="secondary" size="sm" onClick={() => doRemove(false)}>자료만 지우기</Button><Button size="sm" variant="danger" onClick={() => doRemove(true)}>프로젝트도 빼기</Button></> : <><Button variant="secondary" size="sm" onClick={() => setRemoving(null)}>취소</Button><Button size="sm" variant="danger" onClick={() => doRemove(false)}>지우기</Button></>}>
            <p className="text-[14px] text-fg-2">{madeFrom(removing.id)
              ? <>이 자료에서 만든 프로젝트 <b className="font-semibold text-fg">{madeFrom(removing.id)}개</b>도 뺄까요? 빼도 지우지는 않고 &lsquo;적용 안 함&rsquo;으로 보관해요.</>
              : "이 자료를 지울까요? 이 자료에서 만든 프로젝트는 없어요."}</p>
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
