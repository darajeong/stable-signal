import { expect, it } from "vitest";
import { readingOf, withoutDoc } from "@/features/ingest";
import type { CareerDocument, Project } from "@/types";

const doc = (id: string, more: Partial<CareerDocument> = {}) => ({ id, userId: "me-1", name: `${id}.pdf`, kind: "경력기술서", size: 1, mime: "application/pdf", uploadedAt: "2026-12-28T00:00:00Z", status: "분석 완료", inUse: true, simulated: false, extractedText: "글", ...more }) as CareerDocument;
const p = (id: string, evidence: string[], archived = false) => ({ id, evidence, archived }) as unknown as Project;

it("자료를 빼면 그 자료에서만 나온 프로젝트를 삭제하고, 나머지는 남긴다", () => {
  const got = withoutDoc({ documents: [doc("a"), doc("b")], projects: [p("1", ["a"]), p("2", ["a"], true), p("3", ["a", "b"]), p("4", ["b"]), p("5", [])] }, "a");
  expect(got.projects.map((x) => [x.id, x.evidence])).toEqual([["3", ["b"]], ["4", ["b"]], ["5", []]]);
  expect([got.deleted, got.kept]).toEqual([2, 1]);
});
it("남은 자료를 꺼 두었으면 삭제하지 않고 숨긴다", () => {
  const got = withoutDoc({ documents: [doc("a"), doc("b", { inUse: false })], projects: [p("1", ["a", "b"])] }, "a");
  expect(got.projects[0]).toMatchObject({ evidence: ["b"], archived: true });
});
it("다 읽은 자료, 저절로 이어 읽을 자료, 기다려도 안 될 자료를 가른다", () => {
  const got = readingOf([doc("끝"), doc("일부", { failed: "막힘", tries: 1 }), doc("깃허브", { failed: "막힘", waitUntil: "2026-12-28T06:00:00Z", status: "링크", extractedText: undefined, url: "https://github.com/x" }), doc("권한", { failed: "허락 필요", status: "링크" }), doc("끔", { inUse: false }), doc("예시", { simulated: true })]);
  expect([got.all.length, got.read.map((x) => x.id), got.soon.map((x) => x.id), got.stuck.map((x) => x.id)]).toEqual([4, ["끝"], ["일부", "깃허브"], ["권한"]]);
});
