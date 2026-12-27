/** 실제 공고 목록과 본문을 화면에서 가져온다. 공고 검색과 경력기술서의 공고 고르기가 쓴다 */
import type { ImportedJob } from "@/features/job-import/parse";
import { COMPANIES } from "@/mocks/companies";
import type { RealJob, RealJobs } from "./boards";

async function load(): Promise<RealJobs> {
  const response = await fetch("/api/real-jobs");
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}
export const REAL_JOBS = { queryKey: ["real-jobs"], queryFn: load, staleTime: 10 * 60_000, retry: 1 };

/** Lever·Ashby는 회사 이름 대신 영어 주소를 준다. 읽기 좋은 이름으로 바꿔 분석에 넘긴다 */
function withName(posting: ImportedJob, job: RealJob) {
  if (posting.source === "Greenhouse") return posting;
  const company = COMPANIES.find((c) => c.name === job.company)?.nameEn ?? job.company;
  return { ...posting, company, text: posting.text.replace(/^\[[^\]]*\]/, `[${company}]`) };
}

/** 공고 하나의 본문. 못 가져오면 까닭을 담은 Error를 던진다 */
export async function importRealJob(job: RealJob): Promise<ImportedJob> {
  const response = await fetch(`/api/job-import?url=${encodeURIComponent(job.importUrl)}`).catch(() => null);
  if (!response) throw new Error("공고를 불러오지 못했어요. 잠시 후 다시 눌러 주세요.");
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.text !== "string") throw new Error(body.detail ?? "공고를 불러오지 못했어요.");
  return withName(body as ImportedJob, job);
}
