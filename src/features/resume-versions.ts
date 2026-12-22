import type { JobPosting, Resume, ResumeVersion } from "@/types";
import { uid } from "@/lib/utils";
import { co } from "@/lib/lookup";
import type { UserData } from "@/stores/data";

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

export function prepareResumeDraft(d: Pick<UserData, "resumes" | "applications" | "userId">, job: JobPosting) {
  const existing = d.resumes.find((resume) => resume.jobId === job.id && resume.kind === "경력기술서");
  if (existing) return { resume: existing, resumes: d.resumes };
  const master = d.resumes.find((resume) => !resume.jobId && resume.kind === "경력기술서");
  if (!master) return { resume: undefined, resumes: d.resumes };
  const updatedAt = new Date().toISOString();
  const resume: Resume = {
    id: uid("resume"), userId: d.userId, kind: "경력기술서", jobId: job.id,
    applicationId: d.applications.find((application) => application.jobId === job.id)?.id,
    title: `${co(job.companyId).name} ${job.title} 경력기술서`, html: master.html, updatedAt,
    versions: [{ id: uid("ver"), label: "마스터에서 시작", html: master.html, createdAt: updatedAt, source: "원본" }],
  };
  return { resume, resumes: [...d.resumes, resume] };
}
