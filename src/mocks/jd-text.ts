/**
 * 공고 원문(JD) 조립 — 예시 공고 전용.
 * 실제 서비스에서는 사람인·잡코리아 API의 JD 본문을 그대로 쓰고, 이 함수는 쓰지 않는다.
 */
import type { JobPosting } from "@/types";
import { COMPANIES } from "./companies";
import { currentVersion } from "./jobs";
import { hiringProcess, JD_DETAIL } from "./jd-detail";

const ymd = (iso: string) => iso.slice(0, 10).replaceAll("-", ".");
const clean = (s: string) => s.replace(/\s*\(가상 시나리오\)\.?/g, "").trim();

export interface JdSection { title: string; lines: string[]; kind?: "list" | "text" | "steps" }

export function jobPostingSections(job: JobPosting): { head: string; sub: string; sections: JdSection[] } {
  const v = currentVersion(job);
  const co = COMPANIES.find((c) => c.id === job.companyId)!;
  const d = JD_DETAIL[job.id];
  const career = job.careerMin === 0 ? "신입" : `경력 ${job.careerMin}년 이상${job.careerMax ? ` (${job.careerMax}년 이하 우대)` : ""}`;
  const salary = job.salaryMin && job.salaryMax ? `${job.salaryMin.toLocaleString()}~${job.salaryMax.toLocaleString()}만 원 (경력·역량에 따라 협의)` : "회사 내규에 따름 (면접 후 협의)";
  return {
    head: `[${co.name}] ${v.title}`,
    sub: `${job.department} · ${job.workType} · ${career}`,
    sections: [
      { title: "회사 소개", kind: "text", lines: [clean(co.summary), `주요 사업: ${co.businessModel}`] },
      ...(d ? [{ title: "포지션 소개", kind: "text" as const, lines: [d.intro, d.team] }] : []),
      { title: "담당 업무", kind: "list", lines: v.responsibilities },
      { title: "자격 요건", kind: "list", lines: v.required.map((r) => r.text) },
      { title: "우대 사항", kind: "list", lines: v.preferred.map((r) => r.text) },
      { title: "근무 조건", kind: "list", lines: [`고용 형태: ${job.workType}`, `경력: ${career}`, `근무지: ${job.location}`, `근무 형태: ${job.remote}`, `연봉: ${salary}`] },
      { title: "전형 절차", kind: "steps", lines: hiringProcess(job.roleKey, job.companyId) },
      { title: "제출 서류", kind: "text", lines: [v.documents ? v.documents.join(", ") : "공고에 표기 없음"] },
      { title: "접수 기간", kind: "text", lines: [`${ymd(v.publishedAt)} ~ ${ymd(v.deadline)} (채용 시 조기 마감될 수 있어요)`] },
    ],
  };
}
