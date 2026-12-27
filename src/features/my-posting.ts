/**
 * 직접 넣은 공고(메일로 온 공고 포함)로 서류와 면접까지 이어 가기.
 * 예시 공고는 ?job=공고id(job-journey.ts)로 이어지고, 직접 넣은 공고는 분석 기록의 id를 ?record= 로 싣는다.
 */
import type { UserData } from "@/stores/data";
import { COMPANIES } from "@/mocks/companies";
import { parseJD } from "@/features/analysis";
import { recordId, upsertRecord, type JobRecord } from "@/features/job-history";
import { judgeText } from "@/features/real-jobs/record";
import { hidePersonal, postingOf, type AiPosting } from "@/features/site-ai/client";
import type { MailPick, MailPosting } from "@/features/backend/mails";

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

const same = (a: string, b: string) => a.replace(/\s+/g, "") === b.replace(/\s+/g, "");
/** 메일에서 고른 공고로 만든 기록. 주소가 같거나, 회사와 제목이 같은 것. 공고 글까지 넣은 기록부터 찾는다 */
export function recordOf(history: JobRecord[] | undefined, p: MailPosting): JobRecord | undefined {
  const mine = (history ?? []).filter((r) => r.kind === "custom" && r.text && (
    (!!r.source?.url && (r.source.url === p.link || r.source.url === p.found?.url)) || (same(r.companyName, p.company) && same(r.title, p.title))));
  return mine.find((r) => !r.brief) ?? mine[0];
}

/** 공고 글이 없어도 경력기술서를 시작할 수 있게, 메일에 적힌 것만으로 만든 기록. reasons는 메일과 비교할 때 맞았던 점 */
export function briefRecord(d: Pick<UserData, "userId" | "projects" | "profile">, p: MailPosting, source: string, reasons: MailPick["reasons"] = []): Omit<JobRecord, "saved"> {
  const text = [postingLabel(p), p.place && `근무 지역: ${p.place}`, p.career && `경력: ${p.career}`].filter(Boolean).join("\n");
  const { roleKey, match } = judgeText(d, { company: p.company, title: p.title, text });
  // 서버에 맡긴 경력 요약의 이름(mail-pick.ts)으로 돌아온다
  const picks = reasons.flatMap((r) => { const project = r.from && d.projects.find((x) => !x.archived && hidePersonal(x.name.trim()).slice(0, 200) === r.from); return project ? [{ id: project.id, why: r.text }] : []; });
  return {
    id: recordId({ text }), kind: "custom", via: "direct", companyName: p.company, title: p.title, roleKey, text, segment: d.profile.segment || "경력",
    ...(p.link && { source: { source, url: p.link, company: p.company } }), at: new Date().toISOString(), requiredMet: match.requiredMet, requiredTotal: match.requiredTotal,
    brief: { picks: picks.filter((x, i) => picks.findIndex((y) => y.id === x.id) === i) },
  };
}

/** 기록을 넣는다. 메일만 보고 시작했던 공고에 글을 넣은 것이면 그 기록을 바꾸고, 써 둔 경력기술서를 옮긴다. 맞는 프로젝트는 공고 글로 다시 고르게 비워 둔다 */
export function putRecord(d: Pick<UserData, "jobHistory" | "careerSheets" | "careerTarget">, rec: Omit<JobRecord, "saved"> & { saved?: boolean }): Partial<Pick<UserData, "jobHistory" | "careerSheets" | "careerTarget">> {
  const old = rec.brief ? undefined : (d.jobHistory ?? []).find((r) => r.brief && r.id !== rec.id && ((!!r.source?.url && r.source.url === rec.source?.url) || (same(r.companyName, rec.companyName) && same(r.title, rec.title))));
  if (!old) return { jobHistory: upsertRecord(d.jobHistory, rec) };
  const from = `record:${old.id}`, to = `record:${rec.id}`, { [from]: plan, ...sheets } = d.careerSheets ?? {};
  return {
    jobHistory: upsertRecord(d.jobHistory?.filter((r) => r.id !== old.id), rec),
    ...(plan && { careerSheets: { ...sheets, [to]: sheets[to] ?? { ...plan, match: undefined } } }),
    ...(d.careerTarget === from && { careerTarget: to }),
  };
}

/** 지원 준비를 시작한 공고: 경력기술서나 자기소개서를 쓰기 시작한 것. 최근 것부터 */
export function startedPostings(d: Pick<UserData, "jobHistory" | "careerSheets" | "coverLetters" | "resumes">): JobRecord[] {
  return (d.jobHistory ?? []).filter((r) => r.kind === "custom" && !!r.text && (!!r.brief || !!d.careerSheets?.[`record:${r.id}`] || !!myPostingFor(d, r.id)?.coverLetter));
}
