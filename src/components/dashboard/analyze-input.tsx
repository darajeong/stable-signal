"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FileUp, Link2, Sparkles, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/primitives";
import { SAMPLE_JDS, JOBS, jobToText } from "@/mocks/jobs";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { extractTextFromFile } from "@/lib/file-extract";

export const ANALYZE_KEY = "ss-analyze-input";

/** 채용공고 URL / JD 입력 → /jobs/analyze 로 전달 */
export function AnalyzeInput({ variant = "hero", className }: { variant?: "hero" | "bar"; className?: string }) {
  const router = useRouter();
  const [value, setValue] = React.useState("");
  const [segment, setSegment] = React.useState<"경력" | "신입">("경력");
  const [busy, setBusy] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const isUrl = /^https?:\/\//.test(value.trim());

  const submit = (text = value, jobId?: string) => {
    if (!text.trim() && !jobId) { toast("채용공고 URL 또는 JD를 입력해 주세요.", { description: "예시 공고로 바로 체험할 수도 있어요." }); return; }
    sessionStorage.setItem(ANALYZE_KEY, JSON.stringify({ text, jobId, segment, url: /^https?:\/\//.test(text.trim()) ? text.trim() : undefined }));
    router.push(`/jobs/analyze?${jobId ? `job=${jobId}&` : ""}t=${Date.now()}`);
  };

  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const t = await extractTextFromFile(f);
      setValue(t.slice(0, 6000));
      toast.success(`${f.name}에서 텍스트를 추출했어요.`, { description: "브라우저 안에서만 처리했고 외부로 전송하지 않았어요." });
    } catch {
      toast.error("텍스트를 추출하지 못했어요.", { description: "JD 내용을 직접 붙여넣어 주세요." });
    } finally { setBusy(false); }
  };

  if (variant === "bar") {
    return (
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className={cn("flex flex-col gap-2 rounded-[14px] border border-border bg-surface p-2 sm:flex-row sm:items-center", className)}>
        <div className="flex flex-1 items-center gap-2 px-2">
          {isUrl ? <Link2 className="size-[18px] text-primary" /> : <Sparkles className="size-[18px] text-primary" />}
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="채용공고 URL 또는 JD를 붙여넣어 바로 분석해 보세요." className="h-10 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted" aria-label="채용공고 입력" />
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => submit(jobToText(JOBS.find((j) => j.id === "lg-tvod")!), "lg-tvod")} className="h-9 rounded-[9px] px-3 text-[13px] text-muted hover:bg-surface-2 hover:text-fg">예시 공고</button>
          <Button type="submit" size="sm">분석하기<ArrowRight /></Button>
        </div>
      </form>
    );
  }

  return (
    <div className={cn("w-full", className)}>
      <div className="rounded-[18px] border border-border bg-surface p-2 shadow-[var(--shadow-md)] focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-[var(--ring)]">
        <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={3} placeholder="채용공고 URL 또는 JD를 입력해 주세요." className="w-full resize-none bg-transparent px-4 pt-3 text-[16px] leading-relaxed outline-none placeholder:text-muted" aria-label="채용공고 URL 또는 JD"
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(); }} />
        <div className="flex flex-wrap items-center gap-2 px-2 pt-1 pb-1">
          <span className="inline-flex items-center gap-1 rounded-[8px] bg-surface-2 px-2 py-1 text-[12px] text-fg-2">{isUrl ? <><Link2 className="size-3.5" />URL</> : <><Type className="size-3.5" />텍스트</>}</span>
          <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 rounded-[8px] px-2 py-1 text-[12px] text-fg-2 hover:bg-surface-2" disabled={busy}><FileUp className="size-3.5" />{busy ? "추출 중…" : "PDF 첨부"}</button>
          <input ref={fileRef} type="file" accept=".pdf,.txt,.md" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          <button type="button" onClick={() => { const j = JOBS.find((x) => x.id === "lg-tvod")!; setValue(jobToText(j)); }} className="rounded-[8px] px-2 py-1 text-[12px] text-fg-2 hover:bg-surface-2">예시 공고 불러오기</button>
          <div className="ml-auto flex items-center gap-2">
            <Segmented size="sm" value={segment} onChange={setSegment} options={[{ value: "신입", label: "신입" }, { value: "경력", label: "경력" }]} />
            <Button onClick={() => submit()} size="md" className="px-5">무료로 분석하기<ArrowRight /></Button>
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {SAMPLE_JDS.map((s) => (
          <button key={s.jobId} onClick={() => submit(jobToText(JOBS.find((j) => j.id === s.jobId)!), s.jobId)} className="h-8 rounded-full border border-border bg-surface px-3 text-[13px] text-fg-2 transition hover:border-primary hover:text-primary">{s.label}</button>
        ))}
      </div>
      <p className="mt-3 text-center text-[12px] text-muted">추천 예시 공고는 실제 기업명을 사용한 <b className="font-medium text-fg-2">가상 채용공고</b>입니다. 실제 채용 정보가 아닙니다.</p>
    </div>
  );
}
