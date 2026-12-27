import type { Resume, ResumeVersion } from "@/types";
import { uid } from "@/lib/utils";

export function appendResumeVersion(resume: Resume, entry: ResumeVersion): Resume {
  const history = resume.versions;
  const original = history.find((item) => item.source === "원본");
  const previous = entry.source === "복원" && history[0]?.html !== resume.html
    ? [{ id: uid("ver"), label: "복원 직전 문서", html: resume.html, createdAt: resume.updatedAt, source: "자동 저장" as const }, ...history]
    : history;
  const recent = [entry, ...previous].filter((item) => item.id !== original?.id);
  return {
    ...resume, html: entry.html, updatedAt: entry.createdAt,
    versions: original ? [...recent.slice(0, 39), original] : recent.slice(0, 40),
  };
}
