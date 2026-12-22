import { expect, it } from "vitest";
import { coverLetterBlocks, coverLetterForJob, coverLetterHref, fitLength, type CoverLetterDocument } from "@/features/cover-letter";
import { generateHeadlines } from "@/features/headlines";
import { JOBS } from "@/mocks/jobs";
import { PROJECTS } from "@/mocks/users";

it("같은 기업의 다른 공고에 저장된 문서를 섞지 않고 이전 문서도 열 수 있다", () => {
  const legacy: CoverLetterDocument = { id: "legacy", companyId: "samsung", question: "지원 동기", limit: 800, text: "저장한 본문", updatedAt: "2026-12-20" };
  const strategy = JOBS.find((job) => job.id === "samsung-gbs")!;
  const other = JOBS.find((job) => job.companyId === "samsung" && job.id !== strategy.id)!;
  const saved = { ...legacy, id: "s1", jobId: strategy.id };
  expect(coverLetterForJob([legacy, saved], strategy)?.id).toBe("s1");
  expect(coverLetterForJob([legacy, saved], other)).toBeUndefined();
  expect(coverLetterHref(saved)).toBe("/studio/cover-letter?id=s1&job=samsung-gbs");
  expect(coverLetterHref(legacy)).toBe("/studio/cover-letter?id=legacy&job=samsung-gbs");
});

it("본문에 실제로 쓰인 경험에만 헤드라인 근거를 붙인다", () => {
  const project = PROJECTS.find((item) => item.id === "p-sea")!;
  const options = { value: "시장 조사", exclude: [], mood: "", count: 4, lang: "ko" as const, useQuote: false, styles: ["진중함" as const], seed: 1, projects: [project] };
  expect(generateHeadlines({ ...options, body: project.name })[0]).toMatchObject({ projectId: project.id });
  expect(generateHeadlines({ ...options, body: "다른 경험" }).some((item) => item.projectId)).toBe(false);
});

it("공백 제외 제한으로 조정해도 소제목과 문단 경계를 지킨다", () => {
  const text = "[근거로 설득]\n\n첫 문장입니다. 다음 문장입니다.";
  expect(fitLength(text, 14, "withoutSpace")).toBe("[근거로 설득]\n\n첫 문장입니다.");
  expect(coverLetterBlocks("[제목]\n지원한 이유는 <경험>입니다.")).toEqual([{ tag: "h1", text: "제목" }, { tag: "p", text: "지원한 이유는 <경험>입니다." }]);
});
