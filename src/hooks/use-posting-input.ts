"use client";
/** 공고를 넣는 칸이 함께 하는 일: 채용 페이지 주소에서 본문 가져오기, PDF·그림·TXT에서 글자 읽기. 공고 직접 분석(analyze-input)과 경력기술서(posting-dialog)가 쓴다 */
import * as React from "react";
import { toast } from "sonner";
import { extractTextFromFile } from "@/lib/file-extract";
import { fileParts } from "@/lib/page-images";
import { isUrlOnly, JOB_PDF_PAGES, JOB_TEXT_LIMIT, JOB_URL_LIMIT, jobFileError, jobInputError } from "@/features/job-import/input";
import { pageName, tidyPosting, withoutPrintMarks } from "@/features/job-import/tidy";
import { parseJobUrl, type ImportedJob } from "@/features/job-import/parse";
import { siteAi, siteAiError, type OcrAi, type PostingSortAi } from "@/features/site-ai/client";

/** 실제 공고의 출처(불러온 채용 페이지나 메일로 온 채용 사이트). 분석 화면에 "실제 공고 · Greenhouse"로 표시한다. */
export type ImportSource = { source: string } & Pick<ImportedJob, "url" | "company">;
export const POSTING_FILES = ".pdf,.png,.jpg,.jpeg,.webp,.txt,.md";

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
      // 글자가 있는 쪽은 브라우저에서, 그림으로 된 쪽만 AI가 읽는다(OCR)
      const { parts, more } = /\.(txt|md)$/i.test(f.name) ? { parts: [{ text: await extractTextFromFile(f) }], more: false } : await fileParts(f, JOB_PDF_PAGES);
      const ocr = parts.some((part) => "images" in part);
      setReading(ocr);
      let failed = "";
      const read = await Promise.all(parts.map(async (part) => {
        if ("text" in part) return part.text;
        try {
          const got = await siteAi<OcrAi>("ocr", { images: part.images });
          if (!got) failed ||= "지금은 AI가 쉬고 있어요.";
          return got?.text ?? "";
        } catch (cause) { failed ||= siteAiError(cause); return ""; }
      }));
      const plain = withoutPrintMarks(read.map((x) => x.trim()).filter(Boolean).join("\n\n"));
      if (!plain.text) {
        setError(failed ? `${failed} 공고 본문을 직접 붙여넣어 주세요.` : "파일에서 글자를 찾지 못했어요. 공고 본문을 직접 붙여넣어 주세요.");
        return;
      }
      // 회사와 제목은 채용 사이트의 페이지 제목에서, 업무·필수·우대는 AI가 나눈다. AI를 못 쓰면 규칙으로 나눈다(parseJD)
      const page = plain.page ?? pageName(f.name);
      const sorted = plain.text.length < 20 ? null : await siteAi<PostingSortAi>("sort", { text: [page && `페이지 제목: ${[page.company, page.title].filter(Boolean).join(" · ")}`, plain.text].filter(Boolean).join("\n").slice(0, JOB_TEXT_LIMIT) }).catch(() => null);
      const tidy = tidyPosting(plain.text, page, sorted), text = tidy.length > JOB_TEXT_LIMIT && plain.text.length <= JOB_TEXT_LIMIT ? tidy.slice(0, JOB_TEXT_LIMIT) : tidy;
      setValue(text);
      setFilename(f.name);
      setError(failed ? `${failed} 그림으로 된 부분은 읽지 못했으니, 빠진 글을 직접 넣어 주세요.` : jobInputError(text) ?? "");
      setSource(null);
      if (failed) return;
      toast.success(sorted?.positions.length ? `${f.name}에서 업무와 요건을 찾았어요.` : `${f.name}에서 글자를 읽었어요.`, { description: more ? "파일이 길어서 앞부분만 읽었어요. 빠진 부분은 이어서 붙여넣어 주세요." : sorted && sorted.positions.length > 1 ? `모집하는 직무가 ${sorted.positions.length}개예요. 지원할 직무만 남기면 더 정확해요.` : sorted?.positions.length ? "AI가 맨 위에 나눠 적었어요. 틀린 곳이 없는지 봐 주세요." : ocr ? "그림으로 된 부분은 AI가 읽었어요. 틀린 곳이 없는지 봐 주세요." : "틀린 곳이 없는지 봐 주세요." });
    } catch (cause) {
      setError(cause instanceof Error && cause.message === "PDF_PAGE_LIMIT"
        ? "PDF는 30쪽까지 읽을 수 있어요. 공고에 해당하는 쪽만 첨부해 주세요."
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
