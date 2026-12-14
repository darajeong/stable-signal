import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";

export const co = (id?: string) => COMPANIES.find((c) => c.id === id)!;
export const job = (id?: string) => JOBS.find((j) => j.id === id)!;
export const roleName = (jobId: string) => ROLES[job(jobId).roleKey].name;
