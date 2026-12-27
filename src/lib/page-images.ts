"use client";
/**
 * 공고 파일에서 글자를 읽을 준비 (공고 직접 분석과 경력기술서의 OCR).
 * - PDF는 쪽마다 따로 본다. 글자가 있는 쪽은 브라우저에서 읽고, 그림으로 된 쪽만 AI가 읽게 그림으로 만든다.
 *   채용 사이트 화면을 PDF로 저장하면 메뉴는 글자이고 공고 본문은 그림인 때가 많다. 파일 전체로 판단하면 본문을 놓친다.
 * - 채용공고 그림은 세로로 아주 길어서, 통째로 보내면 줄어들어 글자가 뭉개진다. 그래서 글자가 없는 줄에서 잘라 나눠 보낸다.
 */
import { drawnOn, pageText, withPdf, type Drawn } from "@/lib/pdf";

/** AI가 읽는 PDF 쪽 수 */
export const OCR_PDF_PAGES = 10;
/** 파일 하나에서 AI가 읽는 그림 조각. 서버는 한 번에 8개까지 받는다(backend/app/site_ai.py OcrBody) */
const PIECES = 16, SEND_PIECES = 8;
const WIDTH = 1200;
const HEIGHT = 1700;
const LOOK_UP = 500; // 자를 자리에서 위로 이만큼까지 빈 줄을 찾는다
const SEND_LIMIT = 3_900_000; // Vercel은 요청 하나를 4.5MB까지 받는다

export const isImageFile = (file: Pick<File, "name">) => /\.(png|jpe?g|webp)$/i.test(file.name);

/** 글자가 없는 줄(한 줄의 밝기가 거의 같은 줄)을 아래부터 찾는다. 없으면 맨 아래에서 자른다 */
export function blankRow(pixels: Uint8ClampedArray, width: number, height: number): number {
  for (let y = height - 1; y >= 0; y--) {
    let low = 255, high = 0;
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const light = (pixels[at] + pixels[at + 1] + pixels[at + 2]) / 3;
      if (light < low) low = light;
      if (light > high) high = light;
      if (high - low > 24) break;
    }
    if (high - low <= 24) return y + 1;
  }
  return height;
}

function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.fillStyle = "#fff"; // 투명한 그림은 검게 나오지 않게 흰 바탕에 그린다
  pen.fillRect(0, 0, width, height);
  return { canvas, pen };
}

/** 세로로 긴 그림을 조각으로 나눈다. room개를 넘으면 앞부분만 */
function slice(source: CanvasImageSource, width: number, height: number, room: number): { pieces: HTMLCanvasElement[]; more: boolean } {
  const scale = Math.min(1, WIDTH / width);
  const w = Math.max(1, Math.round(width * scale)), total = Math.max(1, Math.round(height * scale));
  const pieces: HTMLCanvasElement[] = [];
  for (let top = 0; top < total;) {
    if (pieces.length >= room) return { pieces, more: true };
    let h = Math.min(HEIGHT, total - top);
    const { canvas, pen } = sheet(w, h);
    pen.drawImage(source, 0, top / scale, width, h / scale, 0, 0, w, h);
    if (top + h < total) {
      const from = h - LOOK_UP;
      h = from + blankRow(pen.getImageData(0, from, w, LOOK_UP).data, w, LOOK_UP);
      const short = sheet(w, h);
      short.pen.drawImage(canvas, 0, 0);
      pieces.push(short.canvas);
    } else pieces.push(canvas);
    top += h;
  }
  return { pieces, more: false };
}

const count = (text: string, kind: RegExp) => text.match(kind)?.length ?? 0;
/** AI가 그림으로 읽어야 하는 쪽인지. 'must'는 글자만으로는 내용을 알 수 없는 쪽, 'better'는 글자도 있지만 큰 그림이 있는 쪽 */
export function needsOcr(text: string, { picture, wide, paths }: Drawn): "must" | "better" | null {
  const letters = count(text, /[\p{L}\p{N}]/gu), marks = count(text, /\S/g);
  if (marks >= 20 && letters / marks < 0.5) return "must"; // 글자표가 없어 깨진 글
  if (letters < 100 && picture > 0.02) return "must";
  if (letters < 10 && paths > 30) return "must"; // 글자를 도형으로 바꾼 쪽
  return wide >= 0.03 ? "better" : null;
}

/** 이어지는 쪽끼리 묶은 것. 글자는 그대로 쓰고, 그림은 AI에게 보낸다 */
export type FilePart = { text: string } | { images: string[] };
function partsOf(pages: (string | HTMLCanvasElement[])[]): FilePart[] {
  const parts: FilePart[] = [];
  let size = 0;
  for (const page of pages) {
    if (typeof page === "string") {
      const last = parts.at(-1);
      if (last && "text" in last) last.text += `\n${page}`; else if (page.trim()) parts.push({ text: page });
      continue;
    }
    for (const canvas of page) {
      const url = canvas.toDataURL("image/jpeg", 0.85), last = parts.at(-1);
      if (last && "images" in last && last.images.length < SEND_PIECES && size + url.length <= SEND_LIMIT) { last.images.push(url); size += url.length; } else { parts.push({ images: [url] }); size = url.length; }
    }
  }
  return parts;
}

/** 그림이나 PDF를 위에서 아래 순서로 나눈다. more: 너무 길어서 AI가 읽지 못하고 넘어간 부분이 있는지. PDF가 maxPages쪽을 넘으면 PDF_PAGE_LIMIT 오류 */
export async function fileParts(file: File, maxPages: number): Promise<{ parts: FilePart[]; more: boolean }> {
  if (isImageFile(file)) {
    const bitmap = await createImageBitmap(file);
    try { const { pieces, more } = slice(bitmap, bitmap.width, bitmap.height, PIECES); return { parts: partsOf([pieces]), more }; } finally { bitmap.close(); }
  }
  return withPdf(file, async (doc, { OPS }) => {
    if (doc.numPages > maxPages) throw new Error("PDF_PAGE_LIMIT");
    const looks = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i), text = await pageText(page);
      looks.push({ page, text, need: needsOcr(text, drawnOn(await page.getOperatorList(), OPS, page.view)) });
    }
    // 읽을 수 있는 쪽 수가 정해져 있어서, 글자가 없는 쪽부터 고른다
    const must = looks.filter((x) => x.need === "must"), chosen = new Set([...must, ...looks.filter((x) => x.need === "better")].slice(0, OCR_PDF_PAGES));
    let more = must.length > OCR_PDF_PAGES, room = PIECES;
    const pages: (string | HTMLCanvasElement[])[] = [];
    for (const look of looks) {
      if (!chosen.has(look) || !room) { pages.push(look.text); if (chosen.has(look)) more = true; continue; }
      const viewport = look.page.getViewport({ scale: WIDTH / look.page.getViewport({ scale: 1 }).width });
      const { canvas } = sheet(Math.round(viewport.width), Math.round(viewport.height));
      await look.page.render({ canvas, viewport }).promise;
      const cut = slice(canvas, canvas.width, canvas.height, room);
      pages.push(cut.pieces);
      room -= cut.pieces.length;
      more ||= cut.more;
    }
    return { parts: partsOf(pages), more };
  });
}
