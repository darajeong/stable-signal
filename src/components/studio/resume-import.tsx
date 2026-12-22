"use client";
/**
 * 내 자료에서 불러오기 (경력기술서).
 * - 자료 파일: MY 커리어에 올린 경력기술서·이력서 본문으로 문서 내용을 통째로 바꾼다 (이전 내용은 버전에 남는다)
 * - 프로젝트: 프로젝트 보관함에서 골라 Project Experience에 넣는다
 */
import * as React from "react";
import Link from "next/link";
import { Check, FileText, Search, Sparkles } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Badge, Input, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { blocksToHtml, type Block } from "@/features/resume";
import { inDocument, textToBlocks } from "@/features/resume-focus";
import { cn, fmtDateTime } from "@/lib/utils";
import type { CareerDocument, Project } from "@/types";

interface Props {
  tab: "file" | "project";
  documents: CareerDocument[];
  projects: Project[];
  blocks: Block[];
  /** 데모 샘플 경력기술서는 원본 파일이 없어, 가입할 때 등록된 경력으로 만든 원본 문서를 쓴다 */
  sampleHtml?: string;
  recommended: { id: string; reason: string }[];
  /** '이 공고의 핵심'에서 열었을 때 미리 고를 프로젝트 */
  preselect: string[];
  isMaster: boolean;
  docLabel: string;
  onClose: () => void;
  onFile: (html: string, name: string, alsoMaster: boolean) => void;
  onProjects: (ids: string[]) => void;
}

export function ResumeImport({ open, ...props }: Props & { open: boolean }) {
  return <Dialog open={open} onOpenChange={(o) => { if (!o) props.onClose(); }}>{open && <Body {...props} />}</Dialog>;
}

function Body({ tab: startTab, documents, projects, blocks, sampleHtml, recommended, preselect, isMaster, docLabel, onClose, onFile, onProjects }: Props) {
  const [tab, setTab] = React.useState(startTab);
  const [fileId, setFileId] = React.useState<string | null>(null);
  const [alsoMaster, setAlsoMaster] = React.useState(true);
  const [q, setQ] = React.useState("");
  const [picked, setPicked] = React.useState<string[]>(preselect);

  const files = documents.filter((f) => f.kind === "경력기술서" || f.kind === "이력서");
  const htmlOf = (f: CareerDocument) => f.extractedText?.trim() ? blocksToHtml(textToBlocks(f.extractedText)) : f.simulated && f.kind === "경력기술서" ? sampleHtml : undefined;
  const file = files.find((f) => f.id === fileId);
  const fileHtml = file && htmlOf(file);

  const query = q.trim().toLowerCase();
  const recOf = (id: string) => recommended.findIndex((r) => r.id === id);
  const order = (id: string) => { const n = recOf(id); return n < 0 ? 99 : n; };
  const list = projects.filter((p) => !p.archived && (!query || [p.name, p.org, p.role, p.outcome, ...p.tools].join(" ").toLowerCase().includes(query)))
    .sort((a, b) => Number(preselect.includes(b.id)) - Number(preselect.includes(a.id)) || Number(inDocument(blocks, a)) - Number(inDocument(blocks, b)) || order(a.id) - order(b.id));
  const mark = (on: boolean, round = false) => <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center border", round ? "rounded-full" : "rounded-[6px]", on ? "border-primary bg-primary text-primary-fg" : "border-border")}>{on && <Check className="size-3.5" />}</span>;
  const rowClass = (on: boolean) => cn("flex w-full items-start gap-3 rounded-[12px] border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-55", on ? "border-primary bg-primary-surface/60" : "border-border enabled:hover:bg-surface-2/60");

  return (
    <DialogContent title="내 자료에서 불러오기" desc="MY 커리어에 올린 파일이나 등록한 프로젝트를 이 경력기술서로 가져와요." size="lg"
      footer={<div className="flex w-full flex-wrap items-center gap-2">
        <Link href="/career/experience" className="mr-auto text-[13px] font-medium text-primary underline-offset-2 hover:underline">MY 커리어에서 자료 추가</Link>
        <Button variant="ghost" size="sm" onClick={onClose}>취소</Button>
        {tab === "file"
          ? <Button size="sm" disabled={!fileHtml} onClick={() => { if (file && fileHtml) onFile(fileHtml, file.name, !isMaster && alsoMaster); }}>이 파일로 바꾸기</Button>
          : <Button size="sm" disabled={!picked.length} onClick={() => onProjects(picked)}>{picked.length ? `${picked.length}개 문서에 추가` : "프로젝트를 골라 주세요"}</Button>}
      </div>}>
      <Segmented value={tab} onChange={setTab} options={[{ value: "file", label: "자료 파일" }, { value: "project", label: "프로젝트" }]} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
      {tab === "file" ? (
        <div className="mt-4 space-y-3">
          <p className="text-[13px] text-fg-2">고른 파일의 내용으로 <b className="font-semibold">{docLabel}</b> 문서를 통째로 바꿔요. 지금 내용은 &lsquo;버전&rsquo;에 남아서 되돌릴 수 있어요.</p>
          {files.length === 0 && <p className="rounded-[12px] bg-surface-2 p-4 text-[13px] text-muted">올린 경력기술서나 이력서가 없어요. MY 커리어에서 파일을 올리면 여기에 보여요.</p>}
          <ul className="space-y-2">
            {files.map((f) => {
              const usable = !!htmlOf(f), on = f.id === fileId;
              return (
                <li key={f.id}><button type="button" disabled={!usable} aria-pressed={on} onClick={() => setFileId(f.id)} className={rowClass(on)}>
                  {mark(on, true)}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5"><FileText className="size-4 text-muted" /><span className="text-[14px] font-semibold break-all">{f.name}</span><Badge size="sm" tone="outline">{f.kind}</Badge></span>
                    <span className="mt-0.5 block text-[12px] text-muted">{fmtDateTime(f.uploadedAt)} · {f.extractedText?.trim() ? `읽은 본문 ${f.extractedText.length.toLocaleString()}자` : usable ? "데모용 샘플 · 등록된 경력으로 만든 원본 문서를 불러와요" : f.simulated ? "데모용 샘플이라 불러올 본문이 없어요" : "본문을 읽지 못한 파일이에요"}</span>
                  </span>
                </button></li>
              );
            })}
          </ul>
          {!isMaster && files.length > 0 && (
            <label className="flex cursor-pointer items-center gap-2 text-[13px]"><input type="checkbox" checked={alsoMaster} onChange={(e) => setAlsoMaster(e.target.checked)} className="size-4 accent-[var(--primary)]" />기본 경력기술서도 이 내용으로 바꾸기 <span className="text-muted">(다음 공고부터 이 내용에서 시작해요)</span></label>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="relative"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="프로젝트 이름·회사·도구로 찾기" className="pl-9" aria-label="프로젝트 찾기" /></div>
          {list.length === 0 && <p className="text-[13px] text-muted">{query ? "찾는 프로젝트가 없어요." : "등록한 프로젝트가 없어요."}</p>}
          <ul className="space-y-2">
            {list.map((p) => {
              const already = inDocument(blocks, p), on = picked.includes(p.id), rec = recOf(p.id);
              return (
                <li key={p.id}><button type="button" disabled={already} aria-pressed={on} onClick={() => setPicked((xs) => (xs.includes(p.id) ? xs.filter((x) => x !== p.id) : [...xs, p.id]))} className={rowClass(on)}>
                  {mark(on)}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5"><span className="text-[14px] font-semibold">{p.name}</span>{already && <Badge size="sm" tone="neutral">문서에 있음</Badge>}{!already && rec >= 0 && <Badge size="sm" tone="primary"><Sparkles />AI 추천 {rec + 1}</Badge>}</span>
                    <span className="mt-0.5 block text-[12px] text-muted">{p.org} · {p.period.start}~{p.period.end}{p.role ? ` · ${p.role}` : ""}</span>
                    <span className="mt-1 block text-[13px] text-fg-2">{p.quantitative.join(" / ") || p.outcome}</span>
                  </span>
                </button></li>
              );
            })}
          </ul>
        </div>
      )}
    </DialogContent>
  );
}
