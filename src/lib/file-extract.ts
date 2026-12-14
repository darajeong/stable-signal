"use client";

/** 브라우저 내 텍스트 추출 — 외부 서버로 파일을 전송하지 않는다 */
export async function extractTextFromFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (file.type.startsWith("text/") || /\.(txt|md|csv|json)$/.test(name)) return await file.text();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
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
  }
  throw new Error("UNSUPPORTED");
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
}
