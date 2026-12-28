/**
 * 관심 공고 종합 리포트
 * 저장한 공고 여러 개를 한꺼번에 보고
 *  - 공통으로 나오는 요구사항 (예: "SQL — 5개 중 4개")
 *  - 지금 지원 가능한 포지션 vs 1~2년 준비 후 도전할 목표 포지션
 *  - 공부 우선순위 상위 5개
 * 를 계산한다.
 */
import type { CareerProfile, CompetencyKey, JobRequirement, Project, RoleKey } from "@/types";
import type { JobRecord } from "@/features/job-history";
import { matchJob, parseJD } from "@/features/analysis";
import { knownYears } from "@/features/career-years";
import { readiness, type Verdict } from "@/features/fit";
import { currentVersion, JOBS } from "@/mocks/jobs";
import { COMP_PREP, ROLE_PROFILE } from "@/mocks/role-insight";

export interface ReportPosting { id: string; label: string; roleKey: RoleKey; verdict: Verdict; score: number; met: number; total: number; rec: JobRecord }
export interface CommonReq { key: string; label: string; count: number; required: number; covered: number }
export interface StudyItem { label: string; why: string; how: string }

export function buildSavedReport(records: JobRecord[], projects: Project[], profile: CareerProfile) {
  const postings: ReportPosting[] = [];
  const freq = new Map<string, CommonReq>();
  const bump = (key: string, label: string, isReq: boolean, covered: boolean) => {
    const cur = freq.get(key) ?? { key, label, count: 0, required: 0, covered: 0 };
    cur.count += 1; if (isReq) cur.required += 1; if (covered) cur.covered += 1;
    freq.set(key, cur);
  };

  for (const rec of records) {
    let required: JobRequirement[] = [], preferred: JobRequirement[] = [], roleKey: RoleKey = rec.roleKey, careerMin = 0;
    const job = rec.jobId ? JOBS.find((j) => j.id === rec.jobId) : undefined;
    if (job) { const v = currentVersion(job); required = v.required; preferred = v.preferred; roleKey = job.roleKey; careerMin = job.careerMin; }
    else if (rec.text) { const p = parseJD(rec.text); required = p.required; preferred = p.preferred; roleKey = p.roleKey; careerMin = Math.max(0, ...required.map((r) => Number(r.text.match(/(\d+)\s*년\s*이상/)?.[1] ?? 0))); }
    else continue;
    const m = matchJob({ jobId: rec.jobId ?? rec.id, userId: profile.userId, roleKey, version: { required, preferred }, projects, profile });
    const r = readiness(m, profile, careerMin);
    postings.push({ id: rec.id, label: `${rec.companyName} · ${rec.title}`, roleKey, verdict: r.verdict, score: r.score, met: m.requiredMet, total: m.requiredTotal, rec });

    // 역량: 한 공고 안에서 같은 역량은 한 번만 센다
    const seen = new Set<CompetencyKey>();
    const status = new Map<CompetencyKey, boolean>();
    for (const x of [...m.required, ...m.preferred]) for (const c of x.req.competencies) status.set(c, (status.get(c) ?? false) || x.status === "충족");
    const reqComps = new Set(required.flatMap((x) => x.competencies));
    for (const c of [...required, ...preferred].flatMap((x) => x.competencies)) {
      if (seen.has(c)) continue; seen.add(c);
      bump(`c:${c}`, COMP_PREP[c]?.skill ?? c, reqComps.has(c), !!status.get(c));
    }
    // 기술·도구: 직무에서 핵심으로 쓰는 앞쪽 3개
    for (const t of ROLE_PROFILE[roleKey].tools.slice(0, 3)) {
      const name = t.replace(/\(.*\)/, "").trim();
      const has = projects.some((p) => !p.archived && p.tools.some((x) => x.toLowerCase().includes(name.split(/[·\s]/)[0].toLowerCase())));
      bump(`t:${name}`, name, false, has);
    }
    if (careerMin) bump("years", `경력 ${careerMin}년 이상`, true, (knownYears(profile) ?? 0) >= careerMin);
  }

  const total = postings.length;
  const common = [...freq.values()].sort((a, b) => b.count - a.count || b.required - a.required).filter((x) => x.count >= Math.min(2, total)).slice(0, 8);
  const study: StudyItem[] = [...freq.values()]
    .filter((x) => x.covered < x.count)
    .sort((a, b) => (b.count - b.covered) * 2 + b.required - ((a.count - a.covered) * 2 + a.required))
    .slice(0, 5)
    .map((x) => ({
      label: x.label,
      why: `${total}개 중 ${x.count}개 공고에 나와요 · 그중 ${x.count - x.covered}개에서 아직 근거가 부족해요`,
      how: x.key.startsWith("c:") ? COMP_PREP[x.key.slice(2) as CompetencyKey].prep : x.key === "years" ? "부족한 연차는 맡은 범위·성과 수치로 보완하고, 연차 조건이 낮은 공고부터 지원하기" : `${x.label} 활용 경험을 작은 결과물로 만들어 프로젝트에 연결하기`,
    }));
  const now = postings.filter((p) => p.verdict === "지금 지원 가능").sort((a, b) => b.score - a.score);
  const later = postings.filter((p) => p.verdict !== "지금 지원 가능").sort((a, b) => b.score - a.score);
  return { total, postings, common, study, now, later };
}
