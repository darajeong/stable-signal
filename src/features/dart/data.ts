/**
 * 기업 검색·기업 분석 화면의 진짜 자료 (금융감독원 DART, 12/23 다라).
 * - src/data/dart/*.json: backend/scripts/build_dart.py가 DART에서 받아 저장한 재무·공시와, ChatGPT가 공시 원문을 읽고 쓴 글.
 * - 화면은 저장한 자료를 먼저 보여 주고, 서버에 DART 키가 있으면 지금 받은 자료로 바꾼다(use-dart.ts).
 * - DART에 없는 값은 null이다. 화면에서는 '-'로 보여 주거나 그 칸을 뺀다.
 * - 갖춰 둔 회사는 예제 공고가 있는 12곳과 많이 찾는 17곳(NAMED)이다. 그 밖의 회사는 기업 검색에서 이름으로 찾아 DART 고유번호 8자리로 연다. 글은 열 때 AI가 보고서를 읽고 쓴다.
 * 지원 건·면접 준비·첫 화면·시그가 보는 12곳의 숫자도 여기 것을 쓴다. 예시 공고의 채용 배경처럼 해석한 글만 src/mocks/companies.ts 예시다.
 */
import index from "@/data/dart/index.json";
import type { Company } from "@/types";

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
  profile: { corpName: string; stockCode: string; market: string; ceo: string; address: string; homepage: string; founded: string; fiscalMonth: number; nameEn?: string; industry?: string };
  employees: { year: number; count: number; salary: number | null } | null;
  disclosures: DartFiling[];
  /** 한 해를 정리한 가장 최근 보고서. 사업보고서도 감사보고서도 없는 회사는 null */
  report?: ReportRef | null;
  /** 다른 사람이 이미 AI로 정리해 둔 것 */
  read?: CompanyReading | null;
}
export interface ReportRef { no: string; title: string; date: string }
/** AI가 보고서 하나를 읽고 정리한 것 (backend/app/dart_ai.py read_company) */
export interface CompanyReading { no: string; note: CompanyNote; segments: Segments | null; rnd: { year: number; value: number }[] }
export type DartFinance = Record<Basis, DartStatement>;
export interface DartCompany extends DartOverview {
  id: string; finance: DartFinance; report: ReportRef | null; /** AI가 쓴 글이 아직 없으면 false. 그때 note는 빈 글이다 */ noted?: boolean;
  rnd: { year: number; value: number }[]; segments: Segments | null; note: CompanyNote; filings: Record<string, FilingNote>;
}
export interface DartSummary {
  id: string; fetchedAt: string; market: string; stockCode: string; /** 직원 현황 공시가 없는 회사는 null */ employees: number | null; summary: string; products: string[];
  years: Pick<DartYear, "year" | "revenue" | "operatingIncome" | "netIncome" | "totalAssets" | "totalLiabilities" | "equity">[];
}

export const DART_INDEX = index as DartSummary[];
export const dartSummary = (id: string) => DART_INDEX.find((row) => row.id === id);
export const loadDart = async (id: string): Promise<DartCompany & { report: ReportRef }> => (await import(`../../data/dart/${id}.json`)).default as DartCompany & { report: ReportRef };

/** DART 고유번호. 갖춰 두지 않은 회사는 이 번호가 주소다 (/companies/00760971) */
export const isCorpCode = (id: string) => /^\d{8}$/.test(id);
export const bareName = (name: string) => name.replace(/주식회사|유한책임회사|유한회사|\(주\)|\(유\)|㈜/g, "").trim();
/** 많이 찾아서 미리 받아 둔 회사 (backend/scripts/build_dart.py의 MORE): 사람들이 부르는 이름과 산업 */
export const NAMED: Record<string, { name: string; industry: string }> = {
  "00760971": { name: "크래프톤", industry: "게임" }, "00261443": { name: "엔씨(NC)", industry: "게임" }, "00904672": { name: "넷마블", industry: "게임" },
  "00126186": { name: "삼성SDS", industry: "IT 서비스" }, "00139834": { name: "LG CNS", industry: "IT 서비스" },
  "00159023": { name: "SK텔레콤", industry: "통신" }, "00190321": { name: "KT", industry: "통신" }, "00231363": { name: "LG유플러스", industry: "통신" },
  "00106641": { name: "기아", industry: "모빌리티" }, "01026157": { name: "쏘카", industry: "모빌리티" }, "01153956": { name: "컬리", industry: "이커머스" }, "01381054": { name: "오늘의집", industry: "이커머스" },
  "00583424": { name: "아모레퍼시픽", industry: "뷰티" }, "01204056": { name: "하이브", industry: "미디어·콘텐츠" }, "00907864": { name: "야놀자", industry: "여행·레저" },
  "01515323": { name: "LG에너지솔루션", industry: "배터리" }, "01244601": { name: "카카오페이", industry: "핀테크" },
};
export const isSaved = (id: string) => !!dartSummary(id);
const COLORS = ["#1F4E79", "#6D3FA0", "#0F6B63", "#9A3412", "#475569", "#9D174D"];
/** 갖춰 두지 않은 회사를 화면이 쓰는 회사 모양으로. DART에 없는 것은 비워 둔다 */
export const colorOf = (id: string) => COLORS[Number(id) % COLORS.length];
export function companyFrom(id: string, profile: DartOverview["profile"]): Company {
  return {
    id, name: NAMED[id]?.name ?? (bareName(profile.corpName) || "이름 없는 회사"), nameEn: profile.nameEn?.trim() ?? "", ticker: profile.stockCode, market: profile.market as Company["market"], industry: (NAMED[id]?.industry ?? profile.industry ?? "") as Company["industry"],
    founded: Number(profile.founded.slice(0, 4)) || 0, employees: 0, hq: profile.address, ceo: profile.ceo, color: colorOf(id), summary: "", businessModel: "",
    products: [], customers: [], segments: [], markets: [], moat: [], risks: [], strategy: [], competitors: [], competitorNames: [], culture: [], hiringThemes: [], swot: { s: [], w: [], o: [], t: [] },
  };
}
export const NO_NOTE: CompanyNote = {
  summary: "", business: "", market: "", products: [], customers: [], regions: [], strengths: [], weaknesses: [], opportunities: [], threats: [], strategy: [], risks: [], hiring: [], interview: [], questions: [],
};
/** 재무제표 숫자를 찾지 못한 회사 */
export const NO_YEAR: DartYear = {
  year: 0, revenue: 0, operatingIncome: 0, totalAssets: 0, totalLiabilities: 0, equity: 0, cogs: null, grossProfit: null, sga: null, opex: null, pretaxIncome: null, tax: null, netIncome: null,
  currentAssets: null, cash: null, currentLiabilities: null, cfo: null, cfi: null, cff: null, capex: null,
};
/** 처음 보여 줄 재무제표. 연결을 먼저 보되, 연결이 없거나 연결을 더 만들지 않아 별도가 더 새것이면 별도를 본다 */
export const mainStatement = (finance: DartFinance) => {
  const last = (x: DartFinance["연결"]) => x.years.at(-1)?.year ?? 0;
  return last(finance["별도"]) > last(finance["연결"]) ? finance["별도"] : finance["연결"];
};

/** 기업 검색 목록에 남길 요약. 갖춰 두지 않은 회사를 열었을 때 만든다 */
export const summaryFrom = (data: DartCompany): DartSummary => ({
  id: data.id, fetchedAt: data.fetchedAt, market: data.profile.market, stockCode: data.profile.stockCode, employees: data.employees?.count ?? null, summary: data.note.summary, products: data.note.products.slice(0, 6),
  years: mainStatement(data.finance).years.map(({ year, revenue, operatingIncome, netIncome, totalAssets, totalLiabilities, equity }) => ({ year, revenue, operatingIncome, netIncome, totalAssets, totalLiabilities, equity })),
});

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
