/**
 * 로그인한 사람의 지원 건. 예시 공고(mocks/jobs)가 아니라 직접 고르거나 적은 실제 공고를 담는다 (12/28 다라).
 * 회사·제목·주소는 지원 건의 posting에 있고, 공고 글까지 넣었으면 분석 기록(jobHistory)과 이어진다.
 */
import { APP_STAGES, type Application, type AppStage } from "@/types";
import { COMPANIES } from "@/mocks/companies";
import { bareName, isCorpCode, NAMED } from "@/features/dart/data";
import type { JobRecord } from "@/features/job-history";
import { uid } from "@/lib/utils";
import type { UserData } from "@/stores/data";

export interface ApplicationInput { company: string; title: string; url?: string; deadline?: string; recordId?: string; stage?: AppStage }
type Mine = Pick<UserData, "userId" | "applications" | "companyNames" | "foundCompanies">;

const flat = (text: string) => bareName(text).replace(/\s+/g, "").toLowerCase();
const same = (a: string, b: string) => flat(a) === flat(b);

/** 기업 분석에 있는 회사면 그 id, 없으면 'custom:회사명' */
export function companyIdOf(d: Pick<Mine, "companyNames" | "foundCompanies">, company: string): string {
  const id = COMPANIES.find((c) => same(c.name, company))?.id
    ?? Object.entries(NAMED).find(([, c]) => same(c.name, company))?.[0]
    ?? Object.entries(d.foundCompanies ?? {}).find(([, c]) => same(c.name, company))?.[0]
    ?? Object.entries(d.companyNames ?? {}).find(([, name]) => same(name, company))?.[0];
  return id ?? `custom:${company}`;
}
/** 기업 분석 화면 주소. 분석할 수 없는 회사면 없다 */
export const companyPage = (companyId: string) => (COMPANIES.some((c) => c.id === companyId) || isCorpCode(companyId) ? `/companies/${companyId}` : undefined);

/** 공고 주소는 http(s)만 */
export function cleanUrl(text = ""): string | undefined {
  try { const url = new URL(text.trim()); return /^https?:$/.test(url.protocol) ? url.href : undefined; } catch { return undefined; }
}

/** 이미 지원 현황에 있는 같은 공고. 분석 기록이나 주소가 같거나, 회사와 제목이 같은 것 */
export function findApplication(apps: Application[], o: Pick<ApplicationInput, "company" | "title" | "url" | "recordId">): Application | undefined {
  return apps.find((a) => a.posting && ((!!o.recordId && a.posting.recordId === o.recordId) || (!!o.url && a.posting.url === o.url) || (same(a.posting.company, o.company) && same(a.posting.title, o.title))));
}

export function makeApplication(d: Mine, o: ApplicationInput, now = new Date().toISOString()): Application {
  const id = `app-${uid("my")}`, stage = o.stage ?? "관심 기업", company = o.company.trim(), title = o.title.trim();
  return {
    id, userId: d.userId, jobId: `my:${id}`, companyId: companyIdOf(d, company), stage, jobVersion: 1, createdAt: now, updatedAt: now, deadline: o.deadline ?? "", starred: false, notes: "",
    history: [{ at: now, to: stage }], aiStatus: "최신", hrMails: [], posting: { company, title, url: cleanUrl(o.url), recordId: o.recordId },
  };
}

/** 분석 기록으로 지원 건 만들기 */
export const inputOf = (r: JobRecord): ApplicationInput => ({ company: r.companyName, title: r.title, url: r.source?.url, recordId: r.id });

/** 단계를 옮기고 이력에 남긴다. 예시 자료처럼 시그의 작업을 꾸며 내지 않는다 */
export function moveStage(a: Application, to: AppStage, now = new Date().toISOString()): Application {
  if (a.stage === to || !APP_STAGES.includes(to)) return a;
  return { ...a, stage: to, updatedAt: now, history: [...a.history, { at: now, from: a.stage, to }] };
}

/** 이 지원 건의 공고 글을 분석한 기록. 공고 글을 새로 넣으면 id가 바뀌므로 주소와 이름으로도 찾는다 */
export function recordFor(history: JobRecord[] | undefined, a: Application): JobRecord | undefined {
  const p = a.posting;
  if (!p) return undefined;
  const mine = (history ?? []).filter((r) => r.kind === "custom" && !!r.text), whole = mine.filter((r) => !r.brief);
  const match = (list: JobRecord[]) => list.find((r) => r.id === p.recordId) ?? list.find((r) => !!p.url && r.source?.url === p.url) ?? list.find((r) => same(r.companyName, p.company) && same(r.title, p.title));
  return match(whole) ?? match(mine);
}

/** 지원 건을 지운다. 캘린더 일정은 남기고 연결만 푼다. 그 지원 건의 오퍼는 함께 지운다 */
export function dropApplication(d: Pick<UserData, "applications" | "calendar" | "offers">, id: string): Pick<UserData, "applications" | "calendar" | "offers"> {
  return {
    applications: d.applications.filter((a) => a.id !== id),
    calendar: d.calendar.map((c) => (c.applicationId === id ? { ...c, applicationId: undefined } : c)),
    offers: d.offers.filter((o) => o.applicationId !== id),
  };
}
