import { expect, it } from "vitest";
import type { Resume, ResumeVersion } from "@/types";
import { appendResumeVersion, prepareResumeDraft } from "@/features/resume-versions";
import { JOBS } from "@/mocks/jobs";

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

it("삼성전자 초안을 마스터에서 만들고 같은 공고를 다시 열 때 재사용한다", () => {
  const job = JOBS.find((item) => item.id === "samsung-gbs")!;
  const data = { userId: "dara", resumes: [master], applications: [] };
  const next = prepareResumeDraft(data, job);
  expect(next.resume).toMatchObject({ jobId: job.id, html: master.html, title: "삼성전자 글로벌 사업 전략 경력기술서" });
  expect(next.resumes[0]).toBe(master);
  expect(prepareResumeDraft({ ...data, resumes: next.resumes }, job)).toEqual(next);
});
