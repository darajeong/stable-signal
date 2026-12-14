"use client";
import { downloadBlob } from "./utils";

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
    const h = Math.min(sliceH, canvas.height - y);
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
