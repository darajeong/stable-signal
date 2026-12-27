import { expect, it } from "vitest";
import { startedPostings } from "@/features/my-posting";

it("'공고별 지원 준비'에는 지원서를 쓰기 시작한 공고만 모은다", () => {
  const rec = (id: string, over = {}) => ({ id, kind: "custom", companyName: "가상상점", title: id, roleKey: "pm", text: "공고 글", segment: "경력", at: "2026-12-28T00:00:00Z", saved: false, requiredMet: 0, requiredTotal: 0, ...over });
  const d = { jobHistory: [rec("분석만"), rec("쓰는 중"), rec("메일로 시작", { brief: { picks: [] } }), rec("예시", { kind: "catalog" })], careerSheets: { "record:쓰는 중": {} }, coverLetters: [], resumes: [] };
  expect(startedPostings(d as unknown as Parameters<typeof startedPostings>[0]).map((r) => r.id)).toEqual(["쓰는 중", "메일로 시작"]);
});
