"use client";
/**
 * 내 프로필 › 나에 대한 정보 › [자료에서 불러오기] 모달.
 * 1) 어떤 자료에서 불러올지 고른다 (등록한 자료 전체 / 자료 하나 / 새 파일 올리기)
 * 2) 그 자료(본문·자격증 파일 이름·그 자료로 만든 프로젝트)에서 찾은 정보를 칸별로 보여 준다
 * 3) 추가할 것만 체크해서 넣는다. 지금 값과 같으면 '같음'으로 두고, 다르면 기본은 체크하지 않는다.
 * 넣은 값은 폼에만 들어가고, 화면의 [저장]을 눌러야 프로필에 반영된다. 자료를 올린다고 몰래 채우지 않는다.
 */
import * as React from "react";
import { set as idbSet } from "idb-keyval";
import { Check, FileText, FolderKanban, Loader2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import type { CareerDocument, CareerProfile } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { checkFacts, FACT_LABEL, findProfileFacts, sameTag, TAG_FACTS, type FactKey, type TagFact } from "@/features/profile-facts";
import { canonical, certLabel, CERTIFICATES, SKILLS } from "@/mocks/catalog";
import { extractTextFromFile, guessKind } from "@/lib/file-extract";
import { cn, uid } from "@/lib/utils";

type Facts = Pick<CareerProfile, FactKey>;
export type FactsPatch = Partial<Facts>;

/** 목록에 있는 이름이면 정식 이름으로 (기술 'pandas' → 'Python (pandas)', 자격증 'ADsP' → 'ADsP(데이터분석 준전문가)') */
const tidy = (k: TagFact, v: string) => (k === "skills" ? canonical(SKILLS, v) : k === "certificates" ? canonical(CERTIFICATES, v, certLabel) : null) ?? v;

export function ImportFactsDialog({ open, onOpenChange, current, onApply }: { open: boolean; onOpenChange: (o: boolean) => void; current: Facts; onApply: (patch: FactsPatch, count: number) => void }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  // 'AI가 읽기'를 켠 자료만
  const docs = React.useMemo(() => d.documents.filter((x) => x.inUse && x.status !== "분석 중" && x.status !== "추출 실패"), [d.documents]);
  const [source, setSource] = React.useState<string>("all");
  const [uploading, setUploading] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const finds = React.useMemo(() => {
    if (source === "all") return findProfileFacts(docs, d.projects.filter((p) => !p.evidence.length || p.evidence.some((e) => docs.some((x) => x.id === e) || !d.documents.some((x) => x.id === e))));
    const doc = docs.find((x) => x.id === source);
    return findProfileFacts(doc ? [doc] : [], d.projects.filter((p) => p.evidence.includes(source)));
  }, [source, docs, d.projects, d.documents]);

  // 칸별 후보: 단일 칸은 값 하나, 태그 칸은 아직 없는 값들 (정식 이름으로 정리)
  const rows = React.useMemo(() => {
    const checks = checkFacts(current, finds);
    return checks.map((c) => {
      if ((TAG_FACTS as readonly string[]).includes(c.key)) {
        const k = c.key as TagFact;
        const cur = current[k] ?? [];
        const seen = new Set<string>();
        const fresh = (c.extra ?? []).map((x) => ({ value: tidy(k, x.value), sources: x.sources }))
          .filter((x) => !cur.some((v) => sameTag(v, x.value)) && !seen.has(x.value) && seen.add(x.value));
        return { key: c.key, tag: true as const, fresh, already: Object.keys(c.confirmed ?? {}).length };
      }
      return { key: c.key, tag: false as const, state: c.state, found: c.found };
    });
  }, [current, finds]);

  // 체크 상태: 'key' 또는 'key:value'. 기본값 — 새 태그·빈 칸은 체크, 지금 값과 다른 칸은 체크 안 함. 자료를 바꾸면 처음부터
  const defaults = React.useMemo(() => {
    const next: Record<string, boolean> = {};
    for (const r of rows) {
      if (r.tag) r.fresh.forEach((x) => { next[`${r.key}:${x.value}`] = true; });
      else if (r.found && r.state !== "same") next[r.key] = r.state === "found";
    }
    return next;
  }, [rows]);
  const [changed, setChanged] = React.useState<Record<string, boolean>>({});
  const picked = { ...defaults, ...Object.fromEntries(Object.entries(changed).filter(([k]) => k in defaults)) };
  const setPicked = (fn: (p: Record<string, boolean>) => Record<string, boolean>) => setChanged((c) => ({ ...c, ...fn({}) }));
  const pickSource = (id: string) => { setSource(id); setChanged({}); };
  const count = Object.values(picked).filter(Boolean).length;
  const nothing = rows.every((r) => (r.tag ? !r.fresh.length : !r.found || r.state === "same"));

  const apply = () => {
    const patch: FactsPatch = {};
    for (const r of rows) {
      if (r.tag) {
        const add = r.fresh.filter((x) => picked[`${r.key}:${x.value}`]).map((x) => x.value);
        if (add.length) (patch as Record<string, string[]>)[r.key] = [...(current[r.key as TagFact] ?? []), ...add];
      } else if (r.found && picked[r.key]) (patch as Record<string, unknown>)[r.key] = r.found.value;
    }
    onApply(patch, count);
    onOpenChange(false);
  };

  const upload = async (f: File) => {
    if (f.size > 20e6) { toast.error("20MB 이하 파일만 올릴 수 있어요."); return; }
    setUploading(true);
    const id = uid("doc");
    try {
      const text = /pdf|text|markdown/.test(f.type) || /\.(pdf|txt|md)$/i.test(f.name) ? await extractTextFromFile(f) : undefined;
      const doc: CareerDocument = { id, userId: d.userId, name: f.name, kind: guessKind(f.name), size: f.size, mime: f.type || "application/octet-stream", uploadedAt: new Date().toISOString(), status: "분석 완료", inUse: true, simulated: text === undefined, extractedText: text?.slice(0, 20000) };
      update((dd) => ({ documents: [doc, ...dd.documents] }));
      try { await idbSet(`ss-file-${d.userId}-${id}`, f); } catch { /* 미리보기만 안 될 뿐 */ }
      pickSource(id);
      toast.success(`${f.name}을(를) 자료 등록에도 올렸어요.`, { description: text === undefined ? "이 형식은 본문을 읽지 못해 파일 이름으로만 찾아요. PDF·TXT면 더 많이 찾아요." : `본문 ${text.length.toLocaleString()}자를 읽었어요.` });
    } catch { toast.error("파일을 읽지 못했어요."); }
    finally { setUploading(false); }
  };

  const opt = (id: string, title: React.ReactNode, sub: string, icon: React.ReactNode) => (
    <label key={id} className={cn("flex cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2 text-[13px] transition", source === id ? "border-primary bg-primary-surface/50" : "border-border hover:border-border-strong")}>
      <input type="radio" name="import-source" className="accent-[var(--primary)]" checked={source === id} onChange={() => pickSource(id)} />
      {icon}<span className="min-w-0 flex-1 truncate font-medium">{title}</span><span className="shrink-0 text-[11.5px] text-muted">{sub}</span>
    </label>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="자료에서 불러오기" desc="고른 자료에서 찾은 정보 중 넣을 것만 체크하세요. 넣은 뒤 [저장]을 눌러야 반영돼요." size="lg"
        footer={<><Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>취소</Button><Button size="sm" onClick={apply} disabled={!count}>{count ? `선택한 ${count}개 넣기` : "넣을 항목을 골라 주세요"}</Button></>}>
        <div className="space-y-5">
          <section>
            <div className="mb-2 text-[13px] font-semibold">어떤 자료에서 불러올까요?</div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {opt("all", "등록한 자료 전체", `자료 ${docs.length} · 프로젝트 ${d.projects.filter((p) => !p.archived).length}`, <FolderKanban className="size-4 shrink-0 text-primary" />)}
              {docs.map((x) => opt(x.id, x.name, x.extractedText ? "본문 읽음" : x.kind, <FileText className="size-4 shrink-0 text-muted" />))}
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="flex items-center gap-2.5 rounded-[10px] border border-dashed border-border px-3 py-2 text-[13px] text-fg-2 transition hover:border-primary hover:text-primary">
                {uploading ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />}새 파일 올리기<span className="ml-auto text-[11.5px] text-muted">PDF · TXT · DOCX</span>
              </button>
              <input ref={fileRef} type="file" hidden accept=".pdf,.txt,.md,.doc,.docx,.png,.jpg" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <div className="text-[13px] font-semibold">찾은 정보</div>
              <span className="text-[11.5px] text-muted">본문 {finds.scanned.withText}개 · 프로젝트 {finds.scanned.projects}개에서 찾았어요</span>
            </div>
            {nothing ? (
              <p className="rounded-[10px] bg-surface-2 px-4 py-6 text-center text-[13px] text-fg-2">새로 넣을 정보가 없어요. 지금 프로필과 같거나, 이 자료에서는 찾지 못했어요.<br /><span className="text-muted">본문을 읽을 수 있는 PDF·TXT 경력기술서를 올리면 더 많이 찾아요.</span></p>
            ) : (
              <ul className="divide-y divide-border rounded-[12px] border border-border">
                {rows.map((r) => {
                  if (r.tag) {
                    if (!r.fresh.length && !r.already) return null;
                    return (
                      <li key={r.key} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start">
                        <div className="w-24 shrink-0 pt-1 text-[12.5px] font-semibold text-fg-2">{FACT_LABEL[r.key]}</div>
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                          {r.fresh.map((x) => {
                            const k = `${r.key}:${x.value}`;
                            return (
                              <label key={k} title={`출처: ${x.sources.join(", ")}`} className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] transition", picked[k] ? "border-primary bg-primary-surface text-primary" : "border-border text-fg-2")}>
                                <input type="checkbox" className="sr-only" checked={!!picked[k]} onChange={(e) => setPicked((p) => ({ ...p, [k]: e.target.checked }))} />
                                <span className={cn("flex size-3.5 items-center justify-center rounded-[4px] border", picked[k] ? "border-primary bg-primary text-white" : "border-border-strong")}>{picked[k] && <Check className="size-2.5" />}</span>
                                {x.value}
                              </label>
                            );
                          })}
                          {r.already > 0 && <span className="text-[11.5px] text-muted">이미 있음 {r.already}개</span>}
                        </div>
                      </li>
                    );
                  }
                  if (!r.found) return null;
                  const shown = r.key === "totalYears" ? `${r.found.value}년${r.found.note ? " 이상" : ""}` : String(r.found.value);
                  const cur = current[r.key];
                  const curShown = r.key === "totalYears" ? (cur ? `${cur}년` : "") : String(cur ?? "");
                  return (
                    <li key={r.key} className="flex items-center gap-2 px-4 py-3">
                      <div className="w-24 shrink-0 text-[12.5px] font-semibold text-fg-2">{FACT_LABEL[r.key]}</div>
                      <label className={cn("flex min-w-0 flex-1 items-center gap-2 text-[13px]", r.state === "same" ? "text-fg-2" : "cursor-pointer")}>
                        {r.state !== "same" && <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={!!picked[r.key]} onChange={(e) => setPicked((p) => ({ ...p, [r.key]: e.target.checked }))} />}
                        <span className="truncate font-medium">{shown}</span>
                      </label>
                      <span className={cn("shrink-0 text-[11.5px]", r.state === "same" ? "text-success" : r.state === "differs" ? "text-warning" : "text-muted")}>
                        {r.state === "same" ? "지금 값과 같음" : r.state === "differs" ? `지금: ${curShown}` : "지금 비어 있음"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {finds.totalYears?.note && <p className="mt-2 text-[11.5px] text-muted">총 경력은 본문에 적힌 값이 없어서 프로젝트 기간으로 계산한 최소 경력이에요.</p>}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
