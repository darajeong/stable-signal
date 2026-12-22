import type {
  Company, Disclosure, FinancialStatement, InterviewQuestion, JobAnalysis, JobPosting, JobVersion, MatchResult, Project, CareerProfile, RoleKey,
} from "@/types";
import type { ParsedJD } from "@/features/analysis";

/* ─────────────────────────────────────────────
   서비스 인터페이스 — Mock 구현과 실제 API 구현이 공유
   NEXT_PUBLIC_DATA_MODE=mock | api
   ───────────────────────────────────────────── */

export interface JobFilters {
  q?: string;
  industry?: string[];
  careerMax?: number;
  salaryMin?: number;
  location?: string[];
  remote?: string[];
  deadlineWithin?: number;
  sort?: "추천순" | "최신순" | "마감 임박순";
  segment?: "신입" | "경력" | "전체";
}

export interface JobAnalysisInput { jobId?: string; text?: string; url?: string; segment?: "신입" | "경력" }
export interface JobDiff { previous: JobVersion; current: JobVersion; added: string[]; removed: string[]; movedToRequired: string[]; note?: string }

export interface JobService {
  searchJobs(filters: JobFilters, scheduleDay?: string): Promise<JobPosting[]>;
  getJob(id: string): Promise<JobPosting>;
  analyzeJob(input: JobAnalysisInput): Promise<{ analysis: JobAnalysis; parsed?: ParsedJD; job?: JobPosting; roleKey: RoleKey; companyName: string; title: string; version: Pick<JobVersion, "required" | "preferred" | "responsibilities" | "documents"> }>;
  compareVersions(previousId: string, currentId: string): Promise<JobDiff>;
}

export interface CareerService {
  match(args: { jobId: string; userId: string; roleKey: RoleKey; version: Pick<JobVersion, "required" | "preferred">; projects: Project[]; profile: CareerProfile }): Promise<MatchResult>;
}

export interface CompanyService {
  listCompanies(q?: string): Promise<Company[]>;
  getCompany(id: string): Promise<Company>;
  getFinancials(id: string, basis: "연결" | "별도"): Promise<FinancialStatement>;
}

export interface DartService {
  listDisclosures(companyId: string): Promise<Disclosure[]>;
  getDisclosure(id: string): Promise<Disclosure>;
}

export interface InterviewService {
  listQuestions(filter: { companyId?: string; type?: string; interviewer?: string }): Promise<InterviewQuestion[]>;
}

export interface ExportService {
  toDocx(title: string, html: string): Promise<Blob>;
  toPdf(element: HTMLElement, filename: string): Promise<void>;
}

export interface NotificationService {
  /** SILENT 결과는 호출되지 않는다 */
  push(title: string, body: string): Promise<void>;
}

export interface Services {
  jobs: JobService;
  career: CareerService;
  companies: CompanyService;
  dart: DartService;
  interview: InterviewService;
}
