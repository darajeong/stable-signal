import { seoulDaysBetween } from "@/lib/schedule";
import type { Services, JobDiff } from "../interfaces";
import { JOBS, currentVersion, scheduledJobs } from "@/mocks/jobs";
import { COMPANIES, FINANCIALS, toSeparate } from "@/mocks/companies";
import { DISCLOSURES } from "@/mocks/disclosures";
import { QUESTIONS } from "@/mocks/interview";
import { analyzeJob, analyzeVersion, matchJob, parseJD } from "@/features/analysis";
import { ROLES } from "@/mocks/roles";

const latency = (min = 120, max = 380) => new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));

export const mockServices: Services = {
  jobs: {
    async searchJobs(f, day) {
      await latency();
      let list = day ? scheduledJobs(day) : [...JOBS];
      if (f.q) {
        const q = f.q.toLowerCase();
        list = list.filter((j) => {
          const co = COMPANIES.find((c) => c.id === j.companyId)!;
          return [co.name, j.title, j.department, ...j.keywords, ROLES[j.roleKey].name].join(" ").toLowerCase().includes(q);
        });
      }
      if (f.industry?.length) list = list.filter((j) => f.industry!.includes(COMPANIES.find((c) => c.id === j.companyId)!.industry));
      if (f.careerMax !== undefined) list = list.filter((j) => j.careerMin <= f.careerMax!);
      if (f.salaryMin) list = list.filter((j) => (j.salaryMax ?? 0) >= f.salaryMin!);
      if (f.location?.length) list = list.filter((j) => f.location!.some((l) => j.location.includes(l)));
      if (f.remote?.length) list = list.filter((j) => f.remote!.includes(j.remote));
      if (f.segment && f.segment !== "전체") list = list.filter((j) => j.segment === f.segment || j.segment === "무관");
      if (f.deadlineWithin) list = list.filter(j => {
        const days = seoulDaysBetween(new Date(), j.deadline);
        return days >= 0 && days <= f.deadlineWithin!;
      });
      if (f.sort === "최신순") list.sort((a, b) => b.postedAt.localeCompare(a.postedAt));
      else if (f.sort === "마감 임박순") list.sort((a, b) => a.deadline.localeCompare(b.deadline));
      else list.sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || b.postedAt.localeCompare(a.postedAt));
      return list;
    },
    async getJob(id) {
      await latency(60, 160);
      const j = JOBS.find((x) => x.id === id);
      if (!j) throw new Error("NOT_FOUND");
      return j;
    },
    async analyzeJob(input) {
      // 목록에 있는 공고(예시 공고 포함)는 이미 가진 데이터라 기다리지 않고 바로 보여 준다
      if (!input.jobId) await latency(400, 700);
      if (input.jobId) {
        const job = JOBS.find((j) => j.id === input.jobId)!;
        const co = COMPANIES.find((c) => c.id === job.companyId)!;
        return { analysis: analyzeJob(job), job, roleKey: job.roleKey, companyName: co.name, title: currentVersion(job).title, version: currentVersion(job) };
      }
      const text = input.text ?? "";
      const parsed = parseJD(text);
      const coName = parsed.companyName ?? COMPANIES.find((c) => text.includes(c.name))?.name ?? "입력한 기업";
      const analysis = { ...analyzeVersion(parsed.roleKey, parsed, coName, parsed.title), jobId: "custom" };
      return { analysis, parsed, roleKey: parsed.roleKey, companyName: coName, title: parsed.title, version: parsed };
    },
    async compareVersions(previousId, currentId): Promise<JobDiff> {
      await latency();
      const all = JOBS.flatMap((j) => j.versions);
      const previous = all.find((v) => v.id === previousId)!;
      const current = all.find((v) => v.id === currentId)!;
      const pReq = new Set(previous.required.map((r) => r.text));
      const cReq = new Set(current.required.map((r) => r.text));
      const cPref = new Set(current.preferred.map((r) => r.text));
      return {
        previous, current,
        added: [...cReq].filter((t) => !pReq.has(t)).concat(current.preferred.filter((r) => !previous.preferred.some((p) => p.text === r.text)).map((r) => `[우대] ${r.text}`)),
        removed: previous.preferred.filter((r) => !cPref.has(r.text)).map((r) => `[우대] ${r.text}`),
        movedToRequired: previous.preferred.filter((r) => !cPref.has(r.text) && current.required.some((q) => q.competencies.some((c) => r.competencies.includes(c)) && !pReq.has(q.text))).map((r) => r.text),
        note: current.changeNote,
      };
    },
  },
  career: { async match(args) { await latency(200, 450); return matchJob(args); } },
  companies: {
    async listCompanies(q) { await latency(); return q ? COMPANIES.filter((c) => (c.name + c.nameEn + c.industry).toLowerCase().includes(q.toLowerCase())) : COMPANIES; },
    async getCompany(id) { await latency(60, 140); const c = COMPANIES.find((x) => x.id === id); if (!c) throw new Error("NOT_FOUND"); return c; },
    async getFinancials(id, basis) { await latency(100, 260); const fs = FINANCIALS[id]; return basis === "별도" ? toSeparate(fs) : fs; },
  },
  dart: {
    async listDisclosures(companyId) { await latency(); return DISCLOSURES.filter((d) => d.companyId === companyId); },
    async getDisclosure(id) { await latency(60, 120); return DISCLOSURES.find((d) => d.id === id)!; },
  },
  interview: {
    async listQuestions(f) {
      await latency();
      return QUESTIONS.filter((q) => (!f.companyId || !q.companyId || q.companyId === f.companyId) && (!f.type || q.type === f.type) && (!f.interviewer || q.interviewer === f.interviewer));
    },
  },
};
