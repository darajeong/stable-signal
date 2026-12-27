"use client";
import { downloadBlob } from "./utils";

/** 문장이 두 쪽으로 나뉘지 않게, 쪽 아래쪽 4분의 1에서 가장 넓은 빈 자리(대개 프로젝트 사이)를 찾아 거기까지만 담는다 */
function pageEnd(canvas: HTMLCanvasElement, top: number, height: number): number {
  const look = Math.floor(height * 0.25), from = height - look, row = canvas.width * 4;
  const { data } = canvas.getContext("2d")!.getImageData(0, top + from, canvas.width, look);
  const blank = (y: number) => { for (let x = y * row; x < (y + 1) * row; x += 4) if (data[x] < 250 || data[x + 1] < 250 || data[x + 2] < 250) return false; return true; };
  let best = { size: 0, end: height }, size = 0;
  for (let y = 0; y <= look; y++) {
    if (y < look && blank(y)) { size++; continue; }
    // 넓이가 같으면 아래쪽을 고른다. 빈 자리 가운데에서 나눈다
    if (size > 0 && size >= best.size) best = { size, end: from + y - Math.ceil(size / 2) };
    size = 0;
  }
  return best.end;
}

/** DOM 요소를 A4 PDF로 저장 (한글 폰트 그대로 래스터화) */
export async function exportPdf(el: HTMLElement, filename: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  const canvas = await html2canvas(el, { scale: 2, backgroundColor: "#ffffff", useCORS: true, windowWidth: el.scrollWidth });
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageW = 210, pageH = 297, margin = 12;
  const imgW = pageW - margin * 2;
  const pxPerMm = canvas.width / imgW;
  const sliceH = Math.floor((pageH - margin * 2) * pxPerMm);
  let y = 0, page = 0;
  while (y < canvas.height) {
    const h = y + sliceH < canvas.height ? pageEnd(canvas, y, sliceH) : canvas.height - y;
    const c = document.createElement("canvas");
    c.width = canvas.width; c.height = h;
    c.getContext("2d")!.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    if (page > 0) pdf.addPage();
    pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", margin, margin, imgW, h / pxPerMm);
    y += h; page++;
  }
  pdf.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}

type B = { tag: "h1" | "h2" | "h3" | "p" | "li"; text: string };

/** 블록 → Word(.docx) */
export async function exportDocx(title: string, blocks: B[], filename: string) {
  const { Document, Packer, Paragraph, HeadingLevel, TextRun } = await import("docx");
  const children = blocks.map((b) => {
    if (b.tag === "h1") return new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: b.text, bold: true, size: 36 })], spacing: { after: 200 } });
    if (b.tag === "h2") return new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: b.text, bold: true, size: 28 })], spacing: { before: 280, after: 120 } });
    if (b.tag === "h3") return new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: b.text, bold: true, size: 24 })], spacing: { before: 200, after: 80 } });
    if (b.tag === "li") return new Paragraph({ bullet: { level: 0 }, children: [new TextRun({ text: b.text, size: 22 })] });
    return new Paragraph({ children: [new TextRun({ text: b.text, size: 22 })], spacing: { after: 100 } });
  });
  const doc = new Document({ creator: "Stable Signal", title, styles: { default: { document: { run: { font: "Malgun Gothic" } } } }, sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, filename.endsWith(".docx") ? filename : `${filename}.docx`);
}
