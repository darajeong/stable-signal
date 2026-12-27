import type { RoleKey } from "@/types";
import { ROLES } from "@/mocks/roles";
import type { RealJob } from "./boards";
import { jobGroupOf } from "./groups";

export type RealFilters = {
  q?: string;
  segment: "전체" | "경력" | "신입";
  sort: "추천순" | "최신순";
  company?: string;
  industry: string[];
  place: string[];
  remote: string[];
  /** 요구 경력이 이 햇수 이하인 공고 */
  yearsMax?: number;
  /** 이 직무의 공고만 (내 추천 직무) */
  roles?: string[];
  /** 직무 묶음 (groups.ts) */
  groups?: string[];
  /** 고용 형태. 정규직·계약직·인턴 */
  type?: string[];
  /** 올라온 지 이 날수 안의 공고 */
  days?: number;
};

/** "PM"이 "Development"에 걸리지 않게 짧은 영어는 낱말 단위로 찾는다 */
function has(text: string, word: string) {
  if (/^[a-z]{1,3}$/.test(word)) return new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(text);
  return text.includes(word) || text.replace(/\s/g, "").includes(word);
}

export function searchRealJobs(jobs: RealJob[], f: RealFilters, top: RoleKey[] = [], now = Date.now()) {
  const words = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const list = jobs.filter((job) => {
    if (f.company && job.company !== f.company) return false;
    if (f.industry.length && !f.industry.includes(job.industry)) return false;
    if (f.place.length && !f.place.includes(job.place)) return false;
    if (f.remote.length && !(job.remote && f.remote.includes(job.remote))) return false;
    if (f.segment === "신입" && !job.entry) return false;
    if (f.segment === "경력" && !job.years) return false;
    if (f.yearsMax !== undefined && !(job.entry || (job.years !== undefined && job.years <= f.yearsMax))) return false;
    if (f.type?.length && !(job.type && f.type.includes(job.type))) return false;
    if (f.groups?.length && !f.groups.includes(jobGroupOf(job.title))) return false;
    if (f.days && now - Date.parse(job.on) > f.days * 86_400_000) return false;
    if (f.roles && !(job.role && f.roles.includes(job.role))) return false;
    if (!words.length) return true;
    const role = job.role ? `${ROLES[job.role].name} ${ROLES[job.role].titles.join(" ")}` : "";
    const text = `${job.company} ${job.slug} ${job.industry} ${job.title} ${role} ${job.summary ?? ""}`.toLowerCase();
    return words.every((word) => has(text, word));
  });
  if (f.sort === "최신순") return list; // 서버가 최신순으로 준다
  // 찾은 말이 제목·회사에 있는 것 → 내 추천 직무 → 여러 회사가 번갈아 → 최신
  const seen = new Map<string, number>();
  return list.map((job, i) => {
    const at = job.role ? top.indexOf(job.role) : -1;
    const role = at < 0 ? top.length : at;
    const named = words.every((word) => has(`${job.company} ${job.slug} ${job.title}`.toLowerCase(), word)) ? 0 : 1;
    const key = `${named}/${role}/${job.company}`;
    const turn = seen.get(key) ?? 0;
    seen.set(key, turn + 1);
    return { job, order: [named, role, turn, i] };
  }).sort((a, b) => { const k = a.order.findIndex((v, n) => v !== b.order[n]); return k < 0 ? 0 : a.order[k] - b.order[k]; }).map(({ job }) => job);
}

/** 하루 안에 올라온 공고 수 */
export const newToday = (jobs: RealJob[], now = Date.now()) => jobs.filter((job) => now - Date.parse(job.on) <= 86_400_000).length;

/** 쪽 번호: 처음·끝과 지금 쪽 둘레만. 0은 '…' */
export function pageNumbers(page: number, pages: number) {
  const keep = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return keep.flatMap((n, i) => (i && n - keep[i - 1] > 1 ? [0, n] : [n]));
}
