"use client";
/**
 * 그림이나 스캔한 PDF를 AI가 글자를 읽을 수 있는 크기의 그림 조각으로 나눈다 (공고 직접 분석의 OCR).
 * 채용공고 그림은 세로로 아주 길어서, 통째로 보내면 줄어들어 글자가 뭉개진다. 그래서 글자가 없는 줄에서 잘라 나눠 보낸다.
 */
export const OCR_PDF_PAGES = 6;
export const OCR_PIECES = 8;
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

function cut(source: CanvasImageSource, width: number, height: number, room: number): HTMLCanvasElement[] {
  const scale = Math.min(1, WIDTH / width);
  const w = Math.max(1, Math.round(width * scale)), total = Math.max(1, Math.round(height * scale));
  const pieces: HTMLCanvasElement[] = [];
  for (let top = 0; top < total;) {
    if (pieces.length >= room) throw new Error("OCR_LIMIT");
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
  return pieces;
}

async function pdfPieces(file: File): Promise<HTMLCanvasElement[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const doc = await task.promise;
    if (doc.numPages > OCR_PDF_PAGES) throw new Error("OCR_LIMIT");
    const pieces: HTMLCanvasElement[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: WIDTH / page.getViewport({ scale: 1 }).width });
      const { canvas } = sheet(Math.round(viewport.width), Math.round(viewport.height));
      await page.render({ canvas, viewport }).promise;
      pieces.push(...cut(canvas, canvas.width, canvas.height, OCR_PIECES - pieces.length));
    }
    return pieces;
  } finally {
    await task.destroy();
  }
}

/** 위에서 아래 순서의 JPEG 그림들. 쪽이 많거나 너무 길면 OCR_LIMIT 오류 */
export async function pageImages(file: File): Promise<string[]> {
  let pieces: HTMLCanvasElement[];
  if (isImageFile(file)) {
    const bitmap = await createImageBitmap(file);
    try { pieces = cut(bitmap, bitmap.width, bitmap.height, OCR_PIECES); } finally { bitmap.close(); }
  } else pieces = await pdfPieces(file);
  for (const quality of [0.85, 0.7, 0.5]) {
    const urls = pieces.map((c) => c.toDataURL("image/jpeg", quality));
    if (urls.reduce((n, u) => n + u.length, 0) <= SEND_LIMIT) return urls;
  }
  throw new Error("OCR_LIMIT");
}
