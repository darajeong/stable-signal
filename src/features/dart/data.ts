/**
 * 기업 검색·기업 분석 화면의 진짜 자료 (금융감독원 DART, 12/23 다라).
 * - src/data/dart/*.json: backend/scripts/build_dart.py가 DART에서 받아 저장한 재무·공시와, ChatGPT가 공시 원문을 읽고 쓴 글.
 * - 화면은 저장한 자료를 먼저 보여 주고, 서버에 DART 키가 있으면 지금 받은 자료로 바꾼다(use-dart.ts).
 * - DART에 없는 값은 null이다. 화면에서는 '-'로 보여 주거나 그 칸을 뺀다.
 * 다른 화면(공고·지원 건·면접·시그)의 회사 자료는 src/mocks/companies.ts 예시 그대로다.
 */
import index from "@/data/dart/index.json";

export type Basis = "연결" | "별도";
type N = number | null;
/** 단위 억원 */
export interface DartYear {
  year: number; revenue: number; operatingIncome: number; totalAssets: number; totalLiabilities: number; equity: number;
  cogs: N; grossProfit: N; sga: N; opex: N; pretaxIncome: N; tax: N; netIncome: N; currentAssets: N; cash: N; currentLiabilities: N; cfo: N; cfi: N; cff: N; capex: N;
}
export interface DartQuarter { label: string; revenue: number; operatingIncome: number; netIncome: number }
export interface DartStatement { basis: Basis; years: DartYear[]; quarters: DartQuarter[]; sources: { title: string; no: string; years: number[] }[] }
export type FilingKind = "정기보고서" | "주요사항" | "거래소 공시" | "감사보고서";
export interface DartFiling { no: string; title: string; kind: FilingKind; fixed: boolean; date: string; filer: string }
/** quote: 근거가 된 공시 원문 그대로 */
export interface Point { text: string; quote: string }
export interface HiringPoint { change: string; job: string; need: string; strategy: string; quote: string }
export interface CompanyNote {
  summary: string; business: string; market: string; products: string[]; customers: string[]; regions: string[];
  strengths: Point[]; weaknesses: Point[]; opportunities: Point[]; threats: Point[]; strategy: Point[]; risks: Point[];
  hiring: HiringPoint[]; interview: string[]; questions: string[];
}
export interface FilingNote { summary: string; points: Point[]; job: string; interview: string[] }
export interface Segments { kind: "사업부문" | "서비스" | "품목"; years: number[]; rows: { name: string; values: number[] }[] }
export interface DartOverview {
  fetchedAt: string;
  profile: { corpName: string; stockCode: string; market: string; ceo: string; address: string; homepage: string; founded: string; fiscalMonth: number };
  employees: { year: number; count: number; salary: number | null } | null;
  disclosures: DartFiling[];
}
export type DartFinance = Record<Basis, DartStatement>;
export interface DartCompany extends DartOverview {
  id: string; finance: DartFinance; report: { no: string; title: string; date: string };
  rnd: { year: number; value: number }[]; segments: Segments | null; note: CompanyNote; filings: Record<string, FilingNote>;
}
export interface DartSummary {
  id: string; fetchedAt: string; market: string; stockCode: string; /** 직원 현황 공시가 없는 회사는 null */ employees: number | null; summary: string; products: string[];
  years: Pick<DartYear, "year" | "revenue" | "operatingIncome" | "netIncome" | "totalAssets" | "totalLiabilities" | "equity">[];
}

export const DART_INDEX = index as DartSummary[];
export const dartSummary = (id: string) => DART_INDEX.find((row) => row.id === id);
export const loadDart = async (id: string): Promise<DartCompany> => (await import(`../../data/dart/${id}.json`)).default as DartCompany;

/** DART 공시 원문 화면 */
export const filingUrl = (no: string) => `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${encodeURIComponent(no)}`;

const share = (a: N | undefined, b: N | undefined): N => (a === null || a === undefined || !b ? null : (a / b) * 100);
type RatioYear = DartSummary["years"][number] & Partial<DartYear>;
export function ratios(y: RatioYear, prev?: RatioYear) {
  return {
    growth: prev ? share(y.revenue - prev.revenue, prev.revenue) : null,
    grossMargin: share(y.grossProfit, y.revenue),
    opMargin: share(y.operatingIncome, y.revenue),
    netMargin: share(y.netIncome, y.revenue),
    debtRatio: share(y.totalLiabilities, y.equity),
    roe: share(y.netIncome, y.equity),
    roa: share(y.netIncome, y.totalAssets),
    currentRatio: share(y.currentAssets, y.currentLiabilities),
    fcf: typeof y.cfo === "number" && typeof y.capex === "number" ? y.cfo - y.capex : null,
  };
}
export type Ratios = ReturnType<typeof ratios>;

export const pctText = (v: N, digits = 1, sign = false) => (v === null ? "-" : `${sign && v > 0 ? "+" : ""}${v.toFixed(digits)}%`);
export const eokText = (v: N) => (v === null ? "-" : `${Math.round(v).toLocaleString()}억`);
/** 카드처럼 좁은 곳: 1조가 넘으면 조, 아니면 억 */
export const shortWon = (v: number) => (Math.abs(v) >= 10_000 ? `${(v / 10_000).toFixed(1)}조` : `${Math.round(v).toLocaleString()}억`);
/** 표에서 옮긴 근거의 칸 구분선은 가운뎃점으로 보여 준다 */
export const quoteText = (quote: string) => quote.replace(/\s*\|\s*/g, " · ").replace(/\s*\n\s*/g, " ");
export const sourceLine = (fs: DartStatement) => `자료 출처 · 금융감독원 DART ${fs.basis} 재무제표 · ${fs.sources.map((s) => `${s.title}`).join(", ")}`;
