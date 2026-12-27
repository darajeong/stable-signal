/**
 * 직접 넣은 공고(메일로 온 공고 포함)로 서류와 면접까지 이어 가기.
 * 예시 공고는 ?job=공고id(job-journey.ts)로 이어지고, 직접 넣은 공고는 분석 기록의 id를 ?record= 로 싣는다.
 */
import type { UserData } from "@/stores/data";
import { COMPANIES } from "@/mocks/companies";
import { parseJD } from "@/features/analysis";
import type { JobRecord } from "@/features/job-history";
import { postingOf, type AiPosting } from "@/features/site-ai/client";
import type { MailPosting } from "@/features/backend/mails";

export interface MyPosting {
  record: JobRecord;
  /** 문서를 묶는 회사 id. 기업 분석에 없는 회사는 'custom:회사명' */
  companyId: string;
  posting: AiPosting;
  coverLetter?: UserData["coverLetters"][number];
  resume?: UserData["resumes"][number];
}

export const withRecord = (path: string, id: string) => `${path}${path.includes("?") ? "&" : "?"}record=${encodeURIComponent(id)}`;

export function myPostingFor(d: Pick<UserData, "jobHistory" | "coverLetters" | "resumes">, id: string | null | undefined): MyPosting | undefined {
  const record = id ? (d.jobHistory ?? []).find((r) => r.id === id && r.kind === "custom" && !!r.text) : undefined;
  if (!record) return undefined;
  const known = COMPANIES.find((c) => c.name === record.companyName)?.id;
  const companyId = known ?? `custom:${record.companyName}`;
  return {
    record, companyId,
    posting: postingOf({ companyName: record.companyName, title: record.title, version: parseJD(record.text!), companyId: known, text: record.text }),
    coverLetter: d.coverLetters.filter((c) => c.companyId === companyId && c.jobTitle === record.title && c.text.trim()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0],
    resume: d.resumes.find((r) => r.custom?.companyName === record.companyName && r.custom.jobTitle === record.title),
  };
}

/** 붙여넣은 본문 앞에 붙이는 이름표. 본문만 복사해 와도 어느 회사의 어떤 공고인지 안다 */
export const postingLabel = (p: Pick<MailPosting, "company" | "title">) => [p.company && `[회사] ${p.company}`, `[포지션] ${p.title}`].filter(Boolean).join("\n");

/** 메일에서 고른 공고를 이미 분석했으면 그 기록. 주소가 같거나, 회사와 제목이 같은 것 */
export function recordOf(history: JobRecord[] | undefined, p: MailPosting): JobRecord | undefined {
  const same = (a: string, b: string) => a.replace(/\s+/g, "") === b.replace(/\s+/g, "");
  return (history ?? []).filter((r) => r.kind === "custom" && r.text).find((r) =>
    (!!r.source?.url && (r.source.url === p.link || r.source.url === p.found?.url)) || (same(r.companyName, p.company) && same(r.title, p.title)));
}
