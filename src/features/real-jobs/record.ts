/** 공고 본문을 내 경력과 맞춰 보고, 관심 공고(job-history.ts)에 넣을 줄로 만든다. AI를 부르지 않는다 */
import { matchJob, parseJD } from "@/features/analysis";
import { recordId, type JobRecord } from "@/features/job-history";
import { JOB_TEXT_LIMIT } from "@/features/job-import/input";
import { customPosting } from "@/features/resume-focus";
import type { UserData } from "@/stores/data";
import type { RealJob } from "./boards";

type Me = Pick<UserData, "userId" | "projects" | "profile">;
export function judgeText(d: Me, o: { company: string; title: string; text: string }) {
  const roleKey = parseJD(o.text).roleKey, version = customPosting({ companyName: o.company, jobTitle: o.title, jdText: o.text }).versions[0];
  return { roleKey, match: matchJob({ jobId: "custom", userId: d.userId, roleKey, version, projects: d.projects, profile: d.profile }) };
}

/** 제목 앞에 회사 이름을 또 적어 둔 공고가 있다. '[쿠팡] …' */
export const jobTitleOf = (job: Pick<RealJob, "company" | "title">) => job.title.replace(`[${job.company}]`, "").trim() || job.title;

/** 같은 공고로 저장해 둔 줄. 공고 분석에서 저장했어도 같은 주소면 같은 공고다 */
export const savedRecord = (list: JobRecord[] | undefined, job: Pick<RealJob, "url">) => (list ?? []).find((r) => r.saved && r.source?.url === job.url);

/** 분석하지 않고 저장만 한 공고. at이 비어 있으면 화면에 '분석'했다고 적지 않는다 */
export function realRecord(d: Me, job: RealJob, posting: { source: string; company?: string; text: string }): Omit<JobRecord, "saved"> {
  const title = jobTitleOf(job), { roleKey, match } = judgeText(d, { company: job.company, title, text: posting.text });
  return {
    id: recordId({ text: posting.text }), kind: "custom", via: "search", companyName: job.company, title, roleKey: job.role ?? roleKey, text: posting.text.slice(0, JOB_TEXT_LIMIT),
    segment: job.entry ? "신입" : job.years ? "경력" : d.profile.segment || "경력", source: { source: posting.source, url: job.url, company: posting.company }, at: "", requiredMet: match.requiredMet, requiredTotal: match.requiredTotal,
  };
}
