/**
 * 희망 조건 → 공고 알림 판단 (사건 1: 새 공고·공고 변경).
 * 내 프로필 › 희망 조건이 기준이고, 엔진(engine.ts)과 프로필 화면의 미리보기가 같은 함수를 쓴다.
 *
 * 판단 순서
 *  1. 희망 직무와 다르면 → 조용히 제외 (NOT_RELEVANT)
 *  2. 관심 기업이거나 이미 지원 관리에 올린 공고면 지역·근무 형태·규모는 보지 않는다 (내가 고른 곳은 조건이 달라도 알린다)
 *  3. 근무 지역 · 근무 형태 · 기업 규모가 다르면 → 조용히 제외 (PREF_*)
 *  4. 공고 연봉 상한이 희망 연봉보다 낮으면 → 확인 필요 (PREF_SALARY · HOLD)
 *  5. 통과하면 → 알림. 꼭 필요한 조건·관심 산업은 걸러내지 않고, 맞으면 이유에 표시만 한다.
 */
import type { CareerProfile, Company, JobPosting } from "@/types";
import { COMPANIES } from "@/mocks/companies";
import { ROLES } from "@/mocks/roles";

export type PrefCode = "NOT_RELEVANT" | "PREF_LOCATION" | "PREF_WORKSTYLE" | "PREF_COMPANY_SIZE" | "PREF_SALARY";
export type PrefDecision = "알림" | "조용히 제외" | "확인 필요";

export interface PrefResult {
  decision: PrefDecision;
  code?: PrefCode;
  /** 화면·기록에 남길 한 줄 이유 */
  detail: string;
  /** 관심 기업이라 지역·근무 형태·규모 조건을 건너뛰었는지 */
  interest: boolean;
  /** 지원 관리에 올린 공고라 조건을 건너뛰었는지 */
  applied: boolean;
  /** 맞은 '꼭 필요한 조건'·관심 산업 */
  hits: string[];
}

export const PREF_LABEL: Record<PrefCode, string> = {
  NOT_RELEVANT: "희망 직무와 다름",
  PREF_LOCATION: "희망 지역과 다름",
  PREF_WORKSTYLE: "희망 근무 형태와 다름",
  PREF_COMPANY_SIZE: "희망 기업 규모와 다름",
  PREF_SALARY: "연봉이 희망보다 낮음",
};

type Prefs = Pick<CareerProfile, "desiredRoles" | "interestCompanies" | "locations" | "workStyle" | "companySize" | "desiredSalary" | "mustHaves" | "industries">;

export function roleMatches(p: Pick<CareerProfile, "desiredRoles">, job: JobPosting) {
  const role = ROLES[job.roleKey].name;
  return p.desiredRoles.some((r) => role.includes(r) || r.includes(role));
}

/** 직원 수로 본 기업 규모. 유니콘·외국계는 상장 여부로 짐작한다 */
export function companySize(c: Company): "대기업" | "중견" | "스타트업" {
  return c.employees >= 1000 ? "대기업" : c.employees >= 300 ? "중견" : "스타트업";
}
function sizeMatches(sizes: string[], c: Company) {
  if (!sizes.length) return true;
  if (sizes.includes(companySize(c))) return true;
  if (sizes.includes("유니콘") && c.market === "비상장") return true;
  if (sizes.includes("외국계") && c.market === "NYSE") return true;
  return false;
}

/** '서울'은 '서울 강남구'와, '경기 성남시'는 '경기 성남시'와 맞는다. '원격'은 원격 근무 공고와 맞는다 */
export function locationMatches(locs: string[], job: JobPosting) {
  if (!locs.length) return true;
  return locs.some((l) => (l === "원격" ? job.remote === "원격" : job.location.startsWith(l) || l.startsWith(job.location)));
}

/** 출근을 고르면 모두 괜찮고, 하이브리드는 하이브리드·원격, 원격은 원격만 */
export function workStyleMatches(styles: string[], remote: JobPosting["remote"]) {
  if (!styles.length) return true;
  if (styles.includes(remote)) return true;
  if (remote === "원격" && styles.includes("하이브리드")) return true;
  if (styles.includes("출근")) return true;
  return false;
}

export function judgePosting(p: Prefs, job: JobPosting, opts: { appliedJobIds?: string[] } = {}): PrefResult {
  const co = COMPANIES.find((c) => c.id === job.companyId);
  const role = ROLES[job.roleKey].name;
  const interest = p.interestCompanies.includes(job.companyId);
  const applied = !!opts.appliedJobIds?.includes(job.id);
  const text = `${job.title} ${job.summary} ${job.keywords.join(" ")} ${co?.industry ?? ""} ${co?.summary ?? ""}`;
  const hits = [...p.mustHaves, ...p.industries].filter((m) => m.split(/[·,\s/]+/).filter((w) => w.length >= 2).some((w) => text.includes(w)));
  const base = { interest, applied, hits };

  if (!roleMatches(p, job)) return { ...base, decision: "조용히 제외", code: "NOT_RELEVANT", detail: `${role} 공고 · 희망 직무(${p.desiredRoles.join("·") || "없음"})와 달라요` };
  if (!interest && !applied && co) {
    if (!locationMatches(p.locations, job)) return { ...base, decision: "조용히 제외", code: "PREF_LOCATION", detail: `근무지 ${job.location} · 희망 지역(${p.locations.join("·")})과 달라요` };
    if (!workStyleMatches(p.workStyle, job.remote)) return { ...base, decision: "조용히 제외", code: "PREF_WORKSTYLE", detail: `${job.remote} 근무 · 희망 근무 형태(${p.workStyle.join("·")})와 달라요` };
    if (!sizeMatches(p.companySize, co)) return { ...base, decision: "조용히 제외", code: "PREF_COMPANY_SIZE", detail: `${companySize(co)}(직원 ${co.employees.toLocaleString()}명) · 희망 규모(${p.companySize.join("·")})와 달라요` };
  }
  if (p.desiredSalary > 0 && job.salaryMax !== undefined && job.salaryMax < p.desiredSalary) {
    return { ...base, decision: "확인 필요", code: "PREF_SALARY", detail: `연봉 상한 ${job.salaryMax.toLocaleString()}만 원 · 희망 연봉 ${p.desiredSalary.toLocaleString()}만 원보다 낮아요` };
  }
  const why = [applied ? "지원 관리에 올린 공고" : interest ? "관심 기업" : "희망 조건 충족", ...hits.slice(0, 2).map((h) => `'${h}' 맞음`)];
  return { ...base, decision: "알림", detail: why.join(" · ") };
}

export interface PrefPreview {
  total: number;
  counts: Record<PrefDecision, number>;
  /** 제외·확인 이유별 묶음 */
  byCode: { code: PrefCode; label: string; jobs: { job: JobPosting; detail: string }[] }[];
  alerts: { job: JobPosting; detail: string; interest: boolean; applied: boolean }[];
}

/** 지금 앱이 지켜보는 공고 전체를 이 기준으로 판단해 본 결과 (저장 전 값으로도 바로 계산) */
export function previewPrefs(p: Prefs, jobs: JobPosting[], opts: { appliedJobIds?: string[] } = {}): PrefPreview {
  const counts: Record<PrefDecision, number> = { 알림: 0, "조용히 제외": 0, "확인 필요": 0 };
  const groups = new Map<PrefCode, { job: JobPosting; detail: string }[]>();
  const alerts: PrefPreview["alerts"] = [];
  for (const job of jobs) {
    const r = judgePosting(p, job, opts);
    counts[r.decision] += 1;
    if (r.code) groups.set(r.code, [...(groups.get(r.code) ?? []), { job, detail: r.detail }]);
    else alerts.push({ job, detail: r.detail, interest: r.interest, applied: r.applied });
  }
  const order: PrefCode[] = ["PREF_SALARY", "NOT_RELEVANT", "PREF_LOCATION", "PREF_WORKSTYLE", "PREF_COMPANY_SIZE"];
  return { total: jobs.length, counts, alerts, byCode: order.filter((c) => groups.has(c)).map((c) => ({ code: c, label: PREF_LABEL[c], jobs: groups.get(c)! })) };
}
