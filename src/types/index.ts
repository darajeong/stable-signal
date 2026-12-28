/* ─────────────────────────────────────────────
   Stable Signal — Domain Models
   Mock 구현과 실제 API 구현이 공유하는 타입
   ───────────────────────────────────────────── */

export type ID = string;

export type Segment = "신입" | "경력";
export type CareerStatus = "신입" | "경력" | "이직 준비" | "직무 전환" | "커리어 탐색 중";

export interface User {
  id: ID;
  name: string;
  email: string;
  avatarColor: string;
  persona: string;
  demoNote: string;
  expectedDecision: Decision;
}

export interface CareerProfile {
  userId: ID;
  /** 로그인한 사람이 직접 적은 이름. 비어 있으면 소셜 로그인이 준 이름을 쓰고, undefined면 아직 물어보지 않았다 */
  name?: string;
  /** 빈 문자열은 아직 고르지 않은 것 */
  status: CareerStatus | "";
  segment: Segment | "";
  totalYears: number;
  currentCompany: string;
  currentRole: string;
  desiredRoles: string[];
  industries: string[];
  desiredSalary: number; // 만원
  currentSalary: number; // 만원
  locations: string[];
  companySize: string[];
  workStyle: string[];
  moveTiming: string;
  moveReason: string;
  mustHaves: string[];
  interestCompanies: ID[];
  skills: string[];
  /** 자격증. 한 줄에 하나: 'ADsP – 발급 기관 (2021.05.29)'. 이름만 적은 것도 있다 */
  certificates: string[];
  languages: string[];
  awards: string[];
  /** 학력. 한 줄에 하나: '가나대학교 (2012.03 ~ 2016.02) | 경영학과 학사 (3.8 / 4.5)' */
  education?: string[];
  /** 교육 과정과 배운 내용. 한 줄에 하나: '과정 이름 (기간): 배운 주제' */
  learned?: string[];
  /** 강점. 한 줄에 하나: '데이터 분석: SQL로 …' */
  strengths?: string[];
  /** 다닌 회사. 한 줄에 하나: '회사 (2018.04 ~ 2024.06) | 부서와 직책' */
  work?: string[];
  /** 대외활동. 한 줄에 하나: '가나 봉사단 (2011.03 – 2012.02)' */
  activities?: string[];
  /** 경력기술서에 묶어서 적을 기술. 한 줄에 한 묶음: 'Data Analysis: SQL, Python' */
  skillGroups?: string[];
  /** 경력기술서 맨 위에 넣을 생년월일(YYYY-MM-DD)과 성별. AI와 서버에 보내지 않는다. 운세용 birthDate와 따로 둔다 */
  resumeBirth?: string;
  gender?: "" | "여성" | "남성";
  culture: string[];
  values: string[];
  birthYear?: number;
  /** 면접 운세용 양력 생일(YYYY-MM-DD). 서버에 저장하지 않고 이 브라우저(로컬 저장소)에만 남는다. */
  birthDate?: string;
  /** 면접 운세용 태어난 시각(HH:MM, 12시진의 가운데 시각). 모르면 비워 둔다. */
  birthTime?: string;
  phone?: string;
  headline: string;
}

export type CompetencyKey =
  | "partnership" | "data" | "campaign" | "platform" | "content" | "strategy"
  | "research" | "sql" | "ai" | "pm" | "crm" | "global" | "finance"
  | "communication" | "negotiation" | "b2b" | "ux" | "visualization"
  | "performance" | "newbiz" | "consulting" | "leadership";

/** 역할을 적는 세 가지 관점 */
/** kind: 문제 해결·생산성 향상·의사소통이나 직접 적은 말. 비어 있으면 보이지 않는다 */
export interface RoleLine { kind: string; text: string }
/** AI가 물어본 것과 내가 직접 적은 답. 경력기술서를 쓸 때 사실로 쓴다 */
export interface ProjectNote { about: string; question: string; answer: string }

export interface Project {
  id: ID;
  userId: ID;
  name: string;
  originalName: string;
  period: { start: string; end: string };
  org: string;
  purpose: string;
  problem: string;
  process: string;
  role: string;
  /** 담당 역할: 본인이 한 일. 형식은 features/project-format.ts */
  roles?: RoleLine[];
  /** 핵심성과: HOW + RESULT 문장을 한 줄에 하나씩 */
  outcome: string;
  quantitative: string[];
  qualitative: string[];
  tools: string[];
  /** 업무 지식·프로세스 (예: VOC 분석, 요구사항 정의) */
  knowledge?: string[];
  notes?: ProjectNote[];
  /** 경력기술서에 쓴 다른 이름. 문서에서 이 프로젝트를 알아보는 데 쓴다 */
  titles?: string[];
  competencies: CompetencyKey[];
  industries: string[];
  link?: string;
  evidence: string[]; // document ids or names
  aiTags: string[];
  archived?: boolean;
  starred?: boolean;
  /** AI가 쓴 칸의 표시(글의 hash). 지금 글과 다르면 내가 고친 칸이라 자료를 다시 읽어도 바꾸지 않는다 */
  ai?: Record<string, number>;
  /** 자료를 올려 AI가 새로 만든 프로젝트 (한 번 열어 보면 꺼진다) */
  fresh?: boolean;
  updatedAt: string;
}

export type DocKind = "이력서" | "경력기술서" | "자기소개서" | "포트폴리오" | "프로젝트 기획서" | "자격증" | "교육 자료" | "기타" | "Notion 링크" | "GitHub 링크";

export interface CareerDocument {
  id: ID;
  userId: ID;
  name: string;
  kind: DocKind;
  size: number;
  mime: string;
  uploadedAt: string;
  status: "대기" | "분석 중" | "분석 완료" | "추출 실패" | "링크" | "원본 보관";
  inUse: boolean;
  extractedText?: string;
  /** AI가 본문에서 찾은 내 프로필 정보 (본문에 적힌 값만). education·learned·work는 예전에 자료마다 따로 찾던 것이고 이제 채우지 않는다 */
  aiFacts?: Pick<CareerProfile, "totalYears" | "currentCompany" | "currentRole" | "skills" | "certificates" | "languages" | "awards" | "education" | "learned" | "strengths" | "work">;
  simulated: boolean;
  url?: string;
  /** 노션에서 읽은 페이지 수(하위 페이지 포함)와, 다 읽지 못하고 남은 페이지가 있는지 */
  pages?: number;
  more?: boolean;
  /** 링크의 글을 읽고 분석한 때. 파일은 status가 '분석 완료'가 된다 */
  readAt?: string;
  /** 링크에서 읽은 이름 (예: 노션 페이지 제목) */
  title?: string;
  /** 마지막에 읽지 못한 이유 */
  failed?: string;
  /** 마지막으로 읽어 본 때. 링크는 한 시간이 지나면 바뀐 것이 있는지 다시 본다 */
  checkedAt?: string;
  /** AI가 막혀서 다 읽지 못한 횟수. 처음 몇 번은 5분 뒤에 다시 읽는다 */
  tries?: number;
  /** 어느 방식으로 읽었는지(features/ingest.ts READ_FORMAT). 읽는 방식이 나아지면 한 번 다시 읽는다 */
  format?: number;
  /** 깃허브가 이때까지 막아 두었다. 그 전에는 다시 읽지 않는다 */
  waitUntil?: string;
  /** 이미 AI가 읽은 부분의 표시. 같은 글은 두 번 읽지 않는다 */
  marks?: number[];
  /** 깃허브 저장소가 바뀌었는지 보는 표시 */
  stamp?: string;
  /** 자료 종류를 내가 골랐는지. 그러면 AI가 바꾸지 않는다 */
  kindByMe?: boolean;
  /** 다른 기기에서 넣은 자료. 여기에는 이름만 있고 본문과 원본은 그 기기에 있어서, 다시 읽는 것도 그 기기가 한다 (features/backend/career-box.ts) */
  away?: boolean;
}

export type Industry =
  | "전자·가전" | "반도체" | "IT·플랫폼" | "모빌리티" | "미디어·콘텐츠" | "이커머스" | "핀테크" | "로컬·커뮤니티" | "패션·리테일" | "푸드테크";

export interface Segment5 { name: string; share: number; growth: number[] }

export interface Company {
  id: ID;
  name: string;
  nameEn: string;
  ticker?: string;
  market: "KOSPI" | "KOSDAQ" | "비상장" | "NYSE";
  industry: Industry;
  founded: number;
  employees: number;
  hq: string;
  ceo: string;
  products: string[];
  customers: string[];
  segments: { name: string; share: number }[];
  markets: string[];
  color: string;
  summary: string;
  businessModel: string;
  moat: string[];
  risks: string[];
  strategy: string[];
  competitors: ID[];
  competitorNames: string[];
  culture: { workStyle: string; growth: string; stability: string; env: string; reward: string; verified: boolean }[];
  hiringThemes: { change: string; need: string; strategy: string; source: string }[];
  swot: { s: string[]; w: string[]; o: string[]; t: string[] };
}

export interface FinancialYear {
  year: number;
  revenue: number; // 억원
  cogs: number;
  grossProfit: number;
  sga: number;
  rnd: number; // sga 중 연구개발비
  operatingIncome: number;
  nonOperating: number;
  pretaxIncome: number;
  tax: number;
  netIncome: number;
  totalAssets: number;
  currentAssets: number;
  cash: number;
  totalLiabilities: number;
  currentLiabilities: number;
  equity: number;
  cfo: number;
  cfi: number;
  cff: number;
  capex: number;
  segments: { name: string; revenue: number }[];
}

export interface FinancialStatement {
  companyId: ID;
  basis: "연결" | "별도";
  currency: "KRW";
  unit: "억원";
  fiscalMonth: 12;
  asOf: string;
  restated: boolean;
  years: FinancialYear[];
}

export type DisclosureType = "사업보고서" | "분기보고서" | "반기보고서" | "정정공시" | "주요경영사항" | "신규사업·투자";

export interface Disclosure {
  id: ID;
  companyId: ID;
  title: string;
  type: DisclosureType;
  date: string;
  location: string;
  changes: string[];
  summary: string;
  segment: string;
  jobRelevance: string;
  interviewPoints: string[];
  prevId?: ID;
  body: string;
}

export interface JobRequirement {
  id: ID;
  text: string;
  competencies: CompetencyKey[];
}

export interface JobVersion {
  id: ID;
  jobId: ID;
  version: number;
  publishedAt: string;
  title: string;
  responsibilities: string[];
  required: JobRequirement[];
  preferred: JobRequirement[];
  documents?: string[]; // undefined = 누락
  deadline: string;
  changeNote?: string;
}

export interface JobPosting {
  id: ID;
  companyId: ID;
  title: string;
  department: string;
  roleKey: RoleKey;
  segment: Segment | "무관";
  careerMin: number;
  careerMax?: number;
  location: string;
  salaryMin?: number;
  salaryMax?: number;
  workType: "정규직" | "계약직" | "인턴";
  remote: "출근" | "하이브리드" | "원격";
  postedAt: string;
  deadline: string;
  keywords: string[];
  currentVersion: number;
  versions: JobVersion[];
  source: "예시 공고" | "사용자 입력";
  summary: string;
  featured?: boolean;
}

export type RoleKey =
  | "partner-mkt" | "platform-bd" | "global-mkt" | "ai-strategy" | "ax-consulting" | "data-analyst"
  | "service-planner" | "pm" | "new-biz" | "customer-insight" | "crm-mkt" | "digital-mkt";

export interface JobAnalysis {
  jobId: ID;
  overview: string;
  responsibilities: { text: string; meaning: string }[];
  competencies: { key: CompetencyKey; label: string; weight: number }[];
  required: JobRequirement[];
  preferred: JobRequirement[];
  terms: { term: string; desc: string }[];
  helpfulCareers: { career: string; why: string }[];
  kpis: { name: string; desc: string }[];
  day: { time: string; task: string; purpose: string; tools: string[]; teams: string[]; skills: string[] }[];
  longTerm: { when: string; tasks: string[]; growth: string[] }[];
  leaderView: Record<string, { concern: string; wants: string; emphasize: string; question: string; basis: "공개 자료" | "AI 추론" }[]>;
  inferred: true;
}

export interface MatchResult {
  jobId: ID;
  userId: ID;
  required: { req: JobRequirement; status: "충족" | "부분 충족" | "미충족" | "확인 필요"; evidence: { projectId: ID; why: string }[]; reason?: string; quotes?: { title: string; text: string }[]; note?: string }[];
  preferred: { req: JobRequirement; status: "충족" | "부분 충족" | "미충족" | "확인 필요"; evidence: { projectId: ID; why: string }[]; reason?: string; quotes?: { title: string; text: string }[]; note?: string }[];
  radar: { axis: string; me: number; job: number }[];
  gaps: string[];
  toConfirm: string[];
  topProjects: { rank: number; project: Project; score: number; reason: string; jdQuote: string; role: string; outcome: string; supplement: string }[];
  excludeProjects: { project: Project; reason: string; kind: "연관성 낮음" | "중복" | "역할 불명확" | "핵심 역량 희석" }[];
  checklist: { text: string; done: boolean }[];
  requiredMet: number;
  requiredTotal: number;
  /** 서버가 내 경험 글에서 근거를 찾아 판단한 결과면 ai(모델 판단) 또는 search(찾기만). 없으면 화면의 1차 결과 */
  judgedBy?: "ai" | "search";
}

export type AppStage =
  | "관심 기업" | "지원 준비" | "지원 완료" | "서류 합격" | "면접 진행" | "최종 합격"
  | "처우 협의" | "입사 확정" | "불합격" | "지원 철회";

export const APP_STAGES: AppStage[] = [
  "관심 기업", "지원 준비", "지원 완료", "서류 합격", "면접 진행", "최종 합격", "처우 협의", "입사 확정", "불합격", "지원 철회",
];

export interface Application {
  id: ID;
  userId: ID;
  jobId: ID;
  companyId: ID;
  stage: AppStage;
  jobVersion: number;
  createdAt: string;
  updatedAt: string;
  /** 실제 공고는 마감일을 모르면 빈 글 */
  deadline: string;
  starred: boolean;
  notes: string;
  history: { at: string; from?: AppStage; to: AppStage; note?: string }[];
  aiStatus: "최신" | "검토 대기" | "분석 중" | "확인 필요";
  hrMails: { id: ID; at: string; from: string; subject: string; body: string; direction: "수신" | "발신" | "발신(모의)" }[];
  /** 로그인한 사람이 넣은 실제 공고. 있으면 jobId는 예시 공고가 아니다. recordId: 공고 글을 분석한 기록(jobHistory) (features/my-application.ts) */
  posting?: { company: string; title: string; url?: string; recordId?: ID };
  /** 불합격·지원 철회 시 기록한 사유 (재도전 판단에 사용) */
  outcome?: { reason?: string; weakComps?: CompetencyKey[] };
  /** 재도전 승인으로 만들어진 지원 건이면, 지난 지원과의 비교 */
  retryOf?: RetrySignal;
  /** 승인된 공시 기반 면접 포인트 */
  insights?: { id: ID; disclosureId: ID; title: string; summary: string; link: string; points: { text: string; source: string }[]; approvedAt: string }[];
}

export type CalendarKind = "마감" | "면접" | "과제" | "처우" | "입사";
export interface CalendarEvent {
  id: ID;
  userId: ID;
  title: string;
  date: string;
  time?: string;
  durationMinutes?: number;
  kind: CalendarKind;
  applicationId?: ID;
  memo?: string;
  /** 구글 캘린더에도 넣은 일정이면 그 id */
  googleId?: string;
}

export interface ResumeBlock {
  id: ID;
  section: "기본 정보" | "Professional Summary" | "Core Competencies" | "Work Experience" | "Project Experience" | "Education" | "Certificates" | "Skills";
  html: string;
}

export interface ResumeVersion {
  id: ID;
  label: string;
  createdAt: string;
  html: string;
  source: "원본" | "AI 수정안 반영" | "직접 수정" | "자동 저장" | "복원";
}

export interface Resume {
  id: ID;
  userId: ID;
  title: string;
  jobId?: ID;
  applicationId?: ID;
  /** 공고 목록에 없어 직접 넣은 공고(회사·직무·JD 본문). jobId 대신 쓴다 */
  custom?: { companyName: string; jobTitle: string; jdText?: string };
  kind: "경력기술서" | "자기소개서";
  html: string;
  updatedAt: string;
  versions: ResumeVersion[];
}

export interface SentenceChange {
  id: ID;
  type: "추가" | "삭제" | "변경";
  before?: string;
  after?: string;
  reason: string;
  jdQuote: string;
  evidence: { projectId?: ID; text: string };
  status: "대기" | "적용" | "거절" | "직접 수정";
  alternatives: string[];
}

export type InterviewType = "인성" | "직무" | "경력" | "기업 분석" | "압박" | "상황" | "임원" | "영어";
export type Interviewer = "인사팀 담당자" | "실무 담당자" | "20년 차 팀장" | "사업부장" | "임원" | "CEO";

export interface InterviewQuestion {
  id: ID;
  type: InterviewType;
  interviewer: Interviewer;
  question: string;
  intent: string;
  basis: { kind: "면접 후기(사용 허가)" | "기업 사업 방향" | "채용공고" | "개인 경력기술서" | "면접 복기 기록" | "내 프로필"; text: string; href?: string }[];
  companyId?: ID;
  roleKey?: RoleKey;
  projectId?: ID;
  followUps: string[];
  avoid: string[];
  keywords: string[];
  difficulty: 1 | 2 | 3;
}

export interface InterviewRecord {
  id: ID;
  jobId?: ID;
  userId: ID;
  companyId: ID;
  role: string;
  stage: "1차 실무" | "2차 임원" | "PT 면접" | "인성 면접" | "화상 면접";
  date: string;
  items: { question: string; answer: string; regret: string; tag: string }[];
  result: "대기" | "합격" | "불합격";
  improve: string;
  practice: string[];
}

export type Decision = "ACTION" | "SILENT" | "HOLD";

export type JobEventType = "JOB_CREATED" | "JOB_UPDATED" | "APPLICATION_STATUS_CHANGED" | "DISCLOSURE_FILED" | "RESUME_SAVED" | "MARKET_SIGNAL" | "DEADLINE_CHECK";

/** 사건과 함께 전달되는 경력기술서 스냅샷 (엔진은 순수 함수라 문서를 직접 읽지 않음) */
export interface ResumeSnapshot { id: ID; title: string; jobId?: ID; html: string }

export interface JobEvent {
  id: ID;
  userId: ID;
  type: JobEventType;
  jobId: ID;
  version: number;
  receivedAt: string;
  payload?: {
    version?: JobVersion;
    toStage?: AppStage;
    applicationId?: ID;
    /** DISCLOSURE_FILED */
    disclosureId?: ID;
    /** 브라우저 마감 시뮬레이션용 한국 날짜 */
    deadlineAsOf?: string;
    /** RESUME_SAVED: 저장한 문서 / MARKET_SIGNAL: 확인할 문서 */
    resumeId?: ID;
    /** RESUME_SAVED · MARKET_SIGNAL: 사용자 문서 스냅샷 */
    resumes?: ResumeSnapshot[];
  };
  source: string;
}

export type AgentName = "Career Manager" | "Job Analyst" | "Company Researcher" | "Career Matcher" | "Resume Editor" | "Interview Coach" | "Offer Advisor";

export interface AgentStep {
  id: ID;
  agent: AgentName;
  label: string;
  doneLabel: string;
  status: "대기" | "진행 중" | "완료" | "건너뜀" | "실패" | "취소";
  durationMs: number;
  sources: string[];
  tools: { name: string; input: string; output: string }[];
  artifact?: { name: string; content: string };
}

export interface AgentRun {
  id: ID;
  userId: ID;
  eventId?: ID;
  jobId?: ID;
  applicationId?: ID;
  title: string;
  decision: Decision;
  reasonCode: string;
  reason: string;
  status: "진행 중" | "완료" | "보류" | "취소" | "실패" | "종료(무알림)";
  createdAt: string;
  finishedAt?: string;
  steps: AgentStep[];
  evidenceRetries: number;
  notified: boolean;
  simulated: true;
  approvalId?: ID;
  outputs: { name: string; kind: string; href?: string }[];
}

export type ApprovalStatus = "대기" | "승인" | "거절" | "무효화" | "만료" | "나중에";

export interface ApprovalRequest {
  id: ID;
  userId: ID;
  runId: ID;
  jobId: ID;
  jobVersion: number;
  applicationId?: ID;
  companyId: ID;
  title: string;
  change: string;
  output: string;
  kind: "경력기술서 수정안" | "지원 전략서" | "추가 확인 항목" | "면접 준비 자료" | "HR 메일 발송" | "Notion 내보내기" | "재도전 전략서" | "면접 포인트" | "일관성 수정안" | "숨은 강점 제안";
  status: ApprovalStatus;
  createdAt: string;
  expiresAt: string;
  decidedAt?: string;
  deferredAt?: string;
  invalidatedBy?: ID;
  diff?: { field: string; before: string; after: string }[];
  outbox?: { to: string; subject: string; body: string; channel: OutboxChannel };
  /** 사건 2·3·4·6(재도전·숨은 강점·공시·일관성)의 결과물 데이터 */
  signal?: SignalData;
}

export type OutboxChannel = "이메일(모의)" | "Notion(모의)" | "앱 반영(모의)";

export interface RetrySignal {
  type: "retry";
  prevApplicationId: ID;
  prevJobId: ID;
  prevTitle: string;
  prevStage: AppStage;
  prevReason: string;
  rows: { label: string; prev: string; now: string; tone: "better" | "same" | "harder" | "info" }[];
  strategy: string[];
  evidence: { label: string; text: string }[];
}

export interface DisclosureSignal {
  type: "disclosure";
  disclosureId: ID;
  title: string;
  disclosureType: DisclosureType;
  date: string;
  location: string;
  applicationId: ID;
  summary: string;
  link: string;
  matchedTokens: string[];
  points: { text: string; source: string }[];
}

export interface ConsistencyEntry { resumeId: ID; resumeTitle: string; line: string; values: string[] }
export interface ConsistencyItem {
  id: string;
  projectId: ID;
  projectName: string;
  entries: ConsistencyEntry[];
  sourceLine: string;
  sourceValues: string[];
  /** 원본 자료와 일치하는 문장 (없으면 HOLD) */
  recommendedLine?: string;
  chosenLine?: string;
}
export interface ConsistencySignal { type: "consistency"; savedResumeId: ID; items: ConsistencyItem[] }

export interface MarketSignal {
  type: "market";
  competency: CompetencyKey;
  label: string;
  hits: number;
  window: number;
  jobIds: ID[];
  quotes: { jobId: ID; text: string }[];
  projectId: ID;
  projectName: string;
  projectProof: string;
  resumeId: ID;
  resumeTitle: string;
  /** 경력기술서에서의 현재 위치(0부터). 경력기술서에 없으면 -1 */
  fromIndex: number;
  beforeOrder: string[];
  afterOrder: string[];
}

export type SignalData = RetrySignal | DisclosureSignal | ConsistencySignal | MarketSignal;

export interface OutboxMessage {
  id: ID;
  userId: ID;
  approvalId: ID;
  channel: OutboxChannel;
  to: string;
  subject: string;
  body: string;
  createdAt: string;
  idempotencyKey: string;
}

export interface ActivityLog {
  id: ID;
  userId: ID;
  at: string;
  decision: Decision;
  title: string;
  detail: string;
  code: string;
  runId?: ID;
  jobId?: ID;
  notified: boolean;
}

export interface ValueAnswer { qid: number; answer: string; updatedAt: string; skipped?: boolean; private?: boolean }

export interface TarotCard {
  id: string;
  name: string;
  nameEn: string;
  motif: string;
  meaning: string;
  message: string;
  mission: string;
  color: string;
  colorName: string;
  keyword: string;
}

export interface FortuneReading {
  date: string;
  ai: boolean;
  pillars: Record<string, string | null>;
  summary: string;
  career: string;
  interview: string;
  caution: string;
  mission: string;
}

export interface FortuneResult {
  reading?: FortuneReading;
  date: string;
  userId: ID;
  cardId: string;
  pickedIndex: number;
  scores: { 자신감: number; 순발력: number; 커뮤니케이션: number; 집중력: number };
  luckyNumber: number;
  missionDone: boolean;
}

export interface Notification {
  id: ID;
  userId: ID;
  at: string;
  title: string;
  body: string;
  href?: string;
  read: boolean;
  kind: "ACTION" | "HOLD" | "일정" | "시스템";
}

export interface Offer {
  id: ID;
  applicationId?: ID;
  label: string;
  company: string;
  base: number;
  fixedAllowance: number;
  bonus: number; // 변동
  welfare: number;
  signing: number;
  stock: string;
  workType: string;
  title: string;
  hours: string;
  probation: string;
  startDate: string;
  isCurrent?: boolean;
  unknown: string[];
}
