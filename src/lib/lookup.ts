import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import type { Application } from "@/types";

export const co = (id?: string) => COMPANIES.find((c) => c.id === id)!;
export const job = (id?: string) => JOBS.find((j) => j.id === id)!;
export const roleName = (jobId: string) => ROLES[job(jobId).roleKey].name;

/** 지원 건의 회사와 공고 이름. 실제 공고(posting)와 예시 공고를 같은 모양으로 준다 */
export function appInfo(a: Pick<Application, "companyId" | "jobId" | "posting">) {
  const c = COMPANIES.find((x) => x.id === a.companyId);
  const name = a.posting?.company ?? c?.name ?? "회사", title = a.posting?.title ?? JOBS.find((x) => x.id === a.jobId)?.title ?? "공고";
  return { name, title, color: c?.color ?? "#71717a", label: `${name} · ${title}` };
}
