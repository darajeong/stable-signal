"use client";
import type { DocKind } from "@/types";

/** 브라우저 내 텍스트 추출 — 외부 서버로 파일을 전송하지 않는다 */
/** 파일 이름으로 자료 종류 짐작 */
export const guessKind = (n: string): DocKind => /경력/.test(n) ? "경력기술서" : /이력/.test(n) || /resume|cv/i.test(n) ? "이력서" : /자소|자기소개/.test(n) ? "자기소개서" : /포트|portfolio/i.test(n) ? "포트폴리오" : /자격|합격|cert/i.test(n) ? "자격증" : /기획|보고/.test(n) ? "프로젝트 기획서" : /교육|수료|강의/.test(n) ? "교육 자료" : "기타";

/** 본문을 읽을 수 있는 파일. 옛 Word(.doc)와 한글(.hwp), 이미지는 읽지 못한다 */
export const canRead = (name: string, mime = "") => /^text\/(?!uri-list)|pdf|markdown|wordprocessingml/.test(mime) || /\.(pdf|txt|md|docx)$/i.test(name);

const MARKS: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
const plain = (xml: string) => xml.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => name ? MARKS[name] ?? all : String.fromCodePoint(Number(dec ?? `0x${hex}`)));

/** Word 본문(word/document.xml)에서 글만. 표는 한 줄에 'A | B'로, 칸 안이 여러 줄이면 줄을 살린다 */
export function wordText(xml: string): string {
  const out = [""], rows: string[][] = [];
  const add = (text: string) => { out[out.length - 1] += text; };
  // 글상자는 새 형식과 옛 형식(Fallback)에 두 번 적혀 있어서 하나만 읽는다
  for (const [tag, text] of xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, "").matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\s*\/>|<w:(?:br|cr)(?:\s[^>]*)?\/>|<\/w:p>|<w:t[rc](?=[\s>])|<\/w:t[rc]>/g)) {
    if (text !== undefined) add(plain(text));
    else if (tag.startsWith("<w:tab")) add("\t");
    else if (tag === "<w:tr") rows.push([]);
    else if (tag === "<w:tc") out.push("");
    else if (tag === "</w:tc>") { const cell = (out.length > 1 ? out.pop()! : "").trim(); if (cell) rows.at(-1)?.push(cell); }
    else if (tag === "</w:tr>") { const cells = rows.pop() ?? []; add(cells.join(cells.some((c) => c.includes("\n")) ? "\n" : " | ") + "\n"); }
    else add("\n");
  }
  return out.join("\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

const BODY = "word/document.xml";
const MAX_BODY = 30e6; // 압축을 풀면 터무니없이 커지는 파일은 열지 않는다
async function readWord(file: File): Promise<string> {
  const { unzipSync, strFromU8 } = await import("fflate");
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => f.name === BODY && f.originalSize <= MAX_BODY });
  if (!files[BODY]) throw new Error("UNSUPPORTED");
  return wordText(strFromU8(files[BODY]));
}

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
  if (name.endsWith(".docx") || file.type.includes("wordprocessingml")) return await readWord(file);
  throw new Error("UNSUPPORTED");
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
}
