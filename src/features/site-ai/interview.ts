/** 면접 AI에 보낼 글 만들기. 예상 질문 화면과 모의 면접 화면이 같은 글을 보내면 결과도 같이 쓴다. */
import type { CareerProfile } from "@/types";
import type { UserData } from "@/stores/data";
import type { Journey } from "@/features/job-journey";
import { COMPANIES } from "@/mocks/companies";
import { careerDocs, trim, type RagDoc } from "@/features/rag/docs";
import { withoutPersonal } from "@/features/career-intro";
import { blocksToMarkdown, htmlToBlocks } from "@/features/resume";
import { postingOf, textDoc, type AiPosting } from "./client";

export const TAILORED_COUNT = 6;

export const journeyPosting = (j: Journey): AiPosting => postingOf({ companyName: j.company.name, title: j.version.title, version: j.version, companyId: j.company.id });

/** 공고를 고르지 않았을 때: 기업만 고르면 기업 자료로, 아니면 내 경험만으로 묻는다 */
export function companyPosting(companyId: string, role: string): AiPosting | null {
  const co = COMPANIES.find((c) => c.id === companyId);
  return co ? postingOf({ companyName: co.name, title: role || "희망 직무", version: { responsibilities: [], required: [], preferred: [] }, companyId }) : null;
}

export function interviewDocs(d: Pick<UserData, "projects" | "profile">, j?: Pick<Journey, "coverLetter" | "resume">): RagDoc[] {
  const mine: RagDoc[] = [];
  if (j?.coverLetter?.text.trim()) mine.push(textDoc("cover-letter", "이 공고에 쓴 자기소개서", `문항: ${j.coverLetter.question}\n${j.coverLetter.text}`));
  if (j?.resume) mine.push(textDoc("resume", "이 공고에 쓴 경력기술서", blocksToMarkdown(htmlToBlocks(withoutPersonal(j.resume.html)))));
  return trim([...mine.filter((x) => x.text), ...careerDocs(d.projects, d.profile)]);
}

export function questionsBody(o: { documents: RagDoc[]; posting?: AiPosting | null; count: number; type?: string; interviewer?: string; difficulty?: string; profile: CareerProfile; projectsOnly?: boolean; moveReason?: string }) {
  return {
    posting: o.posting ?? null, documents: o.documents, count: o.count, type: o.type || "혼합", interviewer: o.interviewer ?? "", difficulty: o.difficulty ?? "보통",
    target_role: (o.profile.desiredRoles[0] ?? "").slice(0, 100), projects_only: !!o.projectsOnly, move_reason: (o.moveReason ?? "").slice(0, 500),
  };
}
