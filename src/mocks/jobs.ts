import { FIXTURE_DAY, seoulDaysBetween, shiftDemoDate } from "@/lib/schedule";
import type { JobPosting, JobVersion, RoleKey, JobRequirement } from "@/types";
import { ROLES } from "./roles";
import { COMPANIES } from "./companies";
import { JD_DETAIL } from "./jd-detail";

/** 실제 기업명을 사용한 가상 채용공고. 실제 채용 상태가 아님 */

const PLAN: Record<string, { role: RoleKey; title: string; dept: string; id?: string; featured?: boolean }[]> = {
  lg: [
    { id: "lg-tvod", role: "partner-mkt", title: "webOS 플랫폼 TVOD 제휴마케팅", dept: "MS사업본부 webOS 플랫폼사업", featured: true },
    { role: "platform-bd", title: "webOS 파트너 사업개발", dept: "MS사업본부 플랫폼BD" },
    { role: "data-analyst", title: "webOS 광고 데이터 분석", dept: "MS사업본부 Data Intelligence" },
  ],
  samsung: [
    { id: "samsung-gbs", role: "new-biz", title: "글로벌 사업 전략", dept: "DX부문 경영전략", featured: true },
    { role: "ai-strategy", title: "온디바이스 AI 사업전략", dept: "MX사업부 AI전략" },
    { role: "global-mkt", title: "글로벌 가전 마케팅", dept: "DA사업부 마케팅" },
  ],
  naver: [
    { id: "naver-ai-svc", role: "service-planner", title: "AI 서비스 기획", dept: "서치플랫폼 AI서비스", featured: true },
    { role: "pm", title: "커머스 Product Manager", dept: "커머스 프로덕트" },
    { role: "customer-insight", title: "사용자 인사이트 분석", dept: "UX리서치" },
  ],
  kakao: [
    { id: "kakao-dmkt", role: "digital-mkt", title: "데이터 기반 마케팅", dept: "톡비즈 마케팅", featured: true },
    { role: "crm-mkt", title: "선물하기 CRM 마케팅", dept: "커머스 마케팅" },
    { role: "ai-strategy", title: "AI 메이트 사업전략", dept: "AI 전략" },
  ],
  hyundai: [
    { role: "service-planner", title: "커넥티드카 서비스 기획", dept: "인포테인먼트 서비스" },
    { role: "ax-consulting", title: "AX 추진(사내 컨설팅)", dept: "DX추진실" },
    { role: "data-analyst", title: "고객 데이터 분석", dept: "고객경험본부" },
  ],
  skhynix: [
    { role: "new-biz", title: "글로벌 사업 전략", dept: "경영전략" },
    { role: "ai-strategy", title: "AI 솔루션 사업기획", dept: "AI Infra" },
    { role: "data-analyst", title: "시장 데이터 분석", dept: "마케팅 인텔리전스" },
  ],
  cjenm: [
    { role: "partner-mkt", title: "OTT 콘텐츠 제휴마케팅", dept: "미디어플랫폼" },
    { role: "global-mkt", title: "글로벌 IP 마케팅", dept: "글로벌사업" },
    { role: "digital-mkt", title: "디지털 콘텐츠 마케팅", dept: "디지털마케팅" },
  ],
  coupang: [
    { role: "crm-mkt", title: "와우 멤버십 CRM", dept: "Membership" },
    { role: "pm", title: "Product Manager, Growth", dept: "Product" },
    { role: "customer-insight", title: "Customer Insight Analyst", dept: "CX" },
  ],
  toss: [
    { id: "toss-pm", role: "pm", title: "Product Manager", dept: "토스 코어", featured: true },
    { role: "digital-mkt", title: "그로스 마케터", dept: "Growth" },
    { role: "data-analyst", title: "Data Analyst", dept: "Data" },
  ],
  daangn: [
    { role: "platform-bd", title: "로컬 광고 사업개발", dept: "로컬비즈니스" },
    { role: "customer-insight", title: "이웃 인사이트 리서처", dept: "UX리서치" },
    { role: "service-planner", title: "동네생활 서비스 기획", dept: "커뮤니티" },
  ],
  musinsa: [
    { role: "global-mkt", title: "글로벌 브랜드 마케팅", dept: "글로벌" },
    { role: "crm-mkt", title: "CRM 마케터", dept: "마케팅" },
    { role: "partner-mkt", title: "브랜드 제휴마케팅", dept: "브랜드파트너십" },
  ],
  baemin: [
    { role: "customer-insight", title: "Customer Insight 매니저", dept: "고객경험" },
    { role: "platform-bd", title: "외식업 파트너 사업개발", dept: "파트너비즈" },
    { role: "ax-consulting", title: "AX 업무혁신 매니저", dept: "업무혁신" },
  ],
};

const req = (jobId: string, kind: "r" | "p", i: number, text: string, c: JobRequirement["competencies"]): JobRequirement => ({ id: `${jobId}-${kind}${i}`, text, competencies: c });

function addDays(base: string, d: number) {
  const dt = new Date(base + "T09:00:00+09:00");
  dt.setUTCDate(dt.getUTCDate() + d);
  return dt.toISOString();
}

const BASE = FIXTURE_DAY;
/** 대표 시연 공고의 마감. 발표일(12/24)과 그 뒤에 열어 봐도 접수 중이도록 12/23에서 옮겼다 */
export const LG_DEADLINE = addDays("2026-12-31", 0);
export const LG_OLD_DEADLINE = addDays("2026-12-23", 0);
let n = 0;

export function scheduledJobs(day: string): JobPosting[] {
  const offset = seoulDaysBetween(FIXTURE_DAY, day);
  return JOBS.map(job => {
    if (FIXED_JOB_IDS.has(job.id)) return job;
    const versions = job.versions.map(version => ({
      ...version,
      publishedAt: shiftDemoDate(version.publishedAt, offset),
      deadline: shiftDemoDate(version.deadline, offset),
    }));
    return { ...job, versions, postedAt: shiftDemoDate(job.postedAt, offset), deadline: versions.at(-1)!.deadline };
  });
}

export const FIXED_JOB_IDS = new Set(["lg-tvod", "samsung-gbs", "naver-ai-svc"]);

export const JOBS: JobPosting[] = [];
for (const co of COMPANIES) {
  for (const p of PLAN[co.id]) {
    n++;
    const rt = ROLES[p.role];
    const id = p.id ?? `${co.id}-${p.role}`;
    const posted = addDays(BASE, -((n * 7) % 26) - 1);
    const deadline = id === "lg-tvod" ? LG_DEADLINE : addDays(BASE, ((n * 5) % 33) + 4);
    const careerMin = p.role === "data-analyst" || p.role === "crm-mkt" || p.role === "digital-mkt" ? 2 : 3;
    const v1: JobVersion = {
      id: `${id}-v1`, jobId: id, version: 1, publishedAt: posted, title: p.title,
      // 이 회사·부서에만 있는 업무를 앞에, 직무 공통 업무를 뒤에
      responsibilities: [...(JD_DETAIL[id]?.tasks.map((t) => t.text) ?? []), ...rt.responsibilities.map((r) => r.text)],
      required: rt.required.map((r, i) => req(id, "r", i, r.text, r.c)),
      preferred: rt.preferred.map((r, i) => req(id, "p", i, r.text, r.c)),
      documents: ["이력서", "경력기술서"],
      deadline,
    };
    const versions: JobVersion[] = [v1];
    JOBS.push({
      id, companyId: co.id, title: p.title, department: p.dept, roleKey: p.role,
      segment: n % 9 === 0 ? "신입" : "경력", careerMin: n % 9 === 0 ? 0 : careerMin, careerMax: careerMin + 7,
      location: co.hq.split(" ").slice(0, 2).join(" "), salaryMin: n % 4 === 0 ? undefined : 5200 + (n % 6) * 400, salaryMax: n % 4 === 0 ? undefined : 7600 + (n % 6) * 500,
      workType: "정규직", remote: (["출근", "하이브리드", "하이브리드", "원격"] as const)[n % 4],
      postedAt: posted, deadline, keywords: rt.keywords, currentVersion: 1, versions,
      source: (["사람인(Mock)", "잡코리아(Mock)", "기업 채용 사이트(Mock)"] as const)[n % 3],
      summary: `${co.name} ${p.dept}에서 ${rt.name} 담당자를 채용합니다. ${rt.responsibilities[0].text} 업무가 중심입니다.`,
      featured: p.featured,
    });
  }
}

/** 공고 변경 이력 (8건 이상) */
function bump(jobId: string, mut: (v: JobVersion) => JobVersion) {
  const job = JOBS.find((j) => j.id === jobId)!;
  const last = job.versions[job.versions.length - 1];
  const next = mut({ ...last, id: `${jobId}-v${last.version + 1}`, version: last.version + 1, publishedAt: addDays(last.publishedAt.slice(0, 10), 6), required: [...last.required], preferred: [...last.preferred], responsibilities: [...last.responsibilities], documents: last.documents ? [...last.documents] : undefined });
  job.versions.push(next);
  job.currentVersion = next.version;
  job.deadline = next.deadline;
}

// 대표: LG전자 TVOD — 데이터 분석 경험이 우대 → 필수로 변경
export const LG_ANALYSIS_ID = "lg-tvod-r5";
const analysisText = "데이터 분석 경험(SQL 등 데이터 추출·분석 도구 활용)";
export const LG_CORRECTED_TEXT = "데이터 분석 실무 경험 2년 이상(SQL 활용)";

export function correctLgPosting(v2: JobVersion): JobVersion {
  const before = v2.required.find(r => r.id === LG_ANALYSIS_ID);
  if (v2.jobId !== "lg-tvod" || v2.version !== 2 || !before) {
    throw new Error("LG전자 TVOD v2의 데이터 분석 요건이 필요합니다.");
  }
  return {
    ...v2, id: "lg-tvod-v3", version: 3, publishedAt: new Date().toISOString(),
    required: v2.required.map(r => r.id === LG_ANALYSIS_ID ? { ...r, text: LG_CORRECTED_TEXT } : r),
    changeNote: `[정정] 필수 요건 ‘${before.text}’ → ‘${LG_CORRECTED_TEXT}’`,
  };
}

bump("lg-tvod", (v) => {
  const moved = v.preferred.find((r) => r.text.includes("SQL"))!;
  return {
    ...v,
    required: [...v.required, { id: LG_ANALYSIS_ID, text: analysisText, competencies: ["data", "sql"] }],
    preferred: v.preferred.filter((r) => r.id !== moved.id),
    documents: ["이력서", "경력기술서", "포트폴리오(선택)"],
    changeNote: `우대 ‘${moved.text}’ → 필수 ‘${analysisText}’`,
  };
});
export function extendSamsungDeadline(v: JobVersion): JobVersion {
  const before = v.deadline.slice(0, 10);
  const deadline = addDays(before, 7);
  return { ...v, deadline, changeNote: `지원 마감 7일 연장 · ${before} → ${deadline.slice(0, 10)}` };
}
bump("samsung-gbs", extendSamsungDeadline);
bump("naver-ai-svc", (v) => ({ ...v, documents: undefined, changeNote: "공고 개편 중 필수 제출 서류 항목이 비어 있습니다(원문에 표기 없음)." }));
bump("kakao-dmkt", (v) => ({ ...v, preferred: [...v.preferred, { id: "kakao-dmkt-p9", text: "생성형 AI를 활용한 마케팅 자동화 경험", competencies: ["ai", "performance"] }], changeNote: "우대사항에 생성형 AI 마케팅 자동화 경험이 추가되었습니다." }));
bump("toss-pm", (v) => ({ ...v, responsibilities: [...v.responsibilities, "신규 금융 상품 출시 실험 설계"], changeNote: "주요 업무에 신규 금융 상품 실험이 추가되었습니다." }));
bump("cjenm-partner-mkt", (v) => ({ ...v, required: v.required.map((r, i) => (i === 0 ? { ...r, text: "마케팅·제휴 분야 5년 이상 경력" } : r)), changeNote: "요구 경력이 3년 → 5년 이상으로 변경되었습니다." }));
bump("coupang-crm-mkt", (v) => ({ ...v, preferred: [...v.preferred, { id: "coupang-crm-p9", text: "대만 시장 이해", competencies: ["global"] }], changeNote: "우대사항에 대만 시장 이해가 추가되었습니다." }));
bump("daangn-platform-bd", (v) => ({ ...v, title: "로컬 광고 사업개발 (리드)", changeNote: "포지션명이 리드 레벨로 변경되었습니다." }));
bump("lg-platform-bd", (v) => ({ ...v, preferred: [...v.preferred, { id: "lg-pbd-p9", text: "FAST·광고 플랫폼 이해", competencies: ["platform", "content"] }], changeNote: "우대사항에 FAST·광고 플랫폼 이해가 추가되었습니다." }));

export const currentVersion = (job: JobPosting) => job.versions.find((v) => v.version === job.currentVersion)!;

export const SAMPLE_JDS: { label: string; jobId: string }[] = [
  { label: "LG전자 · webOS 플랫폼 제휴마케팅", jobId: "lg-tvod" },
  { label: "삼성전자 · 글로벌 사업 전략", jobId: "samsung-gbs" },
  { label: "네이버 · AI 서비스 기획", jobId: "naver-ai-svc" },
  { label: "카카오 · 데이터 기반 마케팅", jobId: "kakao-dmkt" },
  { label: "토스 · Product Manager", jobId: "toss-pm" },
];

export function jobToText(job: JobPosting) {
  const v = currentVersion(job);
  const co = COMPANIES.find((c) => c.id === job.companyId)!;
  return [
    `[${co.name}] ${v.title}`,
    `부서: ${job.department}`,
    "",
    "주요 업무",
    ...v.responsibilities.map((r) => `- ${r}`),
    "",
    "자격 요건",
    ...v.required.map((r) => `- ${r.text}`),
    "",
    "우대 사항",
    ...v.preferred.map((r) => `- ${r.text}`),
    "",
    `제출 서류: ${v.documents ? v.documents.join(", ") : "(표기 없음)"}`,
  ].join("\n");
}
