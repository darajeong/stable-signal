"use client";
/** PDF 열기와 쪽 읽기. 파일은 브라우저 안에서만 연다 */
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

type Pdfjs = typeof import("pdfjs-dist");

/** public/pdfjs에는 한글 글자표(한글 프로그램으로 만든 PDF)와 스캔 그림을 푸는 도구가 있다. pdfjs-dist에서 그대로 복사한 것이라 버전을 올리면 pdf.worker.min.mjs와 함께 다시 복사한다 */
export async function withPdf<T>(file: File, work: (doc: PDFDocumentProxy, pdfjs: Pdfjs) => Promise<T>): Promise<T> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), cMapUrl: "/pdfjs/cmaps/", cMapPacked: true, wasmUrl: "/pdfjs/wasm/" });
  try { return await work(await task.promise, pdfjs); } finally { await task.destroy(); }
}

/** 쪽에 든 글자. 자모가 나뉘어 적힌 한글(맥에서 만든 PDF)은 한 글자로 합친다 */
export async function pageText(page: PDFPageProxy): Promise<string> {
  const { items } = await page.getTextContent(), out: string[] = [];
  let line = "", lastY: number | null = null;
  for (const it of items as { str: string; transform: number[]; hasEOL?: boolean }[]) {
    const y = it.transform?.[5];
    if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 4) { out.push(line); line = ""; }
    line += it.str;
    if (it.hasEOL) { out.push(line); line = ""; }
    lastY = y ?? lastY;
  }
  if (line) out.push(line);
  return out.join("\n").replace(/\n{3,}/g, "\n\n").normalize("NFC");
}

type Matrix = [number, number, number, number, number, number];
const times = (a: Matrix, b: ArrayLike<number>): Matrix => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];

/** 쪽에 그려진 것. picture: 그림이 덮은 넓이(쪽 전체가 1), wide: 그 가운데 쪽 너비의 3분의 1이 넘는 그림만, paths: 선과 도형의 수(글자를 도형으로 바꾼 PDF도 있다) */
export interface Drawn { picture: number; wide: number; paths: number }
export function drawnOn(ops: { fnArray: number[]; argsArray: unknown[] }, OPS: Pdfjs["OPS"], view: number[]): Drawn {
  const [left, bottom, right, top] = view, width = right - left, height = top - bottom;
  const images = new Set<number>([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);
  const drawn: Drawn = { picture: 0, wide: 0, paths: 0 }, kept: Matrix[] = [];
  let now: Matrix = [1, 0, 0, 1, 0, 0];
  ops.fnArray.forEach((op, i) => {
    const args = ops.argsArray[i] as ArrayLike<unknown> | null;
    if (op === OPS.save) kept.push(now);
    else if (op === OPS.restore || op === OPS.paintFormXObjectEnd) now = kept.pop() ?? now;
    else if (op === OPS.transform) now = times(now, args as ArrayLike<number>);
    else if (op === OPS.paintFormXObjectBegin) { kept.push(now); if (args?.[0]) now = times(now, args[0] as ArrayLike<number>); }
    else if (op === OPS.constructPath) drawn.paths++;
    else if (images.has(op)) {
      // 그림은 1×1 칸에 그려진다. 네 귀퉁이를 옮겨 쪽 안에 보이는 만큼만 잰다
      const xs = [now[4], now[4] + now[0], now[4] + now[2], now[4] + now[0] + now[2]], ys = [now[5], now[5] + now[1], now[5] + now[3], now[5] + now[1] + now[3]];
      const w = Math.min(right, Math.max(...xs)) - Math.max(left, Math.min(...xs)), h = Math.min(top, Math.max(...ys)) - Math.max(bottom, Math.min(...ys));
      if (w <= 0 || h <= 0) return;
      const area = (w * h) / (width * height);
      drawn.picture += area;
      if (w > width / 3) drawn.wide += area;
    }
  });
  return drawn;
}
