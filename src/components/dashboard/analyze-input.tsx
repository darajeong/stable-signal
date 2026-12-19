"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUp, CloudDownload, FileUp, FileText, Link2, Link2Off, Mic, Plus, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/primitives";
import { SAMPLE_JDS } from "@/mocks/jobs";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { extractTextFromFile } from "@/lib/file-extract";
import { parseJobUrl, type ImportedJob } from "@/features/job-import/parse";
import { useSpeechInput } from "@/hooks/use-speech-input";

export const ANALYZE_KEY = "ss-analyze-input";

/** 불러온 실제 공고의 출처. 분석 화면에 "실제 공고 · Greenhouse"로 표시한다. */
export type ImportSource = Pick<ImportedJob, "source" | "url" | "company">;

export function isUrlOnly(text: string) {
  return text.trim().split(/\s+/).every((word) => /^(?:https?:\/\/|www\.)/i.test(word));
}
/** hero: 공고 분석·검색 화면 / landing: 첫 화면(신입·경력, 예시 칩 없음, + 첨부와 마이크) / bar: 대시보드 */
export function AnalyzeInput({ variant = "hero", className }: { variant?: "hero" | "bar" | "landing"; className?: string }) {
  const router = useRouter();
  const [value, setValue] = React.useState("");
  const [segment, setSegment] = React.useState<"경력" | "신입">("경력");
  const [busy, setBusy] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const hintId = React.useId();
  const [source, setSource] = React.useState<ImportSource | null>(null);
  const urlOnly = isUrlOnly(value);
  const importable = urlOnly && !/\s/.test(value.trim()) && !!parseJobUrl(value);
  const compact = variant === "bar";
  const landing = variant === "landing";
  const speech = useSpeechInput((t) => { setValue(t); setSource(null); });

  const submit = (jobId?: string) => {
    if (busy || (!jobId && (urlOnly || !value.trim()))) return;
    const input = jobId ? { jobId, segment } : { text: value, segment, source: source ?? undefined };
    sessionStorage.setItem(ANALYZE_KEY, JSON.stringify(input));
    router.push(`/jobs/analyze?${jobId ? `job=${jobId}&` : ""}t=${Date.now()}`);
  };

  const onImport = async () => {
    if (busy || !importable) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/job-import?url=${encodeURIComponent(value.trim())}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.detail ?? "공고를 불러오지 못했어요.", { description: "링크를 열어 공고 본문을 복사해 붙여넣어 주세요." });
        return;
      }
      const job = data as ImportedJob;
      setValue(job.text);
      setSource({ source: job.source, url: job.url, company: job.company });
      toast.success(`${job.company} · ${job.title}`, { description: `${job.source} 공개 API에서 실제 공고를 불러왔어요. 확인 후 분석을 눌러 주세요.` });
    } catch {
      toast.error("공고를 불러오지 못했어요.", { description: "링크를 열어 공고 본문을 복사해 붙여넣어 주세요." });
    } finally { setBusy(false); }
  };

  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const text = (await extractTextFromFile(f)).trim();
      if (!text) {
        toast.error("파일에서 글자를 찾지 못했어요. 공고 본문을 직접 붙여넣어 주세요.");
        return;
      }
      setValue(text);
      setSource(null);
      toast.success(`${f.name}에서 텍스트를 추출했어요.`, { description: "브라우저 안에서만 처리했고 외부로 전송하지 않았어요." });
    } catch {
      toast.error("텍스트를 추출하지 못했어요.", { description: "공고 본문을 직접 붙여넣어 주세요." });
    } finally { setBusy(false); }
  };

  return (
    <div className={cn("w-full", className)}>
      <div className={cn(
        "rounded-[18px] border bg-surface p-3 focus-within:ring-4 focus-within:ring-[var(--ring)]",
        urlOnly && !importable ? "border-warning" : "border-border focus-within:border-primary/50",
        !compact && "shadow-[var(--shadow-md)]",
      )}>
        <p id={hintId} aria-live="polite" className={cn("flex items-start gap-1.5 px-2 py-1 text-[13px]", importable || source ? "text-primary" : urlOnly ? "text-warning" : "text-fg-2")}>
          {importable || source ? <Link2 className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Link2Off className="mt-0.5 size-4 shrink-0" aria-hidden />}
          {source
            ? `${source.source} 공개 API에서 불러온 실제 공고예요. 내용을 확인하고 분석해 주세요.`
            : importable
              ? landing ? "Greenhouse·Lever 채용 페이지예요. 오른쪽 불러오기 버튼을 누르면 본문을 가져와요." : "Greenhouse·Lever 채용 페이지예요. '공고 불러오기'를 누르면 본문을 가져와요."
              : urlOnly
                ? "이 사이트는 아직 URL로 불러올 수 없어요. 링크를 열어 공고 본문을 복사해 붙여넣어 주세요."
                : "URL은 Greenhouse·Lever 채용 페이지만 불러올 수 있어요. 그 밖의 공고는 본문을 붙여넣어 주세요."}
        </p>
        <textarea
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (!e.target.value.trim()) setSource(null);
          }}
          rows={compact ? 2 : 3}
          placeholder={landing ? "채용공고 본문을 붙여넣거나, 마이크를 눌러 말해 주세요." : "채용공고 본문을 여기에 붙여넣어 주세요."}
          className="w-full resize-y bg-transparent px-2 py-2 text-[16px] leading-relaxed outline-none placeholder:text-muted"
          aria-label="채용공고 본문"
          aria-describedby={hintId}
          aria-invalid={urlOnly && !importable}
          disabled={busy}
          readOnly={speech.listening}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (importable) void onImport();
              else submit();
            }
          }}
        />
        {landing ? (
          <div className="flex items-center gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy || speech.listening}
              title="PDF·텍스트 파일 첨부"
              aria-label="PDF·텍스트 파일 첨부"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border text-fg-2 transition hover:bg-surface-2 hover:text-fg disabled:opacity-50"
            >
              <Plus className="size-[18px]" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                void onFile(file);
              }}
            />
            <Button type="button" variant="soft" size="sm" disabled={busy || speech.listening} onClick={() => submit("lg-tvod")}>
              <FileText />예시 공고로 시작
            </Button>
            <div className="ml-auto flex items-center gap-1.5">
              {speech.listening && <span className="mr-1 inline-flex items-center gap-1.5 text-[12px] text-error" aria-live="polite"><span className="size-2 animate-pulse rounded-full bg-error" />듣는 중</span>}
              <button
                type="button"
                onClick={() => (speech.listening ? speech.stop() : speech.start(value))}
                disabled={busy}
                aria-pressed={speech.listening}
                aria-label={speech.listening ? "음성 입력 멈추기" : "음성으로 입력하기"}
                title={speech.supported ? (speech.listening ? "음성 입력 멈추기" : "음성으로 입력하기 · 브라우저의 음성 인식을 사용해요") : "이 브라우저는 음성 입력을 지원하지 않아요"}
                className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full transition disabled:opacity-50", speech.listening ? "bg-error text-white hover:brightness-95" : "text-fg-2 hover:bg-surface-2 hover:text-fg")}
              >
                {speech.listening ? <Square className="size-3.5 fill-current" /> : <Mic className="size-[18px]" />}
              </button>
              {importable ? (
                <button type="button" disabled={busy || speech.listening} onClick={() => void onImport()} aria-label="공고 불러오기" title="공고 불러오기" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg transition hover:bg-primary-hover disabled:opacity-40">
                  <CloudDownload className="size-[18px]" />
                </button>
              ) : value.trim() && !urlOnly ? (
                <button type="button" disabled={busy || speech.listening} onClick={() => submit()} aria-label="분석하기" title="분석하기 (⌘ Enter)" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-fg text-bg transition hover:opacity-90 disabled:opacity-40">
                  <ArrowUp className="size-[18px]" />
                </button>
              ) : null}
            </div>
          </div>
        ) : (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()} loading={busy}>
            {!busy && <FileUp />}{busy ? "읽는 중…" : "PDF 첨부"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,.md"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              void onFile(file);
            }}
          />
          <Button type="button" variant="soft" size="sm" disabled={busy} onClick={() => submit("lg-tvod")}>
            <FileText />예시 공고로 시작
          </Button>
          <div className="ml-auto flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto">
            {!compact && <Segmented size="sm" value={segment} onChange={setSegment} options={[{ value: "신입", label: "신입" }, { value: "경력", label: "경력" }]} />}
            {importable ? (
              <Button type="button" disabled={busy} onClick={() => void onImport()} size={compact ? "sm" : "md"} className="flex-1">
                <CloudDownload />공고 불러오기
              </Button>
            ) : (
              <Button type="button" disabled={busy || urlOnly || !value.trim()} onClick={() => submit()} size={compact ? "sm" : "md"} className="flex-1">
                {compact ? "분석하기" : "무료로 분석하기"}<ArrowRight />
              </Button>
            )}
          </div>
        </div>
        )}
      </div>
      {!compact && !landing && (
        <>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {SAMPLE_JDS.map((s) => (
              <button key={s.jobId} type="button" disabled={busy} onClick={() => submit(s.jobId)} className="h-8 rounded-full border border-border bg-surface px-3 text-[13px] text-fg-2 transition hover:border-primary hover:text-primary">{s.label}</button>
            ))}
          </div>
          <p className="mt-3 text-center text-[12px] text-muted">예시 공고는 실제 기업명을 사용한 가상 채용공고입니다.</p>
        </>
      )}
    </div>
  );
}
