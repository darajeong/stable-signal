"use client";
import type { DocKind } from "@/types";

/** 브라우저 내 텍스트 추출 — 외부 서버로 파일을 전송하지 않는다 */
/** 파일 이름으로 자료 종류 짐작 */
export const guessKind = (n: string): DocKind => /경력/.test(n) ? "경력기술서" : /이력/.test(n) || /resume|cv/i.test(n) ? "이력서" : /자소|자기소개/.test(n) ? "자기소개서" : /포트|portfolio/i.test(n) ? "포트폴리오" : /자격|합격|cert/i.test(n) ? "자격증" : /기획|보고/.test(n) ? "프로젝트 기획서" : "교육 자료";

export async function extractTextFromFile(file: File, opts?: { maxPdfPages?: number }): Promise<string> {
  const name = file.name.toLowerCase();
  if (file.type.startsWith("text/") || /\.(txt|md|csv|json)$/.test(name)) return await file.text();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
    try {
      const doc = await task.promise;
      if (opts?.maxPdfPages && doc.numPages > opts.maxPdfPages) throw new Error("PDF_PAGE_LIMIT");
      const out: string[] = [];
      for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
        const page = await doc.getPage(i);
        const tc = await page.getTextContent();
        let line = "";
        let lastY: number | null = null;
        for (const it of tc.items as { str: string; transform: number[]; hasEOL?: boolean }[]) {
          const y = it.transform?.[5];
          if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 4) { out.push(line); line = ""; }
          line += it.str;
          if (it.hasEOL) { out.push(line); line = ""; }
          lastY = y ?? lastY;
        }
        if (line) out.push(line);
      }
      return out.join("\n").replace(/\n{3,}/g, "\n\n");
    } finally {
      await task.destroy();
    }
  }
  throw new Error("UNSUPPORTED");
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
}
