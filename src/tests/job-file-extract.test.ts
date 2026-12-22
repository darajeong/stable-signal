import { expect, it, vi } from "vitest";
import { JOB_PDF_PAGES } from "@/features/job-import/input";
import { extractTextFromFile } from "@/lib/file-extract";

const { getDocument } = vi.hoisted(() => ({ getDocument: vi.fn() }));
vi.mock("pdfjs-dist", () => ({ getDocument, GlobalWorkerOptions: {} }));

it("첨부 PDF의 줄을 복원하고 읽기 작업을 정리한다", async () => {
  const getPage = vi.fn().mockResolvedValue({
    getTextContent: async () => ({
      items: [
        { str: "[예시] 데이터 분석가", transform: [0, 0, 0, 0, 0, 80], hasEOL: true },
        { str: "필수 요건: SQL 및 데이터 시각화", transform: [0, 0, 0, 0, 0, 65] },
      ],
    }),
  });
  const destroy = vi.fn();
  getDocument.mockReturnValueOnce({ promise: Promise.resolve({ numPages: 1, getPage }), destroy });
  const file = new File(["sample"], "posting.pdf", { type: "application/pdf" });
  expect(await extractTextFromFile(file, { maxPdfPages: JOB_PDF_PAGES })).toBe("[예시] 데이터 분석가\n\n필수 요건: SQL 및 데이터 시각화");
  expect(destroy).toHaveBeenCalledOnce();
});

it("제한을 넘긴 PDF는 페이지를 읽기 전에 종료한다", async () => {
  const getPage = vi.fn();
  const destroy = vi.fn();
  getDocument.mockReturnValueOnce({ promise: Promise.resolve({ numPages: JOB_PDF_PAGES + 1, getPage }), destroy });
  const file = new File(["sample"], "large.pdf", { type: "application/pdf" });
  await expect(extractTextFromFile(file, { maxPdfPages: JOB_PDF_PAGES })).rejects.toThrow("PDF_PAGE_LIMIT");
  expect(getPage).not.toHaveBeenCalled();
  expect(destroy).toHaveBeenCalledOnce();
});
