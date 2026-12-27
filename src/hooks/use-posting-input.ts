"use client";
/** 공고를 넣는 칸이 함께 하는 일: 채용 페이지 주소에서 본문 가져오기, PDF·그림·TXT에서 글자 읽기. 공고 직접 분석(analyze-input)과 경력기술서(posting-dialog)가 쓴다 */
import * as React from "react";
import { toast } from "sonner";
import { extractTextFromFile } from "@/lib/file-extract";
import { isImageFile, OCR_PDF_PAGES, pageImages } from "@/lib/page-images";
import { isUrlOnly, JOB_PDF_PAGES, JOB_URL_LIMIT, jobFileError, jobInputError } from "@/features/job-import/input";
import { parseJobUrl, type ImportedJob } from "@/features/job-import/parse";
import { siteAi, siteAiError, type OcrAi } from "@/features/site-ai/client";

/** 실제 공고의 출처(불러온 채용 페이지나 메일로 온 채용 사이트). 분석 화면에 "실제 공고 · Greenhouse"로 표시한다. */
export type ImportSource = { source: string } & Pick<ImportedJob, "url" | "company">;
export const POSTING_FILES = ".pdf,.png,.jpg,.jpeg,.webp,.txt,.md";
/** PDF에서 뽑은 글자가 이보다 적으면 스캔한 PDF로 본다 */
const SCANNED_UNDER = 100;

export function usePostingInput(initial = "") {
  const [value, setValue] = React.useState(initial);
  const [source, setSource] = React.useState<ImportSource | null>(null);
  const [filename, setFilename] = React.useState<string>();
  const [busy, setBusy] = React.useState(false);
  const [reading, setReading] = React.useState(false); // 그림에서 글자를 읽는 중
  const [error, setError] = React.useState("");
  const urlOnly = isUrlOnly(value);
  const importable = urlOnly && value.trim().length <= JOB_URL_LIMIT && !/\s/.test(value.trim()) && !!parseJobUrl(value);
  /** 직접 적거나 붙여 넣었을 때. 전에 불러온 출처와 파일 이름은 지운다 */
  const type = (text: string) => { setValue(text); setSource(null); setFilename(undefined); setError(""); };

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
      toast.success(`${job.company} · ${job.title}`, { description: `${job.source} 공개 API에서 실제 공고를 불러왔어요. 내용을 확인해 주세요.` });
    } catch {
      setError("공고를 불러오지 못했어요. 공고 본문을 복사해 붙여넣어 주세요.");
    } finally { setBusy(false); }
  };

  const onFile = async (f?: File) => {
    if (!f || busy) return;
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
      toast.success(`${f.name}에서 글자를 읽었어요.`, { description: ocr ? "AI가 그림에서 읽은 글자예요. 틀린 곳이 없는지 봐 주세요." : "브라우저 안에서 읽었고, 파일은 밖으로 보내지 않았어요." });
    } catch (cause) {
      setError(cause instanceof Error && cause.message === "PDF_PAGE_LIMIT"
        ? "PDF는 30쪽까지 읽을 수 있어요. 공고에 해당하는 쪽만 첨부해 주세요."
        : cause instanceof Error && cause.message === "OCR_LIMIT"
          ? `그림이나 스캔 PDF는 ${OCR_PDF_PAGES}쪽 정도까지 읽을 수 있어요. 공고에 해당하는 부분만 넣어 주세요.`
          : "파일을 읽지 못했어요. 파일을 다시 선택하거나 공고 본문을 붙여넣어 주세요.");
    } finally { setBusy(false); setReading(false); }
  };
  /** 파일을 끌어 놓거나 캡처한 그림을 붙여넣어도 된다 */
  const drop = {
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); },
    onDrop: (e: React.DragEvent) => { const file = e.dataTransfer.files[0]; if (!file) return; e.preventDefault(); void onFile(file); },
    onPaste: (e: React.ClipboardEvent) => { const file = e.clipboardData.files[0]; if (!file || e.clipboardData.getData("text/plain")) return; e.preventDefault(); void onFile(file); },
  };
  return { value, type, source, filename, busy, reading, error, setError, urlOnly, importable, onImport, onFile, drop };
}
