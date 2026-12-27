"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import * as Pop from "@radix-ui/react-popover";
import { ArrowRight, ArrowUp, CloudDownload, FileUp, FileText, Link2, Link2Off, Mic, Plus, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { extractTextFromFile } from "@/lib/file-extract";
import { OCR_PDF_PAGES, isImageFile, pageImages } from "@/lib/page-images";
import { siteAi, siteAiError, type OcrAi } from "@/features/site-ai/client";
import { JOB_PDF_PAGES, JOB_URL_LIMIT, isUrlOnly, jobFileError, jobInputError } from "@/features/job-import/input";
import { parseJobUrl, type ImportedJob } from "@/features/job-import/parse";
import { useSpeechInput } from "@/hooks/use-speech-input";
import { useData } from "@/stores/data";
import { useSignedIn } from "@/features/backend/sign-in";
import { AuthDialog } from "@/components/auth/auth-dialog";

export const ANALYZE_KEY = "ss-analyze-input";

/** 실제 공고의 출처(불러온 채용 페이지나 메일로 온 채용 사이트). 분석 화면에 "실제 공고 · Greenhouse"로 표시한다. */
export type ImportSource = { source: string } & Pick<ImportedJob, "url" | "company">;

/** 첫 화면 입력창 안내: 앞 문구는 고정, 뒤의 예시 공고 이름만 타자 치듯 바뀐다. 화면에 보이는 안내일 뿐 입력값·분석 요청에는 들어가지 않는다. */
export const LANDING_FIXED_HINT = "채용공고를 붙여넣어 보세요:";
// 이 칸은 채용공고만 넣는 곳이라, 질문 대신 '넣을 공고' 예시를 돌려 보여 준다 (예시 공고 목록과 같은 공고들)
export const LANDING_QUESTIONS = [
  "LG전자 · webOS 플랫폼 TVOD 제휴마케팅",
  "삼성전자 · 글로벌 사업 전략",
  "토스 · Product Manager",
  "카카오 · 데이터 기반 마케팅",
  "네이버 · AI 서비스 기획",
];
/** PDF에서 뽑은 글자가 이보다 적으면 스캔한 PDF로 본다 */
const SCANNED_UNDER = 100;
const TYPE_MS = 75; // 한 글자 쓰기
const ERASE_MS = 35; // 한 글자 지우기
const HOLD_MS = 3000; // 다 쓴 뒤 머무는 시간
const GAP_MS = 350; // 다 지운 뒤 다음 질문까지

/**
 * 질문 타자 효과: 1번부터 한 글자씩 쓰고, 3초 머문 뒤 한 글자씩 지우고, 다음 질문을 다시 한 글자씩 쓴다(5번 다음은 1번).
 * 꺼지면(포커스·입력) 멈추고, 다시 켜지면 1번부터 새로 시작한다. 움직임 줄이기 설정이면 글자 효과 없이 통째로 바꾼다.
 */
function useTypedQuestion(active: boolean) {
  const [state, setState] = React.useState({ index: 0, len: 0 });
  React.useEffect(() => {
    if (!active) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer: ReturnType<typeof setTimeout>;
    let index = 0;
    let len = 0;
    let phase: "type" | "hold" | "erase" = "type";
    const step = () => {
      const full = [...LANDING_QUESTIONS[index]].length;
      if (reduce) {
        setState({ index, len: full });
        index = (index + 1) % LANDING_QUESTIONS.length;
        timer = setTimeout(step, HOLD_MS);
        return;
      }
      if (phase === "type") {
        len += 1;
        setState({ index, len });
        if (len >= full) { phase = "hold"; timer = setTimeout(step, HOLD_MS); }
        else timer = setTimeout(step, TYPE_MS);
      } else if (phase === "hold") {
        phase = "erase";
        step();
      } else {
        len -= 1;
        setState({ index, len });
        if (len <= 0) { phase = "type"; index = (index + 1) % LANDING_QUESTIONS.length; timer = setTimeout(step, GAP_MS); }
        else timer = setTimeout(step, ERASE_MS);
      }
    };
    timer = setTimeout(step, 0);
    return () => {
      clearTimeout(timer);
      setState({ index: 0, len: 0 }); // 다시 켜지면 1번부터
    };
  }, [active]);
  return [...LANDING_QUESTIONS[state.index]].slice(0, state.len).join("");
}

export { isUrlOnly } from "@/features/job-import/input";
/**
 * landing: 첫 화면 (타자 효과, + 는 계정 안내, Enter·보내기는 로그인)
 * hero: 공고 직접 분석 화면 — 첫 화면과 같은 모양, 고정 안내문, + 는 PDF 첨부, 신입·경력은 내 프로필을 따른다
 * bar: 홈(대시보드) — 공고 직접 분석과 같은 둥근 입력창, + 는 PDF 첨부, 예시 공고 버튼 있음
 * about: 어느 공고의 본문인지 이미 알 때(메일에서 고른 공고). 회사·제목 이름표를 본문 앞에 붙이고, 공고 주소를 출처로 남긴다
 */
export function AnalyzeInput({ variant = "hero", className, initialValue = "", about }: { variant?: "hero" | "bar" | "landing"; className?: string; initialValue?: string; about?: { label: string; source?: ImportSource } }) {
  const router = useRouter();
  const [value, setValue] = React.useState(initialValue);
  const [segment, setSegment] = React.useState<"경력" | "신입">("경력");
  const [busy, setBusy] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const hintId = React.useId();
  const [source, setSource] = React.useState<ImportSource | null>(null);
  const [error, setError] = React.useState("");
  const [reading, setReading] = React.useState(false); // 그림에서 글자를 읽는 중
  const [filename, setFilename] = React.useState<string>();
  const urlOnly = isUrlOnly(value);
  const importable = urlOnly && value.trim().length <= JOB_URL_LIMIT && !/\s/.test(value.trim()) && !!parseJobUrl(value);
  const compact = variant === "bar";
  const landing = variant === "landing";
  // 첫 화면과 같은 둥근 입력창 모양 (첫 화면 + 공고 직접 분석 + 홈)
  const chat = true;
  const profileSegment = useData((s) => s.byUser[s.currentUserId]?.profile.segment);
  const speech = useSpeechInput((t) => { setValue(t); setSource(null); setFilename(undefined); setError(""); });
  const [focused, setFocused] = React.useState(false);
  const [authOpen, setAuthOpen] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const signedIn = useSignedIn();
  const empty = value.length === 0;
  const taRef = React.useRef<HTMLTextAreaElement>(null);
  // 첫 화면 입력창은 한 줄로 시작해 글이 늘면 같이 커진다(최대 240px, 그 뒤로는 스크롤)
  React.useLayoutEffect(() => {
    const el = taRef.current;
    if (!chat || !el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [value, chat]);
  const typed = useTypedQuestion(landing && empty && !focused && !speech.listening);

  /** 첫 화면에서 Enter·보내기: 로그인 창을 열고, 로그인하면 이 공고로 분석을 이어 간다. 이미 로그인했으면 바로 분석. */
  const landingSend = () => {
    if (busy || speech.listening) return;
    if (importable) { void onImport(); return; }
    if (urlOnly || !value.trim()) return;
    const issue = jobInputError(value);
    if (issue) { setError(issue); return; }
    if (signedIn || !landing) submit();
    else setAuthOpen(true);
  };

  const submit = (jobId?: string) => {
    if (busy || (!jobId && (urlOnly || !value.trim()))) return;
    if (!jobId) {
      const issue = jobInputError(value);
      if (issue) { setError(issue); return; }
    }
    // 앱 안(공고 직접 분석·홈)은 신입·경력 버튼 대신 내 프로필 값을 쓴다
    const seg = !landing && profileSegment ? profileSegment : segment;
    const input = jobId ? { jobId, segment: seg } : { text: about && !source ? `${about.label}\n\n${value.trim()}` : value.trim(), segment: seg, source: source ?? about?.source, filename };
    try { sessionStorage.setItem(ANALYZE_KEY, JSON.stringify(input)); } catch {
      setError("분석 입력을 임시 저장할 수 없어요. 브라우저 저장소 설정을 확인해 주세요."); return;
    }
    router.push(`/jobs/analyze?${jobId ? `job=${jobId}&` : ""}t=${Date.now()}`);
  };

  const onImport = async () => {
    if (busy || !importable) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/job-import?url=${encodeURIComponent(value.trim())}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError((data.detail ?? "공고를 불러오지 못했어요.") + " 공고 본문을 복사해 붙여넣어 주세요.");
        return;
      }
      const job = data as ImportedJob;
      if (typeof job.text !== "string" || !job.text.trim()) throw new Error("missing posting body");
      setFilename(undefined);
      setValue(job.text);
      setSource({ source: job.source, url: job.url, company: job.company });
      toast.success(`${job.company} · ${job.title}`, { description: `${job.source} 공개 API에서 실제 공고를 불러왔어요. 확인 후 분석을 눌러 주세요.` });
    } catch {
      setError("공고를 불러오지 못했어요. 공고 본문을 복사해 붙여넣어 주세요.");
    } finally { setBusy(false); }
  };

  const onFile = async (f?: File) => {
    if (!f) return;
    setError("");
    const problem = jobFileError(f);
    if (problem) { setError(problem); return; }
    setBusy(true);
    try {
      let text = isImageFile(f) ? "" : (await extractTextFromFile(f, { maxPdfPages: JOB_PDF_PAGES })).trim();
      // 그림이거나, 글자가 거의 없는 PDF(스캔)면 AI가 그림에서 글자를 읽는다(OCR)
      const ocr = isImageFile(f) || (/\.pdf$/i.test(f.name) && text.replace(/\s/g, "").length < SCANNED_UNDER);
      if (ocr) {
        setReading(true);
        const images = await pageImages(f);
        let read: OcrAi | null;
        try { read = await siteAi<OcrAi>("ocr", { images }); } catch (cause) { setError(`${siteAiError(cause)} 공고 본문을 직접 붙여넣어 주세요.`); return; }
        text = (read?.text ?? "").trim();
      }
      if (!text) {
        setError("파일에서 글자를 찾지 못했어요. 공고 본문을 직접 붙여넣어 주세요.");
        return;
      }
      setValue(text);
      setFilename(f.name);
      setError(jobInputError(text) ?? "");
      setSource(null);
      toast.success(`${f.name}에서 글자를 읽었어요.`, { description: ocr ? "AI가 그림에서 읽은 글자예요. 틀린 곳이 없는지 보고 분석해 주세요." : "브라우저 안에서만 처리했고 외부로 전송하지 않았어요." });
    } catch (cause) {
      setError(cause instanceof Error && cause.message === "PDF_PAGE_LIMIT"
        ? "PDF는 30쪽까지 읽을 수 있어요. 공고에 해당하는 쪽만 첨부해 주세요."
        : cause instanceof Error && cause.message === "OCR_LIMIT"
          ? `그림이나 스캔 PDF는 ${OCR_PDF_PAGES}쪽 정도까지 읽을 수 있어요. 공고에 해당하는 부분만 넣어 주세요.`
          : "파일을 읽지 못했어요. 파일을 다시 선택하거나 공고 본문을 붙여넣어 주세요.");
    } finally { setBusy(false); setReading(false); }
  };

  return (
    <div className={cn("w-full", className)}>
      <div className={cn(
        "border bg-surface",
        chat ? "rounded-[28px] px-3 pt-3 pb-2.5" : "rounded-[18px] p-3",
        chat ? "" : "focus-within:ring-4 focus-within:ring-[var(--ring)]",
        urlOnly && !importable ? "border-warning" : chat ? "border-border focus-within:border-border-strong" : "border-border focus-within:border-primary/50",
        !compact && "shadow-[var(--shadow-md)]",
      )}
        // 파일을 끌어 놓거나 캡처한 그림을 붙여넣어도 된다. 첫 화면은 로그인 뒤에 쓰는 기능이라 뺀다
        onDragOver={landing ? undefined : (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
        onDrop={landing ? undefined : (e) => { const file = e.dataTransfer.files[0]; if (!file) return; e.preventDefault(); if (!busy) void onFile(file); }}
        onPaste={landing ? undefined : (e) => { const file = e.clipboardData.files[0]; if (!file || e.clipboardData.getData("text/plain")) return; e.preventDefault(); if (!busy) void onFile(file); }}
      >
        <p id={hintId} aria-live="polite" className={cn(chat && !(urlOnly || importable || source) && "sr-only", "flex items-start gap-1.5 px-2 py-1 text-[13px]", importable || source ? "text-primary" : urlOnly ? "text-warning" : "text-fg-2")}>
          {importable || source ? <Link2 className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Link2Off className="mt-0.5 size-4 shrink-0" aria-hidden />}
          {source
            ? `${source.source} 공개 API에서 불러온 실제 공고예요. 내용을 확인하고 분석해 주세요.`
            : importable
              ? chat ? "Greenhouse·Lever·Ashby 채용 페이지예요. 오른쪽 불러오기 버튼을 누르면 본문을 가져와요." : "Greenhouse·Lever·Ashby 채용 페이지예요. '공고 불러오기'를 누르면 본문을 가져와요."
              : urlOnly
                ? value.trim().length > JOB_URL_LIMIT
                  ? "공고 URL은 2,000자까지 입력할 수 있어요. 주소를 줄이거나 공고 본문을 붙여넣어 주세요."
                  : "Greenhouse·Lever·Ashby의 공고 URL을 하나만 입력해 주세요. 다른 사이트라면 공고 본문을 복사해 붙여넣어 주세요."
                : "URL은 Greenhouse·Lever·Ashby 채용 페이지만 불러올 수 있어요. 그 밖의 공고는 본문을 붙여넣어 주세요."}
        </p>
        <div className="relative">
        {landing && empty && !focused && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 px-2 py-2 text-[16px] leading-relaxed font-[360] text-muted select-none">
            {LANDING_FIXED_HINT}
            {!speech.listening && <>{" "}{typed}<span className="ml-px inline-block h-[1.1em] w-px translate-y-[0.18em] animate-pulse bg-muted motion-reduce:hidden" /></>}
          </div>
        )}
        <textarea
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSource(null);
            setFilename(undefined);
            setError("");
          }}
          ref={taRef}
          rows={chat ? 1 : compact ? 2 : 3}
          placeholder={landing ? undefined : "채용공고 URL이나 본문을 붙여넣거나, PDF·그림을 넣어 주세요."}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className={cn("relative w-full bg-transparent px-2 py-2 text-[16px] leading-relaxed outline-none placeholder:text-muted", chat ? "block min-h-[4.25rem] resize-none font-[360] focus-visible:outline-none sm:min-h-[2.75rem]" : "resize-y", variant === "hero" && "placeholder:font-[360]")}
          style={chat ? { outline: "none" } : undefined}
          aria-label="채용공고 본문"
          aria-describedby={hintId}
          aria-invalid={!!error || (urlOnly && !importable)}
          disabled={busy}
          readOnly={speech.listening}
          onKeyDown={(e) => {
            if (chat && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault(); // 첫 화면: Enter는 보내기, Shift+Enter는 줄바꿈
              landingSend();
              return;
            }
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (importable) void onImport();
              else submit();
            }
          }}
        />
        </div>
        {chat ? (
          <div className="flex items-center gap-2 pt-1">
            {!landing ? (
              <>
                {/* 앱 안: + 는 PDF·그림·TXT 첨부 (글자가 있는 PDF는 브라우저에서 읽고, 그림과 스캔 PDF만 AI가 읽는다) */}
                <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="PDF·그림 첨부" title="PDF·그림·TXT 첨부 · 그림과 스캔 PDF는 AI가 글자를 읽어요"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border text-fg-2 transition hover:bg-surface-2 hover:text-fg disabled:opacity-50">
                  {busy ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Plus className="size-[18px]" />}
                </button>
                <input ref={fileRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; void onFile(file); }} />
              </>
            ) : (
            <Pop.Root open={moreOpen} onOpenChange={setMoreOpen}>
              <Pop.Trigger asChild>
                <button
                  type="button"
                  aria-label="더 많은 기능 (계정 필요)"
                  className="inline-flex size-9 shrink-0 cursor-not-allowed items-center justify-center rounded-full border border-border text-fg-2 transition hover:bg-surface-2 hover:text-fg"
                >
                  <Plus className="size-[18px]" />
                </button>
              </Pop.Trigger>
              <Pop.Portal>
                <Pop.Content side="bottom" align="start" sideOffset={10} className="z-[70] w-[300px] rounded-[18px] border border-border bg-surface p-5 shadow-pop outline-none data-[state=open]:animate-slide-up">
                  <p className="text-[15px] font-semibold tracking-[-0.01em] text-fg">더 많은 기능 사용하기</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-fg-2">계정을 만들면 이력서·경력기술서를 첨부해 공고 요건이 내 경험과 어떻게 연결되는지 확인할 수 있어요.</p>
                  <button type="button" onClick={() => { setMoreOpen(false); setAuthOpen(true); }} className="mt-4 inline-flex h-9 items-center rounded-full bg-fg px-4 text-[13px] font-medium text-bg transition hover:opacity-90">계정 만들기</button>
                </Pop.Content>
              </Pop.Portal>
            </Pop.Root>
            )}
            {/* 공고 직접 분석 화면은 붙여넣기·첨부만 (예시 공고 버튼은 첫 화면과 홈에만) */}
            {(landing || compact) && (
              <Button type="button" variant="soft" size="sm" disabled={busy || speech.listening} onClick={() => submit("lg-tvod")}>
                <FileText />예시 공고로 시작
              </Button>
            )}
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
                <button type="button" disabled={busy || speech.listening} onClick={landingSend} aria-label="분석하기" title="분석하기 (Enter)" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-fg text-bg transition hover:opacity-90 disabled:opacity-40">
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
            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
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
      {filename && <p className="mt-2 text-xs text-muted">첨부 자료 · {filename}</p>}
      {!landing && <p className="mt-2 text-xs text-muted">본문 20~20,000자 · PDF·그림·TXT 최대 10MB · PDF 최대 30쪽(스캔은 {OCR_PDF_PAGES}쪽)</p>}
      {reading && <p role="status" className="mt-2 text-sm text-primary">AI가 그림에서 글자를 읽고 있어요. 10초쯤 걸려요.</p>}
      {error && <p role="alert" className="mt-2 text-sm text-error">{error}</p>}
      {landing && <AuthDialog open={authOpen} onOpenChange={setAuthOpen} pendingText={value} />}
    </div>
  );
}
