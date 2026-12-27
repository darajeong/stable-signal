import { expect, it } from "vitest";
import type { Resume, ResumeVersion } from "@/types";
import { appendResumeVersion } from "@/features/resume-versions";

const original: ResumeVersion = { id: "original", label: "원본", html: "<p>원본</p>", createdAt: "2026-12-01", source: "원본" };
const master: Resume = { id: "master", userId: "dara", kind: "경력기술서", title: "마스터", html: original.html, updatedAt: original.createdAt, versions: [original] };

it("기록 한도를 넘겨도 원본을 유지하고 복원 직전 자동 저장 내용도 남긴다", () => {
  let resume = master;
  for (let i = 0; i < 44; i++) resume = appendResumeVersion(resume, {
    id: `save-${i}`, html: `<p>${i}</p>`, label: "수동 저장", createdAt: "2026-12-20", source: "직접 수정",
  });
  const restored = appendResumeVersion({ ...resume, html: "<p>자동 저장</p>" }, {
    id: "restore", html: original.html, label: "원본 복구", createdAt: "2026-12-21", source: "복원",
  });
  expect(restored.versions).toHaveLength(40);
  expect(restored.versions[0]?.id).toBe("restore");
  expect(restored.versions[1]?.html).toBe("<p>자동 저장</p>");
  expect(restored.versions.at(-1)).toEqual(original);
  expect(restored.html).toBe(original.html);
});
