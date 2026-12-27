import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun } from "docx";
import { canRead, extractTextFromFile, wordText } from "@/lib/file-extract";

const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const cell = (...lines: string[]) => new TableCell({ children: lines.map((line) => new Paragraph(line)) });

describe("Word(.docx) 본문 읽기", () => {
  it("문단과 표를 순서대로 읽는다", async () => {
    const doc = new Document({ sections: [{ children: [
      new Paragraph({ children: [new TextRun("[프로젝트] 구독 해지"), new TextRun({ text: " 방어", bold: true }), new TextRun(" 캠페인")] }),
      new Paragraph("성과: 해지율 12% → 8% & 재가입 <2배>"),
      new Table({ rows: [new TableRow({ children: [cell("학교"), cell("가상대학교")] }), new TableRow({ children: [cell("업무"), cell("역할: 기획", "도구: SQL")] })] }),
      new Paragraph("끝"),
    ] }] });
    const file = new File([new Uint8Array(await Packer.toBuffer(doc))], "합성 이력서.docx", { type: WORD });
    expect(await extractTextFromFile(file)).toBe("[프로젝트] 구독 해지 방어 캠페인\n성과: 해지율 12% → 8% & 재가입 <2배>\n학교 | 가상대학교\n업무\n역할: 기획\n도구: SQL\n끝");
  });
  it("글상자를 두 번 읽지 않고, 지운 글과 탭 설정은 넣지 않는다", () => {
    const box = (text: string) => `<w:txbxContent><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:txbxContent>`;
    expect(wordText(`<w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="1"/></w:tabs></w:pPr><w:r><mc:AlternateContent><mc:Choice>${box("소개")}</mc:Choice><mc:Fallback>${box("소개")}</mc:Fallback></mc:AlternateContent></w:r></w:p>
      <w:p><w:del><w:r><w:delText>지운 글</w:delText></w:r></w:del><w:r><w:t xml:space="preserve">이름</w:t><w:tab/><w:t>&#44608;&amp;&#xAC00;</w:t><w:br/><w:t>다음 줄</w:t></w:r></w:p>`)).toBe("소개\n\n이름\t김&가\n다음 줄");
  });
  it("Word가 아닌 파일은 읽지 못한다고 알린다", async () => {
    await expect(extractTextFromFile(new File([zipSync({ "xl/workbook.xml": strToU8("<x/>") })], "표.docx"))).rejects.toThrow("UNSUPPORTED");
    await expect(extractTextFromFile(new File(["글"], "깨진.docx"))).rejects.toThrow();
  });
  it("읽을 수 있는 파일을 가린다", () => {
    expect(["a.pdf", "a.DOCX", "a.txt", "a.md", "a.doc", "a.hwp", "a.png"].map((name) => canRead(name))).toEqual([true, true, true, true, false, false, false]);
    expect([canRead("노션", "text/uri-list"), canRead("이름 없음", WORD), canRead("옛 파일", "application/msword")]).toEqual([false, true, false]);
  });
});
