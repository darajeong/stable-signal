/**
 * 실제 공고를 읽어 오는 회사 목록.
 *
 * Greenhouse·Lever·Ashby는 회사들이 채용 페이지를 만들 때 쓰는 프로그램이다. 회사가 공개한 공고를
 * 다른 프로그램이 읽어 갈 수 있게 주소(공개 API)를 열어 두어서, 키 없이 읽는다. 화면을 긁지 않는다.
 * 2026-12-23에 한국 근무 공고가 있는 것을 확인한 회사만 적었다. 회사를 더하려면 한 줄을 추가하면 된다.
 */
export type BoardKind = "greenhouse" | "lever" | "ashby";
export type Board = {
  name: string;
  industry: string;
  kind: BoardKind;
  slug: string;
  color: string;
  /** Greenhouse: 공고가 대부분 한국이라 본문까지 한 번에 읽는다. 아니면 한국 공고만 하나씩 읽는다 */
  whole?: boolean;
  /** Lever: 이 근무지만 달라고 요청한다 */
  only?: string;
  /** 근무지에 회사 이름만 적는 곳의 실제 지역 */
  place?: string;
};

const gh = (name: string, slug: string, industry: string, color: string, whole = false): Board => ({ name, slug, industry, color, whole, kind: "greenhouse" });
const ashby = (name: string, slug: string, industry: string, color: string): Board => ({ name, slug, industry, color, kind: "ashby" });
const lever = (name: string, slug: string, industry: string, color: string, only: string, place?: string): Board => ({ name, slug, industry, color, only, place, kind: "lever" });

export const BOARDS: Board[] = [
  // 국내 회사
  gh("쿠팡", "coupang", "이커머스", "#C8102E", true),
  ashby("포티투닷", "42dot", "모빌리티·로봇", "#111827"),
  gh("크래프톤", "krafton", "게임", "#1F2937", true),
  gh("당근", "daangn", "로컬·커뮤니티", "#E8590C", true),
  gh("당근페이", "daangnpay", "핀테크", "#E8590C", true),
  gh("퓨리오사AI", "furiosaai", "반도체", "#B91C1C", true),
  ashby("베슬AI", "vessl-ai", "AI", "#4338CA"),
  lever("네오위즈", "neowiz", "게임", "#0F766E", "NEOWIZ", "경기"),
  gh("네오위즈", "neowiz", "게임", "#0F766E", true),
  ashby("프렌들리AI", "friendliai", "AI", "#2563EB"),
  gh("서울로보틱스", "seoulrobotics", "모빌리티·로봇", "#0369A1", true),
  gh("몰로코", "moloco", "광고·마케팅", "#1D4ED8", true),
  ashby("트웰브랩스", "twelve-labs", "AI", "#15803D"),
  gh("센드버드", "sendbird", "IT·플랫폼", "#6D28D9", true),
  ashby("무신사", "musinsa", "패션·리테일", "#18181B"),
  // 한국에서 뽑는 해외 회사
  ashby("OpenAI", "openai", "AI", "#0F766E"),
  gh("Anthropic", "anthropic", "AI", "#B45309"),
  gh("데이터브릭스", "databricks", "클라우드·데이터", "#DC2626"),
  gh("아고다", "agoda", "여행", "#7C3AED"),
  ashby("에어월렉스", "airwallex", "핀테크", "#4F46E5"),
  ashby("스노우플레이크", "snowflake", "클라우드·데이터", "#0284C7"),
  gh("데이터독", "datadog", "클라우드·데이터", "#6D28D9"),
  lever("비바 시스템즈", "veeva", "IT·플랫폼", "#C2410C", "South Korea - Seoul"),
  ashby("노션", "notion", "IT·플랫폼", "#27272A"),
  gh("피그마", "figma", "IT·플랫폼", "#7C3AED"),
  gh("깃랩", "gitlab", "IT·플랫폼", "#C2410C"),
  gh("라이엇게임즈", "riotgames", "게임", "#B91C1C"),
  lever("팔란티어", "palantir", "클라우드·데이터", "#18181B", "Seoul, South Korea"),
  ashby("스픽", "speak", "IT·플랫폼", "#2563EB"),
  ashby("코히어", "cohere", "AI", "#047857"),
  ashby("시에라", "sierra", "AI", "#166534"),
  ashby("하비", "harvey", "AI", "#27272A"),
  ashby("일레븐랩스", "elevenlabs", "AI", "#18181B"),
  gh("몽고DB", "mongodb", "클라우드·데이터", "#15803D"),
  gh("퓨어스토리지", "purestorage", "클라우드·데이터", "#C2410C"),
  gh("엘라스틱", "elastic", "클라우드·데이터", "#0E7490"),
  gh("앱스플라이어", "appsflyer", "광고·마케팅", "#0F766E"),
  gh("더트레이드데스크", "thetradedesk", "광고·마케팅", "#0369A1"),
  gh("브레이즈", "braze", "광고·마케팅", "#7E22CE"),
  gh("에어비앤비", "airbnb", "여행", "#E11D48"),
  gh("듀오링고", "duolingo", "IT·플랫폼", "#4D7C0F"),
  gh("소니 인터랙티브", "sonyinteractiveentertainmentglobal", "게임", "#1D4ED8"),
  ashby("호요버스", "hoyoverse", "게임", "#4338CA"),
  gh("텐스토렌트", "tenstorrent", "반도체", "#7C3AED"),
  gh("데이터이쿠", "dataiku", "클라우드·데이터", "#0F766E"),
  gh("넷스코프", "netskope", "클라우드·데이터", "#0369A1"),
  gh("버카다", "verkada", "IT·플랫폼", "#334155"),
  gh("파이어블록스", "fireblocks", "핀테크", "#1D4ED8"),
  gh("바이비트", "bybit", "핀테크", "#A16207"),
  gh("앱토스랩스", "aptoslabs", "핀테크", "#27272A"),
  gh("IMC 트레이딩", "imc", "핀테크", "#1E40AF"),
];

export type RealJob = {
  id: string;
  company: string;
  /** 영어 회사 이름으로도 찾을 수 있게 */
  slug: string;
  industry: string;
  color: string;
  title: string;
  /** 회사 채용 페이지 (지원은 여기서) */
  url: string;
  /** /api/job-import가 본문을 가져올 때 쓰는 주소 */
  importUrl: string;
  place: string;
  remote?: "출근" | "하이브리드" | "원격";
  type?: "정규직" | "계약직" | "인턴";
  /** 공고에 적힌 최소 경력. 적혀 있지 않으면 없음 */
  years?: number;
  entry?: boolean;
  role?: import("@/types").RoleKey;
  summary?: string;
  /** 공고가 올라온 때 */
  on: string;
  source: "Greenhouse" | "Lever" | "Ashby";
};

export type RealJobs = { jobs: RealJob[]; companies: number; at: string; failed: string[] };
